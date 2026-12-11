import { useState } from "react";

import { initials } from "../../domain/format";
import { RAIL_PREF_KEY, readRailOpen } from "../../domain/shell";
import { viewHash, type View } from "../../lib/route";
import { lineHealth } from "../../domain/shell";
import type { ChatView, LineView, Role } from "../../services/api";
import { LinePicker } from "../inbox/LinePicker";
import { Icon } from "../ui/Icon";
import { Mark } from "../ui/Mark";
import { navFor, railCurrent } from "./nav";

function storedOpen() {
  try {
    return readRailOpen(localStorage.getItem(RAIL_PREF_KEY));
  } catch {
    return false;
  }
}

/** Ray seçicisinin düğme kimliği (çip × sonrası odak buraya döner). */
export const RAIL_LINE_PICKER_ID = "rail-line-picker";

/** Ray hat seçicisi verisi; yalnız yöneticide verilir (ADR-021: danışmanda hat süzgeci yok). */
export type RailLineFilter = {
  lines: LineView[];
  chats: ChatView[];
  value: string;
  onChange: (id: string) => void;
  /** Hat sahibinin adı (seçicide gösterilir ve aranır); kullanıcı listesi gelene kadar boş döner. */
  userName?: (userId: string | null) => string;
};

export type RailCounts = { unread: number; waiting: number; lineAlerts: number };

/** Bölüm rozetleri: renk tek başına değil, sayı + ekran okuyucu metniyle. */
const BADGE: Partial<Record<View, { key: keyof RailCounts; tone: string; sr: string }>> = {
  inbox: { key: "unread", tone: "", sr: " okunmamış" },
  follow: { key: "waiting", tone: " rail__badge--wait", sr: " bekleyen" },
  lines: { key: "lineAlerts", tone: " rail__badge--warn", sr: " bağlı olmayan hat" },
  myline: { key: "lineAlerts", tone: " rail__badge--warn", sr: " bağlı olmayan hat" },
};

const ROLE_LABEL: Record<Role, string> = { admin: "Yönetici", agent: "Danışman" };

/** Genişlemiş rayda öğelerin üstündeki bölüm etiketi (görsel; gezinmenin adı "Bölümler"). */
const SECTION_LABEL: Record<Role, string> = {
  admin: "Operasyon ve yönetim",
  agent: "Çalışma alanı",
};

/**
 * Beyaz ray (ADR-022): daralmış 64px, genişlemiş 232px, ≤760px 56px; tercih tarayıcıda saklanır.
 * Marka satırı 52px; daralmışken aç/kapa düğmesi marka satırının altında tek satırdır.
 * Yöneticide marka satırının altında hat seçicisi ve hat sağlığı (x/y bağlı) durur (dilim 2b);
 * ≤760px'te seçici rayda gizlidir, liste başındaki seçici kullanılır.
 */
export function Rail({
  view,
  counts,
  name,
  role,
  onLogout,
  lineFilter,
}: {
  lineFilter?: RailLineFilter | null;
  view: View;
  counts: RailCounts;
  name: string;
  role: Role;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(storedOpen);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(RAIL_PREF_KEY, next ? "1" : "0");
    } catch {
      // Depolama kapalıysa tercih yalnız bu oturumda geçerlidir.
    }
  };

  return (
    <nav className={open ? "rail rail--open" : "rail"} aria-label="Bölümler">
      <div className="rail__brand">
        <span className="rail__tile">
          <Mark />
        </span>
        <span className="rail__word" aria-hidden="true">
          izgi
        </span>
        <button
          type="button"
          className="rail__toggle"
          aria-expanded={open}
          aria-controls="rail-items"
          aria-label={open ? "Menüyü daralt" : "Menüyü genişlet"}
          title={open ? "Menüyü daralt" : "Menüyü genişlet"}
          onClick={toggle}
        >
          <Icon name="sidebar" />
        </button>
      </div>
      {lineFilter && <RailLines filter={lineFilter} compact={!open} />}
      <p className="rail__section" aria-hidden="true">
        {SECTION_LABEL[role]}
      </p>
      <ul className="rail__items" id="rail-items">
        {navFor(role).map(({ view: key, icon, label }) => {
          const badge = BADGE[key];
          const count = badge ? counts[badge.key] : 0;
          return (
            <li key={key}>
              <a
                href={viewHash(key)}
                className="rail__btn"
                aria-current={railCurrent(view, role) === key ? "page" : undefined}
                title={open ? undefined : label}
              >
                <Icon name={icon} />
                <span className="rail__label">{label}</span>
                {badge && count > 0 && (
                  <span className={`rail__badge${badge.tone}`}>
                    {count > 99 ? "99+" : count}
                    <span className="sr-only">{badge.sr}</span>
                  </span>
                )}
              </a>
            </li>
          );
        })}
      </ul>
      <span className="rail__spacer" />
      <div className="rail__foot">
        <span className="rail__avatar" aria-hidden="true" title={name}>
          {initials(name)}
        </span>
        <p className="rail__user">
          <span className="rail__name" title={name}>
            {name}
          </span>
          <span className="rail__role">{ROLE_LABEL[role]}</span>
        </p>
        <button
          type="button"
          className="rail__logout"
          onClick={onLogout}
          aria-label="Çıkış yap"
          title={`Çıkış (${name})`}
        >
          <Icon name="logout" />
        </button>
      </div>
    </nav>
  );
}

/** Ray hat seçicisi + altında hat sağlığı bağlantısı (genişlemiş rayda; üst çubuktaki hap yerine). */
function RailLines({ filter, compact }: { filter: RailLineFilter; compact: boolean }) {
  const health = lineHealth(filter.lines);
  return (
    <div className="rail__lines">
      <LinePicker
        variant="rail"
        compact={compact}
        triggerId={RAIL_LINE_PICKER_ID}
        lines={filter.lines}
        chats={filter.chats}
        value={filter.value}
        onChange={filter.onChange}
        {...(filter.userName ? { userName: filter.userName } : {})}
      />
      <a
        href="#/lines"
        className={health.level === "ok" ? "rail__health" : "rail__health rail__health--warn"}
      >
        <Icon name={health.level === "ok" ? "phone" : "alert"} />
        {health.level === "none" ? (
          "Hat yok"
        ) : (
          <span>
            <b>
              {health.online}/{health.total}
            </b>{" "}
            hat bağlı
          </span>
        )}
      </a>
    </div>
  );
}
