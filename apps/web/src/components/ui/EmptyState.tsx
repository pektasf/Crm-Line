import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

/**
 * Boş / hata durumu: neden (başlık + açıklama) ve sonraki adım (children: düğme, bağlantı).
 * alert: hata durumu; role=alert ile hemen duyurulur ve uyarı renginde gösterilir.
 */
export function EmptyState({
  icon = "inbox",
  title,
  description,
  children,
  compact = false,
  alert = false,
}: {
  icon?: IconName;
  title: string;
  description: string;
  children?: ReactNode;
  compact?: boolean;
  alert?: boolean;
}) {
  const className = ["empty", compact && "empty--compact", alert && "empty--alert"]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={className} role={alert ? "alert" : "status"}>
      <div className="empty__inner">
        <span className="empty__icon">
          <Icon name={icon} />
        </span>
        <h2 className="empty__title">{title}</h2>
        <p className="empty__text">{description}</p>
        {children}
      </div>
    </div>
  );
}
