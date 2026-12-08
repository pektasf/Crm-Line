import type { ReactNode } from "react";

import { DEFAULT_HASH } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import { Icon } from "../ui/Icon";
import { Rail, type AppView } from "./Rail";
import { Sidebar } from "./Sidebar";

const MOBILE_ITEMS = [
  { view: "inbox", icon: "inbox", label: "Sohbetler" },
  { view: "lines", icon: "phone", label: "Hatlar" },
  { view: "design", icon: "grid", label: "Tasarım" },
] as const;

export function AppShell({
  view,
  unread,
  children,
}: {
  view: AppView;
  unread: number;
  children: ReactNode;
}) {
  const active = view === "connect" ? "lines" : view;

  return (
    <div className="app">
      <Rail view={view} unread={unread} />
      <Sidebar />
      <div className="app__main">
        <div className="mobilebar" role="navigation" aria-label="Bölümler">
          <span className="mobilebar__brand">
            izgi<span>.</span>
          </span>
          <span className="mobilebar__spacer" />
          {MOBILE_ITEMS.map((item) => (
            <button
              key={item.view}
              type="button"
              className={active === item.view ? "mobilebar__btn is-active" : "mobilebar__btn"}
              aria-label={item.label}
              aria-current={active === item.view ? "page" : undefined}
              onClick={() => navigate(item.view === "inbox" ? DEFAULT_HASH : `#/${item.view}`)}
            >
              <Icon name={item.icon} />
              {item.view === "inbox" && unread > 0 ? (
                <span className="mobilebar__badge" aria-hidden="true">
                  {unread}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <main className="app__content" id="main">
          {children}
        </main>
      </div>
    </div>
  );
}
