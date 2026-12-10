import type { LineView } from "../services/api";

export type LineHealth = {
  online: number;
  total: number;
  /** ok: hepsi çevrimiçi · partial: bir kısmı · down: hiçbiri · none: hat yok. */
  level: "ok" | "partial" | "down" | "none";
};

/** Üst çubuktaki "x/y hat çevrimiçi" rozeti: yalnız WORKING çevrimiçi sayılır. */
export function lineHealth(lines: readonly LineView[]): LineHealth {
  const total = lines.length;
  const online = lines.filter((l) => l.status === "WORKING").length;
  const level = total === 0 ? "none" : online === total ? "ok" : online === 0 ? "down" : "partial";
  return { online, total, level };
}

/** Yan menü genişlik tercihi (localStorage). Bilinmeyen değer daralmış sayılır. */
export const RAIL_PREF_KEY = "izgi.rail.open";
export const readRailOpen = (stored: string | null) => stored === "1";
