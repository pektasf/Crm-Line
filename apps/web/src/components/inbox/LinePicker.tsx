import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";

import { lineTone, statusLabel } from "../../domain/inbox";
import { waitingByLine } from "../../domain/line-filter";
import { filterLines, lineHealth, lineStatusTone } from "../../domain/shell";
import type { ChatView, LineView } from "../../services/api";
import { Icon } from "../ui/Icon";

const noUser = () => "";

/**
 * Aranabilir hat seçici (ADR-022 karar 4). İki yerde aynı süzgeci (Panel `useLineFilter`) yazar:
 * - `variant="list"`: liste başındaki ikonlu düğme; yalnız ≤760px'te görünür (CSS).
 * - `variant="rail"`: raydaki kart ("Tüm hatlar (N)" ya da hat adı + durum); ≥761px'te görünür.
 * Açılır panel: arama, ↑/↓ ile gezinme, Enter seçer, Esc kapatır ve odağı düğmeye döndürür,
 * dışarı tıklama kapatır. Bekleyen sayıları tek geçişte (`waitingByLine`).
 */
export function LinePicker({
  lines,
  chats,
  value,
  onChange,
  variant = "list",
  compact = false,
  triggerId,
  userName = noUser,
}: {
  lines: LineView[];
  chats: ChatView[];
  value: string;
  onChange: (id: string) => void;
  variant?: "list" | "rail";
  /** Daralmış ray: yalnız nokta; ad `title` ve ekran okuyucu metninde. */
  compact?: boolean;
  triggerId?: string;
  /** Hat sahibinin adı: satırda gösterilir, aramada eşleşir (kullanıcıya göre hat bulma). */
  userName?: (userId: string | null) => string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const waiting = useMemo(() => waitingByLine(chats), [chats]);

  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        setOpen(false);
        setQuery("");
        button.current?.focus();
        return;
      }
      if (root.current?.contains(event.target as Node)) return;
      setOpen(false);
      setQuery("");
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
    button.current?.focus();
  };
  const visible = filterLines(lines, "all", query, userName);
  const current = lines.find((l) => l.id === value);

  // ↑/↓: arama kutusu ve seçenekler arasında; Enter arama kutusunda ilk sonucu seçer.
  const onPanelKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const field = e.target instanceof HTMLInputElement;
    if (e.key === "Enter" && field) {
      e.preventDefault();
      const first = query.trim() ? visible[0] : undefined;
      if (first) choose(first.id);
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const items = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-pick]") ?? []);
    if (items.length === 0) return;
    e.preventDefault();
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") items[at < 0 ? 0 : Math.min(at + 1, items.length - 1)]?.focus();
    else if (at <= 0) panel.current?.querySelector("input")?.focus();
    else items[at - 1]?.focus();
  };

  const allLabel = `Tüm hatlar (${lines.length})`;
  const health = lineHealth(lines);
  const ok = current ? lineStatusTone(current.status).tone === "ok" : health.level === "ok";
  // Seçili hatta durum metni; tüm hatlarda sağlık (görünür satırı rayda ayrı bağlantıdır).
  const owner = (userId: string | null) => userName(userId);
  const meta = current
    ? [owner(current.userId), statusLabel(current.status)].filter(Boolean).join(" · ")
    : health.level === "none"
      ? "Hat yok"
      : `${health.online}/${health.total} bağlı`;
  const name = current?.name ?? (variant === "rail" ? allLabel : "Tüm hatlar");

  return (
    <div className={variant === "rail" ? "picker railpick" : "picker picker--line"} ref={root}>
      {variant === "rail" ? (
        <button
          ref={button}
          id={triggerId}
          type="button"
          className="railpick__btn"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? panelId : undefined}
          title={compact ? `Hat: ${name} · ${meta}` : undefined}
          onClick={() => setOpen(!open)}
        >
          <span className={ok ? "dot dot--ok" : "dot"} aria-hidden="true" />
          <span className="railpick__text" aria-hidden="true">
            <span className="railpick__name">{name}</span>
            {current && <span className="railpick__meta">{meta}</span>}
          </span>
          <span className="sr-only railpick__sr">
            Hat süzgeci: {name}, {meta}
          </span>
          <Icon name="chevron" />
        </button>
      ) : (
        <button
          ref={button}
          id={triggerId}
          type="button"
          className={value ? "btn btn--primary" : "btn"}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpen(!open)}
        >
          <Icon name="phone" />
          <span className="picker__label">{current?.name ?? "Tüm hatlar"}</span>
          <Icon name="chevron" />
        </button>
      )}
      {open && (
        <div
          ref={panel}
          id={panelId}
          role="dialog"
          aria-label="Hat seç"
          className="picker__panel card linepick"
          onKeyDown={onPanelKey}
        >
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Hat veya kişi ara"
            aria-label="Hat veya kişi ara"
          />
          <ul className="linepick__list">
            <li>
              <button type="button" data-pick aria-pressed={!value} onClick={() => choose("")}>
                <span className="grow">Tüm hatlar</span>
                <small>{lines.length}</small>
              </button>
            </li>
            {visible.map((l) => {
              const count = waiting.get(l.id) ?? 0;
              const lineOk = lineStatusTone(l.status).tone === "ok";
              return (
                <li key={l.id}>
                  <button
                    type="button"
                    data-pick
                    className={`line-tone-${lineTone(lines, l.id)}`}
                    aria-pressed={value === l.id}
                    onClick={() => choose(l.id)}
                  >
                    <span className={lineOk ? "dot dot--ok" : "dot"} aria-hidden="true" />
                    <span className="grow">
                      {l.name}
                      <small>
                        {[owner(l.userId), statusLabel(l.status)].filter(Boolean).join(" · ")}
                      </small>
                    </span>
                    {count > 0 && <span className="count count--warn">{count} bekleyen</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {query.trim() && visible.length === 0 && (
            <p className="linepick__empty">Eşleşen hat ya da kişi yok.</p>
          )}
        </div>
      )}
    </div>
  );
}
