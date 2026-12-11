import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

/**
 * Rozet: anlam renk + ikon + metinle birlikte verilir (renk tek başına anlam taşımaz).
 * neutral: bilgi · accent: sayaç (okunmamış) · caution: dikkat (≥15 dk) · danger: kritik (≥60 dk)
 * · ok/bad: eski durum rozetleri (hat, Zoho) ile aynı görünüm · info: bilgi (hat başlıyor)
 * · warn: bağlantı/hat sorunu (pas). Hat durumu → ton eşlemesi `domain/shell.ts` lineStatusTone.
 */
export type BadgeTone =
  "neutral" | "accent" | "caution" | "danger" | "ok" | "bad" | "info" | "warn";

export function Badge({
  tone = "neutral",
  icon,
  title,
  className,
  children,
}: {
  tone?: BadgeTone;
  icon?: IconName;
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`badge badge--${tone}${className ? ` ${className}` : ""}`} title={title}>
      {icon && <Icon name={icon} />}
      {children}
    </span>
  );
}
