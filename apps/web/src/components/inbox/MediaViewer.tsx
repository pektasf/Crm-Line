import { useEffect, useRef } from "react";

import { Icon } from "../ui/Icon";
import { ToothXray } from "./ToothXray";

export function MediaViewer({ alt, onClose }: { alt: string; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }

      if (event.key !== "Tab") return;
      const card = cardRef.current;
      if (!card) return;

      const focusables = card.querySelectorAll<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
      );
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus({ preventScroll: true });
    };
  }, [onClose]);

  return (
    <div className="viewer" role="presentation" onClick={onClose}>
      <div
        ref={cardRef}
        className="viewer__card"
        role="dialog"
        aria-modal="true"
        aria-label={`${alt} önizlemesi`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="viewer__bar">
          <span className="viewer__title">{alt}</span>
          <button
            ref={closeRef}
            type="button"
            className="viewer__close"
            onClick={onClose}
            aria-label="Önizlemeyi kapat"
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="viewer__media">
          <ToothXray label={alt} />
        </div>
        <p className="viewer__note">Temsili görsel · gerçek medya bu önizlemede yok</p>
      </div>
    </div>
  );
}
