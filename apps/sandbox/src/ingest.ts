import type { MediaStore } from "./media.js";
import type { SandboxStore } from "./store.js";
import type { WahaClient } from "./waha-client.js";
import type { ChatMessage } from "./waha-event.js";

/** Webhook ve açılış tamamlaması aynı yoldan kaydeder. true: yeni satır. */
export function createIngest(deps: {
  store: Pick<SandboxStore, "knownRef" | "save">;
  waha: Pick<WahaClient, "otherRef">;
  media: Pick<MediaStore, "fetch">;
  /** Mesajın yazılacağı hat. */
  channelId?: string;
}) {
  return async (incoming: ChatMessage): Promise<boolean> => {
    // Aynı kişi @lid ve @c.us ile gelebilir: var olan sohbet seçilir, yoksa @lid tercih edilir.
    const { chatRef, altRef } = incoming;
    const other = altRef ?? (await deps.waha.otherRef(chatRef).catch(() => null));
    const refs = [chatRef, ...(other ? [other] : [])].sort(
      (a, b) => Number(b.endsWith("@lid")) - Number(a.endsWith("@lid")),
    );
    const message = {
      ...incoming,
      chatRef: (await deps.store.knownRef(refs, deps.channelId)) ?? refs[0]!,
    };
    // Medya alınamasa da mesaj kaydedilir (K18).
    const media = message.media ? await deps.media.fetch(message.messageId, message.media) : null;
    return deps.store.save(message, media, deps.channelId);
  };
}
