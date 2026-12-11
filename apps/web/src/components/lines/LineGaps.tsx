import { useCallback, useEffect, useState } from "react";

import { formatGap, lastGaps } from "../../domain/lines";
import { api, type GapView } from "../../services/api";
import { Badge } from "../ui/Badge";
import { Icon } from "../ui/Icon";
import { Skeleton } from "../ui/Skeleton";

type Load = { state: "loading" } | { state: "failed" } | { state: "ok"; gaps: GapView[] };

/** Hattın son 3 kopukluğu; yalnız "Ayrıntı" açıldığında istenir (tablo yüklenirken N istek atılmaz). */
export function LineGaps({ lineId, id }: { lineId: string; id: string }) {
  const [load, setLoad] = useState<Load>({ state: "loading" });
  const fetchGaps = useCallback(() => {
    setLoad({ state: "loading" });
    let live = true;
    api.gaps(lineId).then(
      (gaps) => live && setLoad({ state: "ok", gaps: lastGaps(gaps) }),
      () => live && setLoad({ state: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [lineId]);
  useEffect(() => fetchGaps(), [fetchGaps]);

  return (
    <div className="linegaps" id={id} aria-busy={load.state === "loading"}>
      <h3 className="linegaps__title">Son kopukluklar</h3>
      {load.state === "loading" ? (
        <div aria-hidden="true">
          <Skeleton width="lg" />
          <Skeleton width="md" />
          <span className="sr-only">Yükleniyor</span>
        </div>
      ) : load.state === "failed" ? (
        <p className="linegaps__fail" role="alert">
          <Icon name="alert" /> Kopukluk bilgisi alınamadı.{" "}
          <button type="button" className="link" onClick={fetchGaps}>
            <Icon name="refresh" /> Yeniden dene
          </button>
        </p>
      ) : load.gaps.length === 0 ? (
        <p className="linegaps__empty">Kayıtlı kopukluk yok.</p>
      ) : (
        <ul className="linegaps__list">
          {load.gaps.map((g) => {
            const f = formatGap(g);
            return (
              <li key={g.from}>
                {f.from} –{" "}
                {f.ongoing ? (
                  <Badge tone="warn" icon="alert">
                    Sürüyor
                  </Badge>
                ) : (
                  f.to
                )}{" "}
                · {f.kind}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
