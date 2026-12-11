import { useCallback, useEffect, useState } from "react";

import { api, type FirstResponseReportView, type VolumeReportView } from "../services/api";

/** Tek rapor ucu: sayfa açılışında ve elle yenilemede okunur; yoklama yok (ADR-020). */
function useReport<T>(fetcher: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    return fetcher().then(
      (next) => {
        setData(next);
        setFailed(false);
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      },
    );
  }, [fetcher]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, failed, loading, reload: load };
}

const firstResponse = () => api.reportFirstResponse();

/** Gün sayısı değişince yeniden okunur. */
export function useVolume(days: 7 | 30) {
  const fetcher = useCallback(() => api.reportVolume(days), [days]);
  return useReport<VolumeReportView>(fetcher);
}

export const useFirstResponse = () => useReport<FirstResponseReportView>(firstResponse);
