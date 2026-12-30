"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  bulkAssistantConversations,
  getAssistantConversation,
  getAssistantInboxUpdates,
  listAssistantConversations,
  type AssistantBulkAction,
  type AssistantConversationCounts,
  type AssistantConversationOut,
  type AssistantConversationView,
} from "@/lib/assistant";
import { errorText } from "./shared";

const PAGE_SIZE = 30;
const POLL_MS = 10_000;
const BULK_LIMIT = 100;

/** Hasta dónde se cargó cada filtro: `before` null = todavía no se pidió. */
type Page = { before: string | null; hasMore: boolean };

/** Los mismos filtros que aplica el servidor, para mover un chat de lista en cuanto cambia. */
export function matchesView(
  conv: AssistantConversationOut,
  view: AssistantConversationView,
): boolean {
  if (view === "simulator") return conv.channel === "simulator";
  if (conv.channel === "simulator") return false;
  const blocked = Boolean(conv.is_blocked) || conv.status === "ignored_personal";
  if (view === "blocked") return blocked;
  if (blocked) return false;
  if (view === "archived") return Boolean(conv.is_archived);
  if (conv.is_archived) return false;
  if (view === "unread") return Boolean(conv.is_unread);
  if (view === "needs") return conv.status === "needs_musician";
  return true;
}

function matchesQuery(conv: AssistantConversationOut, query: string): boolean {
  if (!query) return true;
  if (conv.client_name?.toLowerCase().includes(query.toLowerCase())) return true;
  const username = query.toLowerCase().replace(/^@/, "");
  if (username && conv.client_username?.includes(username)) return true;
  const digits = query.replace(/\D/g, "");
  const local = digits.length > 9 && digits.startsWith("51") ? digits.slice(2) : digits;
  return local.length >= 3 && Boolean(conv.client_phone?.includes(local));
}

const time = (conv: AssistantConversationOut) =>
  Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/.test(conv.last_message_at) ? conv.last_message_at : `${conv.last_message_at}Z`);

const newestFirst = (a: AssistantConversationOut, b: AssistantConversationOut) => time(b) - time(a);

function merge(prev: AssistantConversationOut[], incoming: AssistantConversationOut[]) {
  if (incoming.length === 0) return prev;
  const byId = new Map(prev.map((c) => [c.id, c]));
  incoming.forEach((c) => byId.set(c.id, c));
  return [...byId.values()].sort(newestFirst);
}

/**
 * Bandeja de conversaciones: guarda los chats ya cargados de todos los filtros y los mantiene al día.
 * Lo que se ve en pantalla sale de aplicar el filtro y la búsqueda sobre ellos.
 */
