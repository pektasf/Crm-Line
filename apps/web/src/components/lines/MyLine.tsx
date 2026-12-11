import { waitingChats } from "../../domain/follow";
import { statusLabel } from "../../domain/inbox";
import { inboxHash } from "../../lib/route";
import type { StateView } from "../../services/api";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { ChangePassword } from "../users/ChangePassword";

/**
 * Danışman: Hattım özet sayfası (ADR-021). Yalnız hat durumu, yanıt bekleyen sayısı ve kendi
 * parolası; mesaj içeriği burada gösterilmez, içerik yalnız Gelen kutusundadır. Hattım içeriği
 * zaten sunucuda danışmana özel süzülür (state.lines yalnız kendi hattı).
 */
export function MyLine({
  state,
  offline = false,
  onLogout,
}: {
  state: StateView;
  offline?: boolean;
  onLogout: () => void;
}) {
  const waiting = waitingChats(state.chats).length;
  return (
    <div className={offline ? "page page--stale" : "page"}>
      <h1 className="sr-only">Hattım</h1>
      {state.lines.length === 0 && (
        <EmptyState
          compact
          icon="phone"
          title="Henüz hat yok"
          description="Size henüz hat açılmadı; yöneticinize başvurun."
        />
      )}
      <div className="stats">
        {state.lines.map((l) => (
          <Kpi
            key={l.id}
            label={`Hat durumu · ${l.name}`}
            value={offline ? "Bilinmiyor" : statusLabel(l.status)}
            icon="phone"
            tone={!offline && l.status === "WORKING" ? "neutral" : "warn"}
          />
        ))}
        <Kpi
          label="Yanıt bekleyen"
          value={waiting}
          icon="clock"
          tone={waiting > 0 ? "caution" : "neutral"}
        />
      </div>
      <p className="myline__actions">
        <a className="btn" href={inboxHash(null)}>
          <Icon name="inbox" /> Gelen kutusuna git
        </a>
        <button type="button" className="btn" onClick={onLogout}>
          <Icon name="logout" /> Çıkış
        </button>
      </p>
      <ChangePassword />
    </div>
  );
}
