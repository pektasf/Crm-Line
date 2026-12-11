import { useEffect, useRef } from "react";

import { reloadOnVisibility, shouldTick } from "../domain/live";

/**
 * Görünür sekmede `ms` aralıkla `fn` çağırır (yoklama). Gizli sekmede durur; sekme görünür
 * olunca hemen bir kez çalışır. `fn` değişse de aralık yeniden kurulmaz.
 */
export function usePoll(fn: () => void, ms: number, active = true) {
  const latest = useRef(fn);
  latest.current = fn;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (shouldTick(document.hidden)) latest.current();
    }, ms);
    let wasHidden = document.hidden;
    const onVisibility = () => {
      if (reloadOnVisibility(wasHidden, document.hidden)) latest.current();
      wasHidden = document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ms, active]);
}
