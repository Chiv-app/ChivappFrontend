import { Icon } from "@iconify/react";
import type { AssistantAttachment } from "@/lib/assistant";
import { resolveUploadUrl } from "@/lib/uploads";
import { getYoutubeThumbnailUrl } from "@/lib/video-urls";

/** Fotos y videos que la IA envió con su respuesta. Se abren en otra pestaña. */
export default function MessageAttachments({ items }: { items?: AssistantAttachment[] | null }) {
  if (!items?.length) return null;
  return (
    <ul aria-label="Fotos y videos enviados" className="mb-1.5 flex flex-wrap gap-1.5 whitespace-normal">
      {items.map((item, i) => {
        const video = item.type === "video";
        const name = video ? item.title || "Video" : `Foto ${i + 1}`;
        const failed = item.delivery === "failed";
        const thumb = video ? getYoutubeThumbnailUrl(item.url) : resolveUploadUrl(item.url);
        return (
          <li key={item.url} className={video ? "w-full max-w-60" : "w-20"}>
            <a
              href={(video ? item.url : thumb) ?? item.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${name}${failed ? ", no se envió" : ""}. Abrir en otra pestaña`}
              className="block overflow-hidden rounded-xl bg-black/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
            >
              <span className="relative block">
                {thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura de un origen variable
                  <img
                    src={thumb}
                    alt=""
                    loading="lazy"
                    className={`w-full object-cover ${video ? "aspect-video" : "aspect-square"} ${failed ? "opacity-40" : ""}`}
                  />
                ) : (
                  <span className="block aspect-video w-full" />
                )}
                {video && (
                  <Icon
                    icon="lucide:circle-play"
                    width={30}
                    aria-hidden="true"
                    className="absolute inset-0 m-auto text-white drop-shadow"
                  />
                )}
              </span>
              {video && <span className="block truncate px-2 py-1.5 text-xs font-semibold">{name}</span>}
              {failed && (
                <span className="flex items-center gap-1 px-1.5 pb-1.5 pt-1 text-xs font-semibold">
                  <Icon icon="lucide:alert-circle" width={12} aria-hidden="true" className="shrink-0" />
                  No se envió
                </span>
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
