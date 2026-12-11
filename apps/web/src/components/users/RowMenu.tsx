import { useEffect, useRef, useState } from "react";

import { Icon } from "../ui/Icon";

export interface RowMenuItem {
  key: string;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/**
 * Satır "Diğer" menüsü (sözleşme §3.13, §5.2). Açılır pencere tablo kaydırma alanında
 * kırpılmasın diye `position: fixed` çizilir; konum, açılırken CSSOM ile (`style.setProperty`,
 * CSP'de satır içi stil özniteliği değildir) iki özel özelliğe yazılır. Kaydırma/yeniden
 * boyutlandırmada kapanır. Esc kapatır ve odağı açan düğmeye döndürür; ↑/↓ öğeler arasında gezer.
 */
export function RowMenu({ label, items, id }: { label: string; items: RowMenuItem[]; id: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const rect = button.current?.getBoundingClientRect();
    if (rect && panel.current) {
      panel.current.style.setProperty("--menu-top", `${Math.round(rect.bottom + 6)}px`);
      panel.current.style.setProperty(
        "--menu-right",
        `${Math.round(window.innerWidth - rect.right)}px`,
      );
    }
    panel.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        setOpen(false);
        button.current?.focus();
        return;
      }
      if (event.type === "pointerdown" && root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    window.addEventListener("resize", close);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("scroll", close, true);
    };
  }, [open]);

  const move = (event: React.KeyboardEvent, step: number) => {
    const all = [
      ...(panel.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []),
    ];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    if (all.length === 0) return;
    event.preventDefault();
    all[(at + step + all.length) % all.length]?.focus();
  };

  return (
    <div className="rowmenu" ref={root}>
      <button
        ref={button}
        type="button"
        className="iconbtn"
        aria-label={label}
        title="Diğer"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Icon name="more" />
      </button>
      {open && (
        <div
          ref={panel}
          className="rowmenu__panel card"
          id={id}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") move(e, 1);
            else if (e.key === "ArrowUp") move(e, -1);
          }}
        >
          {items.map((item) => (
            <button
              key={item.key}
              type="button"
              className={item.danger ? "rowmenu__item rowmenu__item--danger" : "rowmenu__item"}
              disabled={item.disabled}
              title={item.disabled ? "Bağlantı yok" : undefined}
              onClick={() => {
                setOpen(false);
                button.current?.focus();
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
