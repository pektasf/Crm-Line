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
  // Daire kendi ölçüsünü taşır (avatar); genişlik sınıfı yalnız çizgi ve hap içindir.
  const size = shape === "circle" ? "" : ` skel--w-${width}`;
  return <span className={`skel skel--${shape}${size}`} aria-hidden="true" />;
}
