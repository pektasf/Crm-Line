import { viewHash, type View } from "../../lib/route";
import { Icon, type IconName } from "../ui/Icon";

const ITEMS: [View, IconName, string][] = [
  ["inbox", "inbox", "Gelen kutusu"],
  ["follow", "clock", "Takip"],
  ["lines", "phone", "Hatlar"],
  ["users", "users", "Kullanıcılar"],
];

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
  return (
    <nav className="rail" aria-label="Bölümler">
      <span className="logo rail__logo" aria-hidden="true">
        i
      </span>
      {ITEMS.map(([key, icon, label]) => (
        <a
          key={key}
          href={viewHash(key)}
          className="rail__btn"
          aria-current={view === key ? "page" : undefined}
          title={label}
        >
          <Icon name={icon} />
          <span className="rail__label">{label}</span>
          {key === "follow" && waiting > 0 && <span className="rail__badge">{waiting}</span>}
        </a>
      ))}
      <span className="rail__spacer" />
      <button type="button" className="rail__btn" onClick={onLogout} title={`Çıkış (${name})`}>
        <Icon name="logout" />
        <span className="rail__label">Çıkış</span>
      </button>
    </nav>
  );
}
