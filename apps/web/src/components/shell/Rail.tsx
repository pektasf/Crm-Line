import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { navigate } from "../../lib/use-route";
import { DEFAULT_HASH } from "../../lib/route";

export type AppView = "inbox" | "lines" | "connect" | "design";

const PRIMARY = [
  { view: "inbox", icon: "inbox", label: "Gelen kutusu" },
  { view: "lines", icon: "phone", label: "Hatlar" },
  { view: "design", icon: "grid", label: "Tasarım" },
] as const;

export function Rail({ view, unread }: { view: AppView; unread: number }) {
  const active = view === "connect" ? "lines" : view;

  return (
    <nav className="rail" aria-label="Bölümler">
      <a className="rail__logo" href={DEFAULT_HASH} aria-label="izgi, gelen kutusu">
        i
      </a>

      {PRIMARY.map((item) => (
        <button
          key={item.view}
          type="button"
          className={active === item.view ? "rail__btn is-active" : "rail__btn"}
          aria-label={item.label}
          aria-current={active === item.view ? "page" : undefined}
          title={item.label}
          onClick={() => navigate(item.view === "inbox" ? DEFAULT_HASH : `#/${item.view}`)}
        >
          <Icon name={item.icon} />
          {item.view === "inbox" && unread > 0 ? (
            <span className="rail__badge" aria-hidden="true">
              {unread}
            </span>
          ) : null}
        </button>
      ))}

      <span className="rail__sep" />

      <button type="button" className="rail__btn" disabled title="Kişiler (yakında)">
        <Icon name="users" />
      </button>
      <button type="button" className="rail__btn" disabled title="Raporlar (yakında)">
        <Icon name="chart" />
      </button>

      <span className="rail__spacer" />
      <Avatar name="Siz Yönetici" size="sm" />
    </nav>
  );
}
