import { useState } from "react";

import { initials } from "../../domain/format";

/** Sohbet kimliği verilirse profil fotoğrafı denenir; yoksa baş harfler. */
export function Avatar({
  name,
  chatId,
  size = "md",
}: {
  name: string;
  chatId?: string;
  size?: "sm" | "md" | "lg";
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={`avatar avatar--${size}`} aria-hidden="true">
      {chatId && failed !== chatId ? (
        <img src={`/api/chats/${chatId}/avatar`} alt="" onError={() => setFailed(chatId)} />
      ) : (
        initials(name)
      )}
    </span>
  );
}
