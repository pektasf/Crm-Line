import { useCallback, useEffect, useState } from "react";

import { api, type StateView, type UserActivityView } from "../services/api";

/**
 * Kullanıcı takibi. Canlı durum her değiştiğinde (anlık sinyal veya 15 sn yoklama) yeniden
 * okunur; bu yüzden ayrı bir zamanlayıcı yoktur.
 */
export function useActivity(state: StateView | null) {
  const [rows, setRows] = useState<UserActivityView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const reload = useCallback(
    () =>
      api.activity().then(
        (next) => {
          setRows(next);
          setFailed(false);
        },
        () => setFailed(true),
      ),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload, state]);
  return { rows, failed, reload };
}
