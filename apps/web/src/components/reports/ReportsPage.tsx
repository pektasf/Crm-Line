import { useState } from "react";

import { shortDuration } from "../../domain/activity";
import { lineSummaries } from "../../domain/follow";
import { lineTone } from "../../domain/inbox";
import { initials } from "../../domain/format";
import {
  WAIT_LABELS,
  barPct,
  firstResponseRows,
  lineReport,
  reportKpis,
  staffRows,
  volumeRows,
  waitBuckets,
} from "../../domain/reports";
import type { StateView } from "../../services/api";
import { useActivity } from "../../state/use-activity";
import { useFirstResponse, useVolume } from "../../state/use-reports";
import { BarRow, type BarTone } from "../ui/BarRow";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Kpi } from "../ui/Kpi";
import { LineStatus } from "../ui/LineStatus";
import { Skeleton } from "../ui/Skeleton";

const NO_CHATS = (
  <EmptyState
    compact
    icon="inbox"
    title="Henüz sohbet yok"
    description="Hatlara mesaj geldikçe burada sayılır."
  />
);

function CardSkeleton() {
  return (
    <div aria-busy="true">
      <p className="sr-only" role="status">
        Yükleniyor
      </p>
      <div aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="pageskel__row">
            <Skeleton width="md" />
            <Skeleton width="sm" />
            <Skeleton width="xs" />
          </div>
        ))}
      </div>
    </div>
  );
}

function CardError({ title, onRetry }: { title: string; onRetry: () => void }) {
  return (
    <EmptyState
      compact
      alert
      icon="alert"
      title={title}
      description="Rapor sunucudan okunamadı. Bağlantıyı denetleyip yeniden deneyin."
    >
      <button type="button" className="btn btn--sm" onClick={onRetry}>
        <Icon name="refresh" /> Yeniden dene
      </button>
    </EmptyState>
  );
}

const WAIT_TONES: Record<keyof typeof WAIT_LABELS, BarTone> = {
  fresh: "neutral",
  late: "caution",
  overdue: "danger",
};

