import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

export type KpiTone = "neutral" | "danger" | "caution" | "warn";

/**
 * KPI kartı (aşama 2): büyük harf etiket, değer (+ ek), sağda ikon karosu. Ton, değer ve karo
 * rengini birlikte değiştirir; anlam etiket + ikon + değerle verilir. Değişim yüzdesi yoktur
 * (geçmiş veri yok).
 */
export function Kpi({
  label,
  value,
  suffix,
  icon,
  tone = "neutral",
  extra,
}: {
  label: string;
  value: ReactNode;
  suffix?: string;
  icon: IconName;
  tone?: KpiTone;
  extra?: ReactNode;
}) {
  return (
    <div className={`card kpi kpi--${tone}`}>
      <div className="kpi__text">
        <span className="kpi__label">{label}</span>
        <span className="kpi__value">
          {value}
          {suffix && <span className="kpi__suffix"> {suffix}</span>}
          {extra}
        </span>
      </div>
      <span className="kpi__tile" aria-hidden="true">
        <Icon name={icon} />
      </span>
    </div>
  );
}
