import { FILTER_LABELS } from "../../domain/chats";
import type { DemoMode } from "../../domain/types";
import { useWorkspace } from "../../state/workspace";
import { navigate } from "../../lib/use-route";
import { DEFAULT_HASH } from "../../lib/route";
import { Icon } from "../ui/Icon";

const DEMO_OPTIONS: ReadonlyArray<{ value: DemoMode; label: string }> = [
  { value: "normal", label: "Normal" },
  { value: "empty", label: "Boş gelen kutusu" },
  { value: "error", label: "Yükleme hatası" },
  { value: "offline", label: "Hat çevrimdışı" },
  { value: "restricted", label: "Hat kısıtlı" },
  { value: "gap", label: "Mesaj boşluğu" },
];

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { filter, setFilter, counts, activeLine, demo, setDemo } = useWorkspace();

  const choose = (next: typeof filter) => {
    setFilter(next);
    navigate(DEFAULT_HASH);
    onNavigate?.();
  };

  return (
    <aside className="sidebar" aria-label="Gelen kutusu menüsü">
      <div className="sidebar__brand">
        <span className="sidebar__wordmark">
          izgi<span>.</span>
        </span>
        <span className="sidebar__env">klinik</span>
      </div>

      <div className="sidebar__group">
        <div className="sidebar__title">Gelen Kutusu</div>
        {FILTER_LABELS.filter((item) => item.id !== "closed" && item.id !== "spam" && item.id !== "favourite").map(
          (item) => (
            <button
              key={item.id}
              type="button"
              className={filter === item.id ? "navitem is-active" : "navitem"}
              aria-current={filter === item.id ? "true" : undefined}
              onClick={() => choose(item.id)}
            >
              <span className="navitem__label">{item.label}</span>
              {counts[item.id] > 0 ? (
                <span className={item.id === "unread" ? "navitem__count is-hot" : "navitem__count"}>
                  {counts[item.id]}
                </span>
              ) : null}
            </button>
          ),
        )}
      </div>

      <div className="sidebar__group">
        <div className="sidebar__title">Kişisel</div>
        <button
          type="button"
          className={filter === "favourite" ? "navitem is-active" : "navitem"}
          onClick={() => choose("favourite")}
        >
          <Icon name="star" className="navitem__icon" />
          Favoriler
          <span className="navitem__count">{counts.favourite}</span>
        </button>
        <button
          type="button"
          className={filter === "closed" ? "navitem is-active" : "navitem"}
          onClick={() => choose("closed")}
        >
          <Icon name="check" className="navitem__icon" />
          Kapatılan
          <span className="navitem__count">{counts.closed}</span>
        </button>
        <button
          type="button"
          className={filter === "spam" ? "navitem is-active" : "navitem"}
          onClick={() => choose("spam")}
        >
          <Icon name="alert" className="navitem__icon" />
          Spam
          <span className="navitem__count">{counts.spam}</span>
        </button>
      </div>

      <div className="sidebar__group">
        <div className="sidebar__title">Kanallar</div>
        <div className="channel">
          <Icon name="whatsapp" className="channel__icon" />
          <span className="channel__body">
            <span className="channel__name">
              <span className="channel__dot" aria-hidden="true" />
              {activeLine?.label ?? "Hat yok"}
            </span>
            <span className="channel__meta">{activeLine?.phoneMasked ?? "Henüz bağlanmadı"}</span>
          </span>
        </div>
      </div>

      <div className="sidebar__foot">
        <label className="demopick">
          <span className="demopick__label">Demo durumu</span>
          <select
            className="demopick__select"
            value={demo}
            onChange={(event) => setDemo(event.target.value as DemoMode)}
          >
            {DEMO_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <p className="sidebar__note">Tasarım önizlemesi · sahte veri</p>
      </div>
    </aside>
  );
}
