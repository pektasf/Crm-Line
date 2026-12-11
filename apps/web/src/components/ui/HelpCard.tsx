import { useState, type ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

/**
 * Sayfa yardımı (K45 berraklık): açılır kart (`details.disclosure`). Kapalıyken tek satır özet
 * kaplar; açılınca içerik altta akar (yer kendi içinde açılır, üstteki öğeler kaymaz). İlk
 * açıklık yalnız bir kez okunur: veri gelince (ör. ilk hat eklenince) kendiliğinden kapanmaz.
 */
export function HelpCard({
  title,
  summary,
  icon = "alert",
  defaultOpen = false,
  children,
}: {
  title: string;
  summary: string;
  icon?: IconName;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open] = useState(defaultOpen);
  return (
    <details className="card helpcard disclosure" open={open}>
      <summary>
        <span className="helpcard__summary">
          <span className="helpcard__icon" aria-hidden="true">
            <Icon name={icon} />
          </span>
          <span className="helpcard__text">
            {title}
            <small>{summary}</small>
          </span>
        </span>
        <Icon name="chevron" />
      </summary>
      <div className="helpcard__body">{children}</div>
    </details>
  );
}

/** Yardım kartı içindeki bölüm: başlık (h2, sayfa başlığı gizli h1'in altında) + içerik. */
export function HelpSection({
  id,
  title,
  wide = false,
  children,
}: {
  id: string;
  title: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={wide ? "helpcard__section helpcard__section--wide" : "helpcard__section"}
      aria-labelledby={id}
    >
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}
