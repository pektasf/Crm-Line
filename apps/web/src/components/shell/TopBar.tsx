import { lineHealth } from "../../domain/shell";
import type { View } from "../../lib/route";
import type { LineView } from "../../services/api";
import { Icon } from "../ui/Icon";
import { viewLabel } from "./nav";

/** Üst çubuk (48px): konum, hat sağlığı ve canlı bağlantı göstergesi. */
export function TopBar({
  view,
  lines,
  offline,
}: {
  view: View;
  lines: readonly LineView[] | null;
  offline: boolean;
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
      <div className="topbar__status">
        {health && (
          <span className={`pill pill--${health.level === "ok" ? "ok" : "warn"}`}>
            <Icon name={health.level === "ok" ? "phone" : "alert"} />
            {health.level === "none" ? (
              "Hat yok"
            ) : (
              <span>
                {health.online}/{health.total}
                <span className="pill__more"> hat çevrimiçi</span>
              </span>
            )}
          </span>
        )}
        <span className={offline ? "pill pill--warn" : "pill pill--live"}>
          {offline ? <Icon name="alert" /> : <span className="livedot" aria-hidden="true" />}
          <span className="pill__more">{offline ? "Bağlantı kopuk" : "Canlı"}</span>
        </span>
      </div>
    </header>
  );
}
