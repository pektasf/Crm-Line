import { useEffect, useRef, type ReactNode } from "react";

import { anchoredScrollTop } from "../../domain/shell";

/** İçerik kaydırıcıları: sayfa, sohbet listesi, mesaj akışı, çekmece gövdesi. */
const SCROLLERS = ".page, .list__rows, .thread__messages, .details__body";

/**
 * Bant alanı. Bant gelip gidince (bağlantı, Zoho, kapatma anahtarı; liste içi bağlantı uyarısı)
 * altındaki içerik alanı daralır/genişler; kullanıcı kaydırmışsa kaydırıcılar aynı miktar
 * kaydırılır ve görünen satırlar ekranda yerinde kalır. ResizeObserver çizimden önce çalışır:
 * ara kare görünmez.
 *
 * `scope`: "main" üst çubuk altı bantlar (#main içindeki kaydırıcılar); "parent" bölüm içi
 * bant (yalnız aynı üst öğedeki kaydırıcılar, ör. sohbet listesi satırları).
 */
export function BannerArea({
  children,
  className = "app__banners",
  scope = "main",
}: {
  children: ReactNode;
  className?: string;
  scope?: "main" | "parent";
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    let prev = el.offsetHeight;
    const observer = new ResizeObserver(() => {
      const height = el.offsetHeight;
      const delta = height - prev;
      prev = height;
      if (delta === 0) return;
      const root = scope === "parent" ? el.parentElement : document.getElementById("main");
      root?.querySelectorAll<HTMLElement>(SCROLLERS).forEach((scroller) => {
        const next = anchoredScrollTop(scroller.scrollTop, delta);
        if (next !== scroller.scrollTop) scroller.scrollTop = next;
      });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [scope]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
