import { useEffect, useRef, type ReactNode } from "react";

import { createBannerAnchor } from "../../domain/shell";

/** İçerik kaydırıcıları: sayfa, sohbet listesi, mesaj akışı, çekmece gövdesi. */
const SCROLLERS = ".page, .list__rows, .thread__messages, .details__body";

/**
 * Bant alanı. Bant gelip gidince (bağlantı, Zoho, kapatma anahtarı; liste içi bağlantı uyarısı)
 * altındaki içerik alanı daralır/genişler; kullanıcı kaydırmışsa kaydırıcılar aynı miktar
 * kaydırılır ve görünen satırlar ekranda yerinde kalır. ResizeObserver yerleşimden sonra,
 * çizimden önce çalışır: ara kare görünmez. Mantık saf ve testli: `createBannerAnchor`.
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
    const root = () => (scope === "parent" ? el.parentElement : document.getElementById("main"));
    // Kırpılmamış son konum: kaydırma olayı bir sonraki karede gelir, çapadan sonra.
    const last = new WeakMap<object, number>();
    const onScroll = (e: Event) => {
      if (e.target instanceof HTMLElement && e.target.matches(SCROLLERS))
        last.set(e.target, e.target.scrollTop);
    };
    const scrollRoot = root();
    scrollRoot?.addEventListener("scroll", onScroll, { capture: true, passive: true });
    const anchor = createBannerAnchor(el.offsetHeight, (t) => last.get(t));
    const observer = new ResizeObserver(() => {
      anchor(el.offsetHeight, root()?.querySelectorAll<HTMLElement>(SCROLLERS) ?? []);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      scrollRoot?.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [scope]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
