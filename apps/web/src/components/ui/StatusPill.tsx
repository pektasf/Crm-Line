import type { ReactNode } from "react";

export type PillTone = "ok" | "warn" | "bad" | "neutral" | "info";

export function StatusPill({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return (
    <span className={`pill pill--${tone}`}>
      <span className="pill__dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function Tag({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`tag tag--${tone}`}>{children}</span>;
}
