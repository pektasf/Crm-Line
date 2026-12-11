import { lineHealth } from "../../domain/shell";
import type { View } from "../../lib/route";
import type { LineView } from "../../services/api";
import { isMac, shortcutsOn } from "../../lib/key-target";
import { modKeyLabel } from "../../domain/shortcuts";
import { Icon } from "../ui/Icon";
import { viewLabel } from "./nav";

/** Üst çubuk (52px): konum, ortada komut paleti araması, hat sağlığı ve canlı bağlantı. */
export function TopBar({
  view,
  lines,
  offline,
  isAdmin,
  onPalette,
  onHelp,
}: {
  view: View;
  isAdmin: boolean;
  lines: readonly LineView[] | null;
  offline: boolean;
  onPalette: () => void;
  onHelp: () => void;
}) {
  const health = lines ? lineHealth(lines) : null;
  return (
    <header className="topbar">
      <nav className="crumbs" aria-label="Konum">
        <ol>
          <li className="crumbs__root">izgi</li>
          <li aria-current="page">{viewLabel(view)}</li>
        </ol>
      </nav>
      <button type="button" className="topbar__search" onClick={onPalette}>
        <Icon name="search" />
        <span className="topbar__search-text">Sohbet, hat veya kullanıcı ara…</span>
        <kbd aria-hidden="true">{modKeyLabel(isMac())} K</kbd>
        <span className="sr-only">(komut paleti)</span>
      </button>
      <div className="topbar__status">
        {view === "inbox" && shortcutsOn() && (
          <span className="topbar__keys" aria-hidden="true">
            <kbd>J</kbd>
            <kbd>K</kbd> Gezin
          </span>
        )}
        {health && (
          <a
            href={isAdmin ? "#/lines" : "#/myline"}
            className={`pill pill--${health.level === "ok" ? "ok" : "warn"}`}
          >
            <Icon name={health.level === "ok" ? "phone" : "alert"} />
            {health.level === "none" ? (
              "Hat yok"
            ) : (
              <span>
                <b>
                  {health.online}/{health.total}
                </b>
                <span className="pill__more"> hat bağlı</span>
              </span>
            )}
          </a>
        )}
        <span className={offline ? "pill pill--warn" : "pill pill--live"}>
          {offline ? <Icon name="alert" /> : <span className="livedot" aria-hidden="true" />}
          <span className="pill__more">{offline ? "Bağlantı kopuk" : "Canlı"}</span>
        </span>
        <button
          type="button"
          className="iconbtn topbar__help"
          aria-label="Klavye kısayolları"
          title="Klavye kısayolları (?)"
          onClick={onHelp}
        >
          ?
        </button>
      </div>
    </header>
  );
}
