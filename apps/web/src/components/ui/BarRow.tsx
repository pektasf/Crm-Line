export type BarTone = "neutral" | "caution" | "danger";

/**
 * Yatay çubuk satırı (tasarım sözleşmesi §3.11). Genişlik SVG özniteliğiyle verilir (CSP: satır
 * içi stil yok). Değer metni her zaman yazılır; çubuk tek başına anlam taşımaz (aria-hidden).
 * pct 0–100'e kırpılır; 0 ise dolgu çizilmez.
 */
export function BarRow({
  label,
  value,
  pct,
  tone = "neutral",
  muted = false,
}: {
  label: string;
  value: string;
  pct: number;
  tone?: BarTone;
  /** Veri yok: çubuk çizilmez, satır soluk. */
  muted?: boolean;
}) {
  const width = Math.max(0, Math.min(100, pct));
  return (
    <div className={muted ? "barrow barrow--muted" : "barrow"}>
      <span className="barrow__label cell-clip" title={label}>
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
