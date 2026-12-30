"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createAssistantKnowledge,
  getAssistantConfig,
  listAssistantKnowledge,
  updateAssistantConfig,
  updateAssistantKnowledge,
  type AssistantKnowledgeEntry,
  type MusicianAssistantConfigOut,
  type MusicianAssistantConfigUpdate,
} from "@/lib/assistant";
import { DEFAULT_REPLY_PATH } from "./path-options";
import { errorText } from "./shared";
import {
  EMPTY_KNOWLEDGE,
  buildSection,
  changedSections,
  clearSavedOp,
  draftFromConfig,
  knowledgeHasText,
  knowledgeOps,
  rebaseDraft,
  sectionProgress,
  withSentSections,
  type ConfigSectionKey,
  type KnowledgeDraft,
  type SectionProgress,
  type TrainingDraft,
  type TrainingSectionKey,
} from "./training-draft";

type TrainingState = {
  config: MusicianAssistantConfigOut;
  /** Lo guardado, en formato de borrador: con esto se sabe qué cambió. */
  base: TrainingDraft;
  draft: TrainingDraft;
  knowledge: KnowledgeDraft;
};

export type TrainingFailure = { section: TrainingSectionKey; message: string };

export type Training = {
  config: MusicianAssistantConfigOut | null;
  profileId: string | null;
  draft: TrainingDraft | null;
  knowledge: KnowledgeDraft;
  entries: AssistantKnowledgeEntry[] | null;
  entriesError: string | null;
  /** Motivo por el que no se guardó cada texto de «Lo que sabe» (clave de `KnowledgeOp`). */
  opErrors: Record<string, string>;
  dirtySections: TrainingSectionKey[];
  hasUnsaved: boolean;
  progress: SectionProgress[];
  saving: boolean;
  failures: TrainingFailure[];
  /** Otra pestaña guardó antes: hay que traer lo último sin perder lo escrito. */
  conflict: boolean;
  /** Se recuperaron cambios que habían quedado sin guardar. */
  recovered: boolean;
  dismissRecovered: () => void;
  hydrate: (config: MusicianAssistantConfigOut) => void;
  applyExternal: (config: MusicianAssistantConfigOut) => void;
  replaceWith: (config: MusicianAssistantConfigOut) => void;
  setDraft: (patch: Partial<TrainingDraft>) => void;
  setKnowledge: (update: (draft: KnowledgeDraft) => KnowledgeDraft) => void;
  upsertEntry: (entry: AssistantKnowledgeEntry) => void;
  removeEntry: (id: string) => void;
  reloadEntries: () => void;
  save: () => Promise<{ ok: boolean; saved: boolean }>;
  mergeLatest: () => Promise<void>;
  discard: () => void;
};

const backupKey = (profileId: string) => `chivapp:entrenar-ia:${profileId}`;

const NEW_DRAFT_FIELDS = { special_dates: [], reply_path: DEFAULT_REPLY_PATH };

type Backup = Pick<TrainingState, "base" | "draft" | "knowledge">;

function readBackup(profileId: string): Backup | null {
  try {
    const raw = window.sessionStorage.getItem(backupKey(profileId));
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<Backup>;
    if (!data.base || !data.draft || !data.knowledge) return null;
    return {
      // Un respaldo guardado por una versión anterior de la pantalla no trae los campos nuevos.
      base: { ...NEW_DRAFT_FIELDS, ...data.base },
      draft: { ...NEW_DRAFT_FIELDS, ...data.draft },
      knowledge: { ...EMPTY_KNOWLEDGE, ...data.knowledge },
    };
  } catch {
    return null;
  }
}

function writeBackup(profileId: string, backup: Backup | null) {
  try {
    if (backup)
      window.sessionStorage.setItem(
        backupKey(profileId),
        JSON.stringify(backup),
      );
    else window.sessionStorage.removeItem(backupKey(profileId));
  } catch {
    // Sin almacenamiento (modo privado o lleno) solo se pierde la recuperación, no lo que está en pantalla.
  }
}

