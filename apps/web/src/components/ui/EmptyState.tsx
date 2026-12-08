import type { ReactNode } from "react";

import { Icon, type IconName } from "./Icon";

export function EmptyState({
  icon = "inbox",
  title,
  description,
  children,
  compact = false,
}: {
  icon?: IconName;
  title: string;
  description: string;
  children?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "empty empty--compact" : "empty"} role="status">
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
