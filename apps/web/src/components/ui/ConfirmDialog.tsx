import { useEffect, useRef, type ReactNode } from "react";

import { FormStatus } from "./FormStatus";
import { Icon } from "./Icon";

/**
 * Geri alınamaz eylem onayı (K45, hat kaldırma). Yerleşik `<dialog>` (showModal): odak pencere
 * içinde kalır, Esc ve "Vazgeç" kapatır, odak açan öğeye döner. "Ne olacak / ne olmayacak"
 * iki liste olarak açıkça yazılır; yazarak onay istenmez. Hata pencere içindeki ayrılmış durum
 * satırında gösterilir (FormStatus, kaymasız); başarıda pencereyi çağıran kapatır.
 * `window.confirm` iki listeyi taşıyamadığı için sözleşme §3.1 sapmasıdır (ADR-017 notu).
 */
export function ConfirmDialog({
  title,
  description,
  will,
  wont,
  confirmLabel,
  busyLabel = "İşleniyor…",
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: {
  title: string;
  description: string;
  will: readonly ReactNode[];
  wont: readonly ReactNode[];
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    if (!dialog.current?.open) dialog.current?.showModal();
    return () => {
      // Açan düğme hâlâ sayfadaysa odak ona döner (kaldırılan satırda düğme yoksa ana bölgeye).
      if (opener?.isConnected) opener.focus();
      else document.getElementById("main")?.focus();
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="confirm"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-desc"
      onClose={onCancel}
    >
      <div className="confirm__box">
        <header className="confirm__head">
          <span className="confirm__icon" aria-hidden="true">
            <Icon name="alert" />
          </span>
          <div>
            <h2 id="confirm-title">{title}</h2>
            <p id="confirm-desc">{description}</p>
          </div>
        </header>
        <div className="confirm__cols">
          <section className="confirm__list" aria-labelledby="confirm-will">
            <h3 id="confirm-will">Ne olacak</h3>
            <ul>
              {will.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
          <section className="confirm__list confirm__list--keep" aria-labelledby="confirm-wont">
            <h3 id="confirm-wont">Ne olmayacak</h3>
            <ul>
              {wont.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
          </section>
        </div>
        <div className="formactions">
          <FormStatus error={error} lines={2} className="formactions__start" />
          {/* Varsayılan odak güvenli seçenekte. */}
          <button type="button" className="btn btn--ghost" autoFocus onClick={onCancel}>
            Vazgeç
          </button>
          <button type="button" className="btn btn--danger" disabled={busy} onClick={onConfirm}>
            <Icon name="close" /> {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
