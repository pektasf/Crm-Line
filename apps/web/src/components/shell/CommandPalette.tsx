import { useEffect, useId, useMemo, useRef, useState } from "react";

import {
  groupPalette,
  paletteItems,
  paletteStep,
  searchPalette,
  type PaletteItem,
  type PaletteSource,
} from "../../domain/palette";
import { Icon, type IconName } from "../ui/Icon";

const KIND_ICON: Record<PaletteItem["kind"], IconName> = {
  page: "grid",
  action: "play",
  chat: "whatsapp",
  line: "phone",
  user: "users",
};

/**
 * ⌘K komut paleti: yerleşik dialog (odak tuzağı ve Esc tarayıcıdan), combobox + listbox.
 * Odak arama kutusunda kalır; seçenek `aria-activedescendant` ile bildirilir. Her açılışta
 * sıfırdan kurulur (üst bileşen yalnız açıkken çizer).
 */
export function CommandPalette({
  source,
  onRun,
  onClose,
}: {
  source: PaletteSource;
  onRun: (item: PaletteItem) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const uid = useId();
  const items = useMemo(() => paletteItems(source), [source]);
  const results = useMemo(() => searchPalette(items, query), [items, query]);
  const groups = useMemo(() => groupPalette(results), [results]);
  const optionId = (i: PaletteItem) => `${uid}-${i.id}`;
  const current = results[Math.min(active, results.length - 1)] ?? null;

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  useEffect(() => {
    if (current) document.getElementById(optionId(current))?.scrollIntoView({ block: "nearest" });
  });

  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Komut paleti"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className="palette__box">
        <div className="palette__search">
          <Icon name="search" />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${uid}-list`}
            aria-activedescendant={current ? optionId(current) : undefined}
            aria-autocomplete="list"
            aria-label="Sohbet, hat, kullanıcı, sayfa veya eylem ara"
            placeholder="Sohbet, hat, kullanıcı, sayfa veya eylem ara"
            autoComplete="off"
            spellCheck={false}
            // İletişim kutusunun ilk odaklanabilir öğesi: tarayıcı odağı buraya verir.
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
                e.preventDefault();
                setActive(paletteStep(active, results.length, e.key));
              } else if (e.key === "Enter" && current) {
                e.preventDefault();
                onRun(current);
              }
            }}
          />
          <kbd aria-hidden="true">Esc</kbd>
        </div>
        <div className="palette__results" id={`${uid}-list`} role="listbox" aria-label="Sonuçlar">
          {groups.map((g) => (
            <div key={g.kind} role="group" aria-label={g.title} className="palette__group">
              <div className="palette__title" aria-hidden="true">
                {g.title}
              </div>
              {g.items.map((item) => (
                <div
                  key={item.id}
                  id={optionId(item)}
                  role="option"
                  aria-selected={item === current}
                  className="palette__item"
                  // Odak arama kutusunda kalır; tıklama onu kaçırmaz.
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(results.indexOf(item))}
                  onClick={() => onRun(item)}
                >
                  <Icon name={KIND_ICON[item.kind]} />
                  <span className="palette__label">{item.label}</span>
                  {item.hint && <span className="palette__hint">{item.hint}</span>}
                </div>
              ))}
            </div>
          ))}
          {results.length === 0 && (
            <p className="palette__empty" role="status">
              “{query.trim()}” için sonuç yok. Sohbet adı, hat, kullanıcı veya sayfa adı deneyin.
            </p>
          )}
        </div>
        <p className="palette__foot" aria-hidden="true">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> gezin
          </span>
          <span>
            <kbd>Enter</kbd> aç
          </span>
        </p>
      </div>
    </dialog>
  );
}
