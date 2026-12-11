import type { LimitTone } from "../../domain/lines";
import { barPercent } from "../../domain/lines";

/**
 * Etiketli ilerleme çubuğu (tasarım sözleşmesi §3.11). Genişlik SVG `width` özniteliğiyle verilir
 * (CSP: satır içi stil yok). Değer metni her zaman yazılır; çubuk süstür (aria-hidden).
 */
export function BarRow({
  label,
  sent,
  limit,
  value,
  tone,
  hideLabel = false,
}: {
  label: string;
  sent: number;
  limit: number;
  value: string;
  tone: LimitTone;
  /** Etiket görsel olarak gizlenir (tablo hücresi: sütun başlığı zaten adlandırır). */
  hideLabel?: boolean;
}) {
  const pct = barPercent(sent, limit);
  return (
    <div className="barrow">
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
        {pct > 0 && (
          <rect className={`barrow__fill barrow__fill--${tone}`} width={pct} height="8" rx="4" />
        )}
      </svg>
      <span className="barrow__value">{value}</span>
    </div>
  );
}
