import { formatDay } from "../../domain/lines";
import type { ArchivedLineView } from "../../services/api";
import { Badge } from "../ui/Badge";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";

/**
 * Kaldırılan hatlar (K45): yalnız sohbeti olanlar. Sohbetler silinmez; yönetici Gelen kutusunda
 * okur, bu hatlardan yanıt gönderilemez. Liste boşsa kart çizilmez; alınamazsa hata gösterilir.
 */
export function ArchivedLines({
  rows,
  failed,
  onRetry,
}: {
  rows: readonly ArchivedLineView[] | null;
  failed: boolean;
  onRetry: () => void;
}) {
  if (!failed && (!rows || rows.length === 0)) return null;
  return (
    <section className="card tablecard" aria-labelledby="archived-title">
      <header className="cardhead">
        <div>
          <h2 id="archived-title">Kaldırılan hatlar</h2>
          <p>
            Sohbetleri silinmedi; yönetici Gelen kutusunda okur. Bu hatlardan yanıt gönderilmez,
            danışman artık görmez.
          </p>
        </div>
        {rows && rows.length > 0 && (
          <Badge tone="neutral" icon="pause">
            {rows.length} hat
          </Badge>
        )}
      </header>
      {failed ? (
        <EmptyState
          compact
          alert
          icon="alert"
          title="Kaldırılan hatlar alınamadı"
          description="Liste sunucudan okunamadı; sohbetler yine de silinmedi."
        >
          <button type="button" className="btn btn--sm" onClick={onRetry}>
            <Icon name="refresh" /> Yeniden dene
          </button>
        </EmptyState>
      ) : (
        <div className="tablecard__scroll">
          <table className="datatable">
            <thead>
              <tr>
                <th>Hat</th>
                <th title="İstanbul saatiyle gün">Kaldırıldı</th>
                <th className="num" title="Hattaki sohbet sayısı; hiçbiri silinmedi">
                  Sohbet
                </th>
              </tr>
            </thead>
            <tbody>
              {rows?.map((l) => (
                <tr key={l.id}>
                  <td>
                    <span className="cell-clip" title={l.name}>
                      {l.name}
                    </span>
                  </td>
                  <td>{formatDay(l.archivedAt)}</td>
                  <td className="num">{l.chats}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