export function useInbox({ selectedId }: { selectedId: string | null }) {
  const [chats, setChats] = useState<AssistantConversationOut[]>([]);
  const [counts, setCounts] = useState<AssistantConversationCounts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<AssistantConversationView>("inbox");
  const [query, setQuery] = useState("");
  const [pages, setPages] = useState<Record<string, Page>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [missingId, setMissingId] = useState<string | null>(null);
  const sinceRef = useRef<string | null>(null);
  // Lo eliminado aquí no debe reaparecer por una respuesta que ya venía en camino.
  const removedRef = useRef(new Set<string>());

  const keep = useCallback(
    (rows: AssistantConversationOut[]) => rows.filter((c) => !removedRef.current.has(c.id)),
    [],
  );
  const upsert = useCallback(
    (rows: AssistantConversationOut[]) => setChats((prev) => merge(prev, keep(rows))),
    [keep],
  );

  const poll = useCallback(async () => {
    const updates = await getAssistantInboxUpdates(sinceRef.current);
    sinceRef.current = updates.server_time;
    setCounts(updates.counts);
    upsert(updates.conversations);
  }, [upsert]);

  /** Primera página de un filtro. Quita de la memoria lo que el servidor ya no tiene en ese tramo. */
  const loadFirst = useCallback(
    async (target: AssistantConversationView, search: string) => {
      const rows = await listAssistantConversations({ view: target, q: search, limit: PAGE_SIZE });
      const hasMore = rows.length === PAGE_SIZE;
      const oldest = rows.length > 0 ? time(rows[rows.length - 1]) : 0;
      const ids = new Set(rows.map((c) => c.id));
      setChats((prev) =>
        merge(
          prev.filter(
            (c) =>
              ids.has(c.id) ||
              !matchesView(c, target) ||
              !matchesQuery(c, search) ||
              (hasMore && time(c) < oldest),
          ),
          keep(rows),
        ),
      );
      setPages((prev) => ({
        ...prev,
        [`${target}|${search}`]: { before: rows[rows.length - 1]?.last_message_at ?? null, hasMore },
      }));
      return rows;
    },
    [keep],
  );

  /** Vuelve a pedir lo visible. Devuelve null si falló. */
  const reload = useCallback(async () => {
    try {
      const [rows, simulator] = await Promise.all([
        loadFirst("inbox", ""),
        loadFirst("simulator", ""),
        loadFirst("needs", ""),
      ]);
      setError(null);
      // El contador es un complemento: si falla, la lista sigue siendo útil.
      await poll().catch(() => undefined);
      return [...rows, ...simulator];
    } catch (err: unknown) {
      setError(errorText(err, "No se pudieron cargar tus conversaciones."));
      return null;
    }
  }, [loadFirst, poll]);

  const refresh = useCallback(async () => {
    const ok = await reload();
    if (ok && (query || !["inbox", "needs", "simulator"].includes(view))) {
      try {
        await loadFirst(view, query);
      } catch {
        return null;
      }
    }
    return ok;
  }, [loadFirst, query, reload, view]);

  // Un filtro o una búsqueda que aún no se pidió.
  const key = `${view}|${query}`;
  const page = pages[key];
  const [failedKey, setFailedKey] = useState<string | null>(null);
  useEffect(() => {
    if (page || key === "inbox|") return;
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        loadFirst(view, query)
          .then(() => !cancelled && setFailedKey(null))
          .catch(() => !cancelled && setFailedKey(key));
      },
      query ? 300 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, loadFirst, page, query, view]);

  const loadMore = async () => {
    if (!page?.before || loadingMore) return;
    setLoadingMore(true);
    try {
      const rows = await listAssistantConversations({
        view,
        q: query,
        before: page.before,
        limit: PAGE_SIZE,
      });
      upsert(rows);
      setPages((prev) => ({
        ...prev,
        [key]: {
          before: rows[rows.length - 1]?.last_message_at ?? page.before,
          hasMore: rows.length === PAGE_SIZE,
        },
      }));
    } finally {
      setLoadingMore(false);
    }
  };

  // Mensajes nuevos: solo se consulta con la página a la vista.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible" && sinceRef.current)
        void poll().catch(() => undefined);
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [poll]);

  // Al abrir un chat se trae lo último: puede venir de un aviso y no estar entre los recientes.
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    getAssistantConversation(selectedId)
      .then((conv) => {
        if (cancelled) return;
        upsert([conv]);
        setMissingId(null);
      })
      .catch((err: unknown) => {
        if (!cancelled && (err as { status?: number })?.status === 404) setMissingId(selectedId);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, upsert]);

  /** Aplica la acción en el servidor y en la lista. `busy`: chats que no se pudieron eliminar todavía. */
  const bulk = useCallback(
    async (ids: string[], action: AssistantBulkAction) => {
      const done: string[] = [];
      let busy = 0;
      for (let i = 0; i < ids.length; i += BULK_LIMIT) {
        const res = await bulkAssistantConversations(ids.slice(i, i + BULK_LIMIT), action);
        done.push(...res.ids);
        busy += res.busy;
        const changed = new Set(res.ids);
        if (action === "delete") {
          res.ids.forEach((id) => removedRef.current.add(id));
          setChats((prev) => prev.filter((c) => !changed.has(c.id)));
        } else {
          const patch: Partial<AssistantConversationOut> =
            action === "archive" || action === "unarchive"
              ? { is_archived: action === "archive" }
              : action === "block"
                ? { is_blocked: true, status: "ignored_personal", paused_until: null }
                : { is_unread: action === "unread" };
          setChats((prev) => prev.map((c) => (changed.has(c.id) ? { ...c, ...patch } : c)));
        }
      }
      void poll().catch(() => undefined);
      return { ids: done, busy };
    },
    [poll],
  );

  /** Borra todas las pruebas del simulador, también las que no se han cargado en pantalla. */
  const deleteSimulator = useCallback(async () => {
    let deleted = 0;
    for (;;) {
      const rows = await listAssistantConversations({ view: "simulator", limit: BULK_LIMIT });
      if (rows.length === 0) return deleted;
      const res = await bulk(
        rows.map((c) => c.id),
        "delete",
      );
      if (res.ids.length === 0) return deleted;
      deleted += res.ids.length;
    }
  }, [bulk]);

  const oldestLoaded = page?.hasMore && page.before ? time({ last_message_at: page.before } as AssistantConversationOut) : null;
  const visible = chats.filter(
    (c) =>
      matchesView(c, view) &&
      matchesQuery(c, query) &&
      // Lo más antiguo que se cargó desde otro filtro espera a «Cargar más» para no dejar huecos.
      (oldestLoaded === null || time(c) >= oldestLoaded),
  );

  return {
    chats,
    visible,
    counts,
    error,
    view,
    setView,
    query,
    setQuery,
    loadingView: !page && failedKey !== key && error === null,
    viewFailed: failedKey === key,
    hasMore: Boolean(page?.hasMore),
    loadingMore,
    loadMore,
    missingId,
    drafts,
    setDraft: (id: string, text: string) => setDrafts((prev) => ({ ...prev, [id]: text })),
    upsert,
    reload,
    refresh,
    bulk,
    deleteSimulator,
  };
}

export type Inbox = ReturnType<typeof useInbox>;
