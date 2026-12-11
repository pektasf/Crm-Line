import { lineHealth } from "../../domain/shell";
import { NEW_LINE_HASH, viewHash, type View } from "../../lib/route";
import type { LineView } from "../../services/api";
import { isMac, shortcutsOn } from "../../lib/key-target";
import { modKeyLabel } from "../../domain/shortcuts";
import { Icon } from "../ui/Icon";
import { viewLabel } from "./nav";

/**
 * Üst çubuk (52px, ADR-022): solda kırıntı (izgi › bölüm › [hat çipi ×] › [kişi adı]); sağda
 * komut paleti araması, yöneticide "Yeni hat bağla (QR)", hat sağlığı, canlı/kopuk ve kısayol
 * yardımı. Kişi adı yalnız gelen kutusunda açık sohbet varsa; yeni veri yok (sohbet listesindeki
 * ad). Hat çipi yalnız yöneticide ve gelen kutusunda, süzgeç varken (dilim 2b). Hat sağlığı hapı
 * yöneticide genişlemiş ray varken ≥761px'te gizlenir (rayda seçicinin altındadır); danışmanda,
 * daralmış rayda ve ≤760px'te burada kalır.
 */
export function TopBar({
  view,
  chatName,
  lineChip,
  onClearLine,
  lines,
  offline,
  isAdmin,
  onPalette,
  onHelp,
}: {
  view: View;
  chatName: string | null;
  /** Gelen kutusu hat süzgecinin hat adı (yalnız yönetici ve gelen kutusu); yoksa null. */
  lineChip: string | null;
  onClearLine: () => void;
  isAdmin: boolean;
  lines: readonly LineView[] | null;
  offline: boolean;
  onPalette: () => void;
  onHelp: () => void;
}) {
  const health = lines ? lineHealth(lines) : null;
  const label = viewLabel(view);
  return (
    <header className="topbar">
      <nav className="crumbs" aria-label="Konum">
        <ol>
          <li className="crumbs__root">izgi</li>
          {chatName || lineChip ? (
            <li>
              <a className="crumbs__link" href={viewHash(view)}>
                {label}
              </a>
            </li>
          ) : (
            <li aria-current="page">{label}</li>
          )}
          {lineChip && (
            <li className="crumbs__chip" aria-current={chatName ? undefined : "page"}>
              <span className="crumbchip">
                <span className="crumbchip__text" title={`Hat: ${lineChip}`}>
                  <span className="sr-only">Hat: </span>
                  {lineChip}
                </span>
                <button
                  type="button"
                  className="crumbchip__x"
                  aria-label="Hat süzgecini kaldır"
                  title="Hat süzgecini kaldır"
                  onClick={onClearLine}
                >
                  <Icon name="close" />
                </button>
              </span>
            </li>
          )}
          {chatName && (
            <li className="crumbs__leaf" aria-current="page">
              <span className="crumbs__text" title={chatName}>
                {chatName}
              </span>
            </li>
          )}
        </ol>
      </nav>
      <div className="topbar__status">
        {view === "inbox" && shortcutsOn() && (
          <span className="topbar__keys" aria-hidden="true">
            <kbd>J</kbd>
            <kbd>K</kbd> Gezin
          </span>
        )}
        <button type="button" className="topbar__search" onClick={onPalette}>
          <Icon name="search" />
          <span className="topbar__search-text">Sohbet, hat veya kullanıcı ara…</span>
          <kbd aria-hidden="true">{modKeyLabel(isMac())} K</kbd>
          <span className="sr-only">(komut paleti)</span>
        </button>
        {isAdmin && (
          <a
            href={NEW_LINE_HASH}
            className="btn btn--primary topbar__new"
            title="Yeni hat bağla (QR)"
          >
            <Icon name="qr" />
            <span className="topbar__new-text">Yeni hat bağla (QR)</span>
          </a>
        )}
        {health && (
          <a
            href={isAdmin ? "#/lines" : "#/myline"}
            className={`pill pill--${health.level === "ok" ? "ok" : "warn"}${isAdmin ? " topbar__health--admin" : ""}`}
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
          <span className={offline ? "livedot livedot--off" : "livedot"} aria-hidden="true" />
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
