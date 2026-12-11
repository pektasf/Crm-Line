import { barPercent } from "../../domain/lines";

export type BarTone = "neutral" | "caution" | "danger";

/**
 * Etiketli yatay çubuk satırı (tasarım sözleşmesi §3.11). Genişlik SVG `width` özniteliğiyle verilir
 * (CSP: satır içi stil yok). Değer metni her zaman yazılır; çubuk süstür (aria-hidden).
 * Yüzde ya `pct` ile ya da `sent`/`limit` ile verilir; 0–100'e kırpılır, 0 ise dolgu çizilmez.
 */
export function BarRow({
  label,
  value,
  pct,
  sent,
  limit,
  tone = "neutral",
  muted = false,
  hideLabel = false,
}: {
  label: string;
  value: string;
  pct?: number;
  sent?: number;
  limit?: number;
  tone?: BarTone;
  /** Veri yok: çubuk çizilmez, satır soluk. */
  muted?: boolean;
  /** Etiket görsel olarak gizlenir (tablo hücresi: sütun başlığı zaten adlandırır). */
  hideLabel?: boolean;
}) {
  const raw = pct ?? barPercent(sent ?? 0, limit ?? 0);
  const width = Math.max(0, Math.min(100, raw));
  return (
    <div className={muted ? "barrow barrow--muted" : "barrow"}>
      <span className={hideLabel ? "sr-only" : "barrow__label cell-clip"} title={label}>
        {label}
      </span>
      <svg
        className="barrow__track"
        viewBox="0 0 100 8"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <rect className="barrow__bg" width="100" height="8" rx="4" />
        {width > 0 && !muted && (
          <rect className={`barrow__fill barrow__fill--${tone}`} width={width} height="8" rx="4" />
        )}
      </svg>
      <span className="barrow__value">{value}</span>
    </div>
  );
}
