import type { View } from "../lib/route";

export type Role = "admin" | "agent";

/**
 * Sayfa görünürlüğü (ADR-021, K43). Danışman yalnız Gelen kutusu ve Hattım'ı görür; Takip,
 * Kullanıcılar ve Hatlar yönetici sayfasıdır. Bu yalnız yardımcıdır: güvenlik sunucudadır
 * (yönetici uçları 403, başka hattın sohbeti 404). Hattım yönetici için anlamsızdır.
 * Kullanım kılavuzu (`guide`) iki role de açıktır: statik metindir, hiçbir uç çağırmaz.
 */
const AGENT_VIEWS: readonly View[] = ["inbox", "myline", "guide"];

export const viewAllowed = (view: View, role: Role): boolean =>
  role === "admin" ? view !== "myline" : AGENT_VIEWS.includes(view);

/** İzinsiz sayfaya (adres çubuğu, eski bağlantı) gidiş Gelen kutusuna döner. */
export const guardView = (view: View, role: Role): View =>
  viewAllowed(view, role) ? view : "inbox";
