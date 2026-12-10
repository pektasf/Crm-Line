/** Kullanıcı takibi sözleşmesi (K38). Tarihler ISO metnidir; mesaj metni yoktur. */
import type { Role } from "./api-types.js";

export interface UserActivityView {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Askıya alınmış kullanıcı giriş yapamaz. */
  suspended: boolean;
  /** Kullanıcının hattı; yoksa null. */
  lineId: string | null;
  /** WAHA oturum durumu (WORKING, SCAN_QR_CODE, ...); hattı yoksa null. */
  lineStatus: string | null;
  lastLoginAt: string | null;
  /** Son istek veya işlem; panel yeniden başlayınca kayıtlı son işleme düşer. */
  lastSeenAt: string | null;
  openChats: number;
  /** Yanıt bekleyen sohbet sayısı. */
  waitingChats: number;
  /** En uzun bekleyenin bekleme başlangıcı. */
  longestWaitingSince: string | null;
  sentToday: number;
  receivedToday: number;
  /** Son 7 günde ilk yanıt süresinin ortalaması (sn); yanıtlanan yoksa null. */
  avgFirstResponseSec: number | null;
}

export interface OwnerSyncView {
  intervalSec: number;
  pageSize: number;
  lastRunAt: string | null;
  lastPassMs: number | null;
  lastPassPages: number | null;
  worstDelaySec: number | null;
  running: boolean;
  manualAt: string | null;
}

export interface OpsView {
  killed: boolean;
  killedAt: string | null;
  ownerSync: OwnerSyncView | null;
}

export interface GapView {
  from: string;
  to: string | null;
  kind: "line" | "panel";
}
