import { useEffect, useRef } from "react";

import { Icon } from "../ui/Icon";

/** Yerleşik dialog: odak tuzağı ve Esc tarayıcıdan gelir. Her tıklama kapatır. */
export function MediaViewer({ src, onClose }: { src: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="viewer" onClose={onClose} onClick={onClose}>
      <button type="button" className="iconbtn viewer__close" aria-label="Kapat">
        <Icon name="close" />
      </button>
      <img src={src} alt="Fotoğraf" />
    </dialog>
  );
}