/** Yönetici: anlık durum raporları ve sunucudan gelen iki dağılım (ADR-020). */
export function ReportsPage({ state, offline = false }: { state: StateView; offline?: boolean }) {
  const { lines, chats } = state;
  const { rows: people, failed: peopleFailed, reload: reloadPeople } = useActivity(state);
  const [days, setDays] = useState<7 | 30>(7);
  const volume = useVolume(days);
  const first = useFirstResponse();

  const kpis = reportKpis(chats, people);
  const buckets = waitBuckets(chats);
  const keys = ["fresh", "late", "overdue"] as const;
  const staff = people ? staffRows(people) : null;
  const lineRows = lineReport(lines, chats);
  const order = new Map(lineSummaries(lines, chats).map((l, i) => [l.id, i]));
  lineRows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const vol = volume.data ? volumeRows(volume.data) : null;
  const fr = first.data ? firstResponseRows(first.data) : null;

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <header className="pagehead">
        <div className="pagehead__text">
          <h1 className="pagehead__title">Raporlar</h1>
          <p className="pagehead__sub">
            Raporlar anlık durumu gösterir; geçmiş dönem kıyası yoktur.
          </p>
        </div>
      </header>

      <div className="stats">
        <Kpi label="Yanıt bekleyen" value={kpis.waiting} icon="clock" />
        <Kpi
          label="1 saati geçen"
          value={kpis.overdue}
          icon="alert"
          tone={kpis.overdue > 0 ? "danger" : "neutral"}
        />
        <Kpi label="Okunmamış sohbet" value={kpis.unread} icon="inbox" />
        <Kpi
          label="Ort. ilk yanıt (7 g)"
          value={shortDuration(kpis.avgFirstResponseSec)}
          icon="chart"
        />
      </div>

      <div className="split">
        <section className="card tablecard" aria-labelledby="rep-wait">
          <header className="cardhead">
            <div>
              <h2 id="rep-wait">Bekleme dağılımı</h2>
              <p>Yanıt bekleyen sohbetler, bekleme süresine göre</p>
            </div>
          </header>
          {chats.length === 0 ? (
            NO_CHATS
          ) : (
            <div className="barlist">
              {keys.map((k) => (
                <BarRow
                  key={k}
                  label={WAIT_LABELS[k]}
                  tone={WAIT_TONES[k]}
                  pct={barPct(buckets[k], kpis.waiting)}
                  value={`${buckets[k]} sohbet`}
                />
              ))}
            </div>
          )}
        </section>

        <section className="card tablecard" aria-labelledby="rep-first">
          <header className="cardhead">
            <div>
              <h2 id="rep-first">İlk yanıt süresi</h2>
              <p>Son 7 gün, yanıtlanan dönemler</p>
            </div>
          </header>
          {first.loading ? (
            <CardSkeleton />
          ) : first.failed || !fr || !first.data ? (
            <CardError title="İlk yanıt dağılımı alınamadı" onRetry={() => void first.reload()} />
          ) : first.data.total === 0 ? (
            <EmptyState
              compact
              icon="clock"
              title="Yanıtlanan dönem yok"
              description="Son 7 günde yanıtlanmış bir bekleme dönemi bulunmuyor."
            />
          ) : (
            <>
              <div className="barlist">
                {fr.rows.map((r) => (
                  <BarRow
                    key={r.key}
                    label={r.label}
                    tone={
                      r.key === "under15m" ? "neutral" : r.key === "over60m" ? "danger" : "caution"
                    }
                    pct={r.pct}
                    value={`${r.count} dönem`}
                  />
                ))}
              </div>
              <p className="cardnote muted">
                Toplam {first.data.total} dönem · ortanca {shortDuration(first.data.medianSec)}.
                {fr.lowSample && " Örnek az; dağılım yanıltıcı olabilir."} Telefondan yazılan
                yanıtlar dahildir.
              </p>
            </>
          )}
        </section>
      </div>

      <section className="card tablecard" aria-labelledby="rep-volume">
        <header className="cardhead">
          <div>
            <h2 id="rep-volume">Günlük mesaj hacmi</h2>
            <p>Gelen ve giden mesaj sayısı, gün gün</p>
          </div>
          <div className="segmented" role="group" aria-label="Gün sayısı">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                className="segmented__btn"
                aria-pressed={days === d}
                onClick={() => setDays(d)}
              >
                {d} gün
              </button>
            ))}
          </div>
        </header>
        {volume.loading ? (
          <CardSkeleton />
        ) : volume.failed || !vol ? (
          <CardError title="Mesaj hacmi alınamadı" onRetry={() => void volume.reload()} />
        ) : !vol.some((r) => r.known) ? (
          <EmptyState
            compact
            icon="chart"
            title="Henüz mesaj yok"
            description="Mesaj geldikçe günlük hacim burada görünür."
          />
        ) : (
          <>
            <div className="barlist">
              {vol.map((r) => (
                <BarRow
                  key={r.date}
                  label={r.label}
                  pct={r.pct}
                  muted={!r.known}
                  value={r.known ? `${r.received} gelen · ${r.sent} giden` : "veri yok"}
                />
              ))}
            </div>
            <p className="cardnote muted">
              Çubuk, gelen ve giden toplamını gösterir. Kurulumdan önceki günler "veri yok"tur, 0
              değildir. Sayılar yaklaşıktır.
            </p>
          </>
        )}
      </section>

      <section className="card tablecard" aria-labelledby="rep-lines">
        <header className="cardhead">
          <div>
            <h2 id="rep-lines">Hat başına</h2>
            <p>Bekleyen ve okunmamış sohbet</p>
          </div>
        </header>
        {lines.length === 0 ? (
          <EmptyState
            compact
            icon="phone"
            title="Henüz hat yok"
            description="Her danışmana bir hat açılır; bağlantı QR ile kurulur."
          />
        ) : chats.length === 0 ? (
          NO_CHATS
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th>Hat</th>
                  <th>Durum</th>
                  <th className="num">Bekleyen</th>
                  <th className="num">Okunmamış</th>
                  <th>Bekleyen payı</th>
                </tr>
              </thead>
              <tbody>
                {lineRows.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <span className={`linepill line-tone-${lineTone(lines, l.id)}`}>
                        <span className="linepill__name">{l.name}</span>
                      </span>
                    </td>
                    <td>
                      <LineStatus status={l.status} />
                    </td>
                    <td className="num">{l.waiting}</td>
                    <td className="num">{l.unread}</td>
                    <td className="barcell">
                      <BarRow label={l.name} pct={l.pct} value={`${l.waiting}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card tablecard" aria-labelledby="rep-people">
        <header className="cardhead">
          <div>
            <h2 id="rep-people">Kullanıcı kıyası (bugün)</h2>
            <p>Danışman başına</p>
          </div>
        </header>
        {peopleFailed && !people ? (
          <CardError title="Kullanıcı bilgisi alınamadı" onRetry={() => void reloadPeople()} />
        ) : !staff ? (
          <CardSkeleton />
        ) : chats.length === 0 || staff.length === 0 ? (
          chats.length === 0 ? (
            NO_CHATS
          ) : (
            <EmptyState
              compact
              icon="users"
              title="Kullanıcı bilgisi yok"
              description="Hattı olan etkin kullanıcı burada listelenir."
            />
          )
        ) : (
          <div className="tablecard__scroll">
            <table className="datatable">
              <thead>
                <tr>
                  <th>Kişi</th>
                  <th>Hattı</th>
                  <th className="num">Bugün gön./alın.</th>
                  <th className="num">Bekleyen</th>
                  <th className="num">İlk yanıt (7 g)</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <span className="person">
                        <span className="avatar avatar--sm" aria-hidden="true">
                          {initials(u.name)}
                        </span>
                        <span className="cell-clip">{u.name}</span>
                      </span>
                    </td>
                    <td>{u.lineStatus ? <LineStatus status={u.lineStatus} /> : "—"}</td>
                    <td className="num">
                      {u.sentToday} / {u.receivedToday}
                      <span className="cell-sub">hattın tüm mesajları</span>
                    </td>
                    <td className="num">{u.waitingChats}</td>
                    <td className="num">{shortDuration(u.avgFirstResponseSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
