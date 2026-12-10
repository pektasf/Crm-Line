import { useState } from "react";

import { RAIL_PREF_KEY, readRailOpen } from "../../domain/shell";
import { viewHash, type View } from "../../lib/route";
import { Icon } from "../ui/Icon";
import { Mark } from "../ui/Mark";
import { NAV } from "./nav";

function storedOpen() {
  try {
    return readRailOpen(localStorage.getItem(RAIL_PREF_KEY));
  } catch {
    return false;
  }
}

/** Koyu yan menü: daralmış 64px, genişlemiş 216px; tercih tarayıcıda saklanır. */
export function Rail({
  view,
  waiting,
  name,
  onLogout,
}: {
  view: View;
  waiting: number;
  name: string;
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
        <Mark />
        <span className="rail__word" aria-hidden="true">
          izgi
        </span>
      </div>
      <ul className="rail__items" id="rail-items">
        {NAV.map(({ view: key, icon, label }) => (
          <li key={key}>
            <a
              href={viewHash(key)}
              className="rail__btn"
              aria-current={view === key ? "page" : undefined}
              title={open ? undefined : label}
            >
              <Icon name={icon} />
              <span className="rail__label">{label}</span>
              {key === "follow" && waiting > 0 && (
                <span className="rail__badge">
                  {waiting}
                  <span className="sr-only"> bekleyen</span>
                </span>
              )}
            </a>
          </li>
        ))}
      </ul>
      <span className="rail__spacer" />
      <button
        type="button"
        className="rail__btn rail__toggle"
        aria-expanded={open}
        aria-controls="rail-items"
        onClick={toggle}
        title={open ? undefined : "Menüyü genişlet"}
      >
        <Icon name="chevron" />
        <span className="rail__label">{open ? "Menüyü daralt" : "Menüyü genişlet"}</span>
      </button>
      <p className="rail__user" title={name}>
        {name}
      </p>
      <button type="button" className="rail__btn" onClick={onLogout} title={`Çıkış (${name})`}>
        <Icon name="logout" />
        <span className="rail__label">Çıkış</span>
      </button>
    </nav>
  );
}
