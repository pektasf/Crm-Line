import type { ReactNode } from "react";

import { Icon } from "./Icon";

/**
 * Kaymasız durum satırı (form ve kart sonu). İki canlı bölge (`status` ve `alert`) her zaman
 * DOM'dadır, aynı ızgara hücresinde üst üste durur ve bir satırlık yer hep ayrılıdır: mesaj
 * gelince ya da gidince sayfa kaymaz, ekran okuyucu da bölgeyi önceden tanıdığı için duyurur.
 * Hata varken not gösterilmez (aynı hücrede çakışmasın).
 */
export function FormStatus({
  note,
  tone = "info",
  error,
  className,
}: {
  note?: string | null;
  /** `ok`: olumlu sonuç (onay ikonu, vurgu rengi); `info`: nötr sunucu mesajı. */
  tone?: "info" | "ok";
  error?: string | null;
  className?: string;
}) {
  const showNote = !!note && !error;
  return (
    <div className={className ? `formstatus ${className}` : "formstatus"}>
      <p role="status" className={`formstatus__msg formstatus__msg--${tone}`}>
        {showNote && (
          <>
            {tone === "ok" && <Icon name="check" />}
            <span>{note}</span>
          </>
        )}
      </p>
      <p role="alert" className="formstatus__msg formstatus__msg--error">
        {error && (
          <>
            <Icon name="alert" />
            <span>{error}</span>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * Sayfa düzeyi işlem bildirimleri (Hatlar, Kullanıcılar). Sayfanın sonunda, görünür alanın
 * altına yapışık durur; akıştaki içeriği itmez (tabloda tıklanan satır yerinden oynamaz).
 * Canlı bölgeler her zaman DOM'dadır; içerik `inlinealert` (kapat düğmeli) öğeleridir.
 */
export function PageNotices({ alert, status }: { alert?: ReactNode; status?: ReactNode }) {
  return (
    <div className="pagenotices">
      <div role="alert" className="pagenotices__region">
        {alert}
      </div>
      <div role="status" className="pagenotices__region">
        {status}
      </div>
    </div>
  );
}
