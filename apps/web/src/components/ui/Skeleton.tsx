/**
 * İskelet yer tutucu. Genişlik sınıf ölçeğiyle verilir (CSP: satır içi stil yok).
 * Görsel süstür (aria-hidden); "yükleniyor" bilgisini kapsayıcı (aria-busy + metin) verir.
 * Hareket azaltma tercihinde nabız animasyonu genel kuralla kapanır.
 */
export function Skeleton({
  shape = "line",
  width = "full",
}: {
  shape?: "line" | "circle" | "pill";
  width?: "xs" | "sm" | "md" | "lg" | "full";
}) {
  return <span className={`skel skel--${shape} skel--w-${width}`} aria-hidden="true" />;
}
