import { useEffect, useRef, useState } from "react";

import { shortcutGroups } from "../../domain/shortcuts";
import { isMac, setShortcutsOn, shortcutsOn } from "../../lib/key-target";
import { FormStatus } from "../ui/FormStatus";
import { Icon } from "../ui/Icon";

/**
 * Kısayol yardımı ve tek tuş kısayollarını kapatma anahtarı (WCAG 2.1.4). Değiştiricili
 * kısayollar (⌘K) anahtardan etkilenmez.
 */
export function ShortcutHelp({
  onClose,
  role = "admin",
}: {
  onClose: () => void;
  role?: "admin" | "agent";
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [on, setOn] = useState(shortcutsOn);
  const groups = shortcutGroups(isMac(), role);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="help"
      aria-labelledby="help-title"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="help__box">
        <header className="help__head">
          <h2 id="help-title">Klavye kısayolları</h2>
          <button type="button" className="iconbtn" aria-label="Kapat" onClick={onClose}>
            <Icon name="close" />
          </button>
        </header>
        <label className="help__toggle">
          <input
            type="checkbox"
            checked={on}
            onChange={(e) => {
              setOn(e.target.checked);
              setShortcutsOn(e.target.checked);
            }}
          />
          Tek tuşlu kısayollar açık
        </label>
        {/* Ayrılmış durum satırı: anahtar değişince altındaki gruplar kaymaz. */}
        <FormStatus
          note={on ? null : "Tek tuşlu kısayollar kapalı; yalnız değiştiricili olanlar çalışır."}
          lines={2}
        />
        {groups.map((g) => (
          <section key={g.title} className="help__group" aria-label={g.title}>
            <h3>{g.title}</h3>
            <dl>
              {g.items.map((s) => (
                <div
                  key={`${g.title}-${s.label}`}
                  className={s.single && !on ? "help__row help__row--off" : "help__row"}
                >
                  <dt>
                    {s.keys.map((k, i) => (
                      <span key={k + i}>
                        {i > 0 && " "}
                        <kbd>{k}</kbd>
                      </span>
                    ))}
                  </dt>
                  <dd>{s.label}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </dialog>
  );
}