function hasChanges(state: TrainingState): boolean {
  const { knowledge: k } = state;
  return (
    changedSections(state.draft, state.base).length > 0 ||
    knowledgeHasText(k) ||
    Boolean(k.form.question.trim() || k.form.answer.trim()) ||
    Object.values(k.interview).some((t) => t.trim()) ||
    Object.keys(k.edits).length > 0
  );
}

/** Estado de «Entrenar la IA»: un borrador por perfil y un solo guardado para todas las secciones. */
export function useTraining(): Training {
  const [state, setState] = useState<TrainingState | null>(null);
  const stateRef = useRef<TrainingState | null>(null);
  const [entriesState, setEntriesState] = useState<{
    profileId: string | null;
    list: AssistantKnowledgeEntry[] | null;
    error: string | null;
  }>({ profileId: null, list: null, error: null });
  const entriesRef = useRef<AssistantKnowledgeEntry[]>([]);
  const entriesLoadedRef = useRef(false);
  const [entriesReload, setEntriesReload] = useState(0);
  const [opErrors, setOpErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [failures, setFailures] = useState<TrainingFailure[]>([]);
  const [conflict, setConflict] = useState(false);
  const [recovered, setRecovered] = useState(false);

  const commit = useCallback((next: TrainingState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  const profileId = state?.config.profile_id ?? null;

  // --- Carga ---
  const hydrate = useCallback(
    (config: MusicianAssistantConfigOut) => {
      const base = draftFromConfig(config);
      const current = stateRef.current;
      const sameProfile = current?.config.profile_id === config.profile_id;
      const previous: Backup | null = sameProfile
        ? current
        : readBackup(config.profile_id);
      const next: TrainingState = {
        config,
        base,
        draft: previous
          ? rebaseDraft(previous.draft, previous.base, base)
          : base,
        knowledge: previous?.knowledge ?? EMPTY_KNOWLEDGE,
      };
      if (!sameProfile) {
        setRecovered(Boolean(previous) && hasChanges(next));
        setFailures([]);
        setOpErrors({});
      }
      setConflict(false);
      commit(next);
    },
    [commit],
  );

  const applyExternal = useCallback(
    (config: MusicianAssistantConfigOut) => {
      const current = stateRef.current;
      if (!current || current.config.profile_id !== config.profile_id) return;
      const base = draftFromConfig(config);
      commit({
        ...current,
        config,
        base,
        draft: rebaseDraft(current.draft, current.base, base),
      });
    },
    [commit],
  );

  const replaceWith = useCallback(
    (config: MusicianAssistantConfigOut) => {
      const base = draftFromConfig(config);
      setFailures([]);
      setConflict(false);
      commit({
        config,
        base,
        draft: base,
        knowledge: stateRef.current?.knowledge ?? EMPTY_KNOWLEDGE,
      });
    },
    [commit],
  );

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    entriesLoadedRef.current = false;
    entriesRef.current = [];
    void (async () => {
      try {
        const list = await listAssistantKnowledge(profileId);
        if (cancelled) return;
        entriesRef.current = list;
        entriesLoadedRef.current = true;
        setEntriesState({ profileId, list, error: null });
      } catch (err: unknown) {
        if (cancelled) return;
        setEntriesState({
          profileId,
          list: null,
          error: errorText(err, "No se pudieron cargar tus respuestas."),
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [profileId, entriesReload]);

  // Copia local de lo que falta guardar: sobrevive a volver atrás, cambiar de perfil o recargar.
  useEffect(() => {
    if (!state) return;
    writeBackup(
      state.config.profile_id,
      hasChanges(state)
        ? { base: state.base, draft: state.draft, knowledge: state.knowledge }
        : null,
    );
  }, [state]);

  // --- Edición ---
  const setDraft = useCallback(
    (patch: Partial<TrainingDraft>) => {
      const current = stateRef.current;
      if (current)
        commit({ ...current, draft: { ...current.draft, ...patch } });
    },
    [commit],
  );

  const setKnowledge = useCallback(
    (update: (draft: KnowledgeDraft) => KnowledgeDraft) => {
      const current = stateRef.current;
      if (current)
        commit({ ...current, knowledge: update(current.knowledge) });
    },
    [commit],
  );

  const setEntries = useCallback(
    (
      update: (list: AssistantKnowledgeEntry[]) => AssistantKnowledgeEntry[],
    ) => {
      entriesRef.current = update(entriesRef.current);
      const list = entriesRef.current;
      setEntriesState((prev) => ({ ...prev, list }));
    },
    [],
  );

  const upsertEntry = useCallback(
    (entry: AssistantKnowledgeEntry) =>
      setEntries((list) =>
        list.some((e) => e.id === entry.id)
          ? list.map((e) => (e.id === entry.id ? entry : e))
          : [entry, ...list],
      ),
    [setEntries],
  );

  const removeEntry = useCallback(
    (id: string) => {
      setEntries((list) => list.filter((e) => e.id !== id));
      setKnowledge((k) => {
        const edits = { ...k.edits };
        delete edits[id];
        return { ...k, edits };
      });
    },
    [setEntries, setKnowledge],
  );

  // --- Guardado único ---
  const save = useCallback(async () => {
    const start = stateRef.current;
    if (!start || savingRef.current) return { ok: false, saved: false };
    savingRef.current = true;
    setSaving(true);
    setFailures([]);
    setOpErrors({});
    const failed: TrainingFailure[] = [];
    const failedOps: Record<string, string> = {};
    let savedSomething = false;
    const id = start.config.profile_id;

    // Los ejemplos aprobados y el que quedó escrito pasan a la lista antes de guardar.
    const approved = start.knowledge.voices
      .filter((v) => v.selected && v.text.trim())
      .map((v) => v.text.trim());
    const typed = start.draft.new_voice_example.trim();
    const sent: TrainingDraft = {
      ...start.draft,
      voice_examples: [
        ...start.draft.voice_examples,
        ...(typed ? [typed] : []),
        ...approved.filter((t) => !start.draft.voice_examples.includes(t)),
      ],
      new_voice_example: "",
    };
    commit({
      ...start,
      draft: sent,
      knowledge: {
        ...start.knowledge,
        voices: start.knowledge.voices.filter((v) => !v.selected),
      },
    });

    /** El músico cambió de perfil mientras se guardaba: lo que llegue ya no es de esta pantalla. */
    const stillHere = () => stateRef.current?.config.profile_id === id;

    const put = async (
      sections: ConfigSectionKey[],
      payload: MusicianAssistantConfigUpdate,
    ) => {
      const baseUpdatedAt = stillHere()
        ? stateRef.current?.config.updated_at
        : start.config.updated_at;
      const updated = await updateAssistantConfig(
        {
          ...payload,
          ...(baseUpdatedAt ? { base_updated_at: baseUpdatedAt } : {}),
        },
        id,
      );
      savedSomething = true;
      const current = stateRef.current;
      if (!current || !stillHere()) return;
      const base = draftFromConfig(updated);
      commit({
        ...current,
        config: updated,
        base,
        draft: rebaseDraft(
          current.draft,
          withSentSections(current.base, sent, sections),
          base,
        ),
      });
    };

    try {
      const ready: {
        section: ConfigSectionKey;
        payload: MusicianAssistantConfigUpdate;
      }[] = [];
      for (const section of changedSections(sent, start.base)) {
        const { payload, issues } = buildSection(section, sent);
        if (issues.length > 0)
          failed.push(...issues.map((message) => ({ section, message })));
        else ready.push({ section, payload });
      }

      if (ready.length > 0) {
        const fail = (sections: ConfigSectionKey[], err: unknown) => {
          const message = errorText(err, "No se pudo guardar. Intenta de nuevo.");
          failed.push(...sections.map((section) => ({ section, message })));
          if ((err as { status?: number })?.status === 409) setConflict(true);
        };
        const sections = ready.map((r) => r.section);
        try {
          await put(sections, Object.assign({}, ...ready.map((r) => r.payload)));
          setConflict(false);
        } catch (err: unknown) {
          // Un dato rechazado en una sección no debe frenar a las demás: se guarda cada una por separado.
          if (
            (err as { status?: number })?.status === 422 &&
            ready.length > 1
          ) {
            for (const r of ready) {
              try {
                await put([r.section], r.payload);
              } catch (inner: unknown) {
                fail([r.section], inner);
              }
            }
          } else {
            fail(sections, err);
          }
        }
      }

      for (const op of knowledgeOps(start.knowledge, entriesRef.current)) {
        // Sin la lista cargada no se sabe si la respuesta ya existe: se espera para no duplicarla.
        let issue = entriesLoadedRef.current
          ? op.issue
          : "Primero hay que cargar tus respuestas. Pulsa «Reintentar» en «Lo que sabe».";
        if (!issue) {
          try {
            const body = { question: op.question, answer: op.answer };
            const entry = op.entryId
              ? await updateAssistantKnowledge(op.entryId, body, id)
              : await createAssistantKnowledge(
                  { ...body, source: op.source },
                  id,
                );
            savedSomething = true;
            if (stillHere()) {
              upsertEntry(entry);
              setKnowledge((k) => clearSavedOp(k, op));
            }
          } catch (err: unknown) {
            issue = errorText(err, "No se pudo guardar.");
          }
        }
        if (issue) {
          failedOps[op.key] = issue;
          failed.push({
            section: "knowledge",
            message: `«${op.question || "Respuesta sin pregunta"}»: ${issue}`,
          });
        }
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
      if (stillHere()) {
        setFailures(failed);
        setOpErrors(failedOps);
        if (failed.length === 0) setRecovered(false);
      }
    }
    return { ok: failed.length === 0, saved: savedSomething };
  }, [commit, setKnowledge, upsertEntry]);

  const mergeLatest = useCallback(async () => {
    const id = stateRef.current?.config.profile_id;
    if (!id) return;
    applyExternal(await getAssistantConfig(id));
    setConflict(false);
    setFailures([]);
  }, [applyExternal]);

  const discard = useCallback(() => {
    const current = stateRef.current;
    if (!current) return;
    setFailures([]);
    setOpErrors({});
    setRecovered(false);
    commit({ ...current, draft: current.base, knowledge: EMPTY_KNOWLEDGE });
  }, [commit]);

  // --- Lo que ve la pantalla ---
  const entries =
    entriesState.profileId === profileId ? entriesState.list : null;
  const dirtySections = useMemo<TrainingSectionKey[]>(() => {
    if (!state) return [];
    const sections: TrainingSectionKey[] = changedSections(
      state.draft,
      state.base,
    );
    if (
      state.knowledge.voices.some((v) => v.selected) ||
      knowledgeOps(state.knowledge, entries ?? []).length > 0
    )
      sections.push("knowledge");
    return sections;
  }, [state, entries]);

  const progress = useMemo(
    () => (state ? sectionProgress(state.draft, entries?.length ?? 0) : []),
    [state, entries],
  );

  return {
    config: state?.config ?? null,
    profileId,
    draft: state?.draft ?? null,
    knowledge: state?.knowledge ?? EMPTY_KNOWLEDGE,
    entries,
    entriesError:
      entriesState.profileId === profileId ? entriesState.error : null,
    opErrors,
    dirtySections,
    hasUnsaved:
      dirtySections.length > 0 || Boolean(state?.knowledge.rawText.trim()),
    progress,
    saving,
    failures,
    conflict,
    recovered,
    dismissRecovered: useCallback(() => setRecovered(false), []),
    hydrate,
    applyExternal,
    replaceWith,
    setDraft,
    setKnowledge,
    upsertEntry,
    removeEntry,
    reloadEntries: useCallback(() => setEntriesReload((k) => k + 1), []),
    save,
    mergeLatest,
    discard,
  };
}
