import type { ReactNode } from "react";

import { Icon } from "./Icon";

/**
 * Kaymasız durum satırı (form ve kart sonu). İki canlı bölge (`status` ve `alert`) her zaman
 * DOM'dadır, aynı ızgara hücresinde üst üste durur ve yüksekliği sabittir (`lines` satır):
 * mesaj gelince, gidince ya da uzun olunca sayfa kaymaz; ekran okuyucu bölgeyi önceden tanıdığı
 * için duyurur. Sığmayan metin görsel olarak kırpılır (üç nokta); tam metin DOM'da kalır (ekran
 * okuyucu kesmeden okur) ve `title` ile üzerine gelince görünür. Hata varken not gösterilmez.
 */
export function FormStatus({
  note,
  tone = "info",
  error,
  lines = 1,
  className,
}: {
  note?: string | null;
  /** `ok`: olumlu sonuç (onay ikonu, vurgu rengi); `info`: nötr sunucu mesajı. */
  tone?: "info" | "ok";
  error?: string | null;
  /** Ayrılan satır sayısı (sabit yükseklik): kart sonunda 1, dar akışta (giriş, iletişim) 2. */
  lines?: 1 | 2;
  className?: string;
}) {
  const showNote = !!note && !error;
  const base = lines === 2 ? "formstatus formstatus--2" : "formstatus";
  return (
    <div className={className ? `${base} ${className}` : base}>
      <p role="status" className={`formstatus__msg formstatus__msg--${tone}`}>
        {showNote && (
          <>
            {tone === "ok" && <Icon name="check" />}
            <span className="formstatus__text" title={note}>
              {note}
            </span>
          </>
        )}
      </p>
      <p role="alert" className="formstatus__msg formstatus__msg--error">
        {error && (
          <>
            <Icon name="alert" />
            <span className="formstatus__text" title={error}>
              {error}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

/**
 * Sayfa düzeyi işlem bildirimleri (Hatlar, Kullanıcılar). Sayfanın sonunda, görünür alanın
 * altına yapışık durur (`position: sticky`); akıştaki içeriği itmez (tabloda tıklanan satır
 * yerinden oynamaz). Yapışık öğe akıştaki yerini korur: sayfa sonunda kendi yüksekliği kadar yer
 * ayrılıdır, son satır hiçbir zaman altında kalmaz. ≤760 px'te tam genişlikte alt şerittir.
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
