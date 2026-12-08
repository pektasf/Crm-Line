import { useEffect, useRef, useState } from "react";

import { waitingChats } from "../../domain/follow";
import { lineTone, statusLabel } from "../../domain/inbox";
import type { ChatView, LineView } from "../../services/api";
import { Icon } from "../ui/Icon";

/** Aranabilir hat seçici: hat sayısı arttığında da kullanılabilir. */
export function LinePicker({
  lines,
  chats,
  value,
  onChange,
}: {
  lines: LineView[];
  chats: ChatView[];
  value: string;
  onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const waiting = waitingChats(chats);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event.type === "pointerdown" && root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const choose = (id: string) => {
    onChange(id);
    setOpen(false);
    setQuery("");
  };
  const needle = query.toLocaleLowerCase("tr");
  const current = lines.find((l) => l.id === value);

  return (
    <div className="picker" ref={root}>
      <button
        type="button"
        className={value ? "btn btn--primary" : "btn"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="phone" />
        <span className="picker__label">{current?.name ?? "Tüm hatlar"}</span>
        <Icon name="chevron" />
      </button>
      {open && (
        <div className="picker__panel card">
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Hat ara"
            aria-label="Hat ara"
          />
          <ul>
            <li>
              <button type="button" aria-pressed={!value} onClick={() => choose("")}>
                <span className="grow">Tüm hatlar</span>
                <small>{lines.length}</small>
              </button>
            </li>
            {lines
              .filter((l) => l.name.toLocaleLowerCase("tr").includes(needle))
              .map((l) => {
                const count = waiting.filter((c) => c.lineId === l.id).length;
                return (
                  <li key={l.id}>
                    <button
                      type="button"
                      className={`line-tone-${lineTone(lines, l.id)}`}
                      aria-pressed={value === l.id}
                      onClick={() => choose(l.id)}
                    >
                      <span className={l.status === "WORKING" ? "dot dot--ok" : "dot"} />
                      <span className="grow">
                        {l.name}
                        <small>{statusLabel(l.status)}</small>
                      </span>
                      {count > 0 && <span className="count count--warn">{count} bekleyen</span>}
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      )}
    </div>
  );
}
