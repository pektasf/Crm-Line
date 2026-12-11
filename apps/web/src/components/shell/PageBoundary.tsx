import { Component, Suspense, type ReactNode } from "react";

import { EmptyState } from "../ui/EmptyState";
import { Skeleton } from "../ui/Skeleton";

/**
 * Tembel yüklenen sayfanın iskelet geri dönüşü: sabit yükseklikli kart satırları (yerleşim
 * kaymasın). Görsel süstür; "yükleniyor" bilgisini aria-busy + gizli metin verir.
 */
export function PageSkeleton() {
  return (
    <div className="page page--loading" aria-busy="true">
      <p className="sr-only" role="status">
        Sayfa yükleniyor
      </p>
      <div className="pageskel__stats" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card pageskel__stat">
            <Skeleton width="sm" />
            <Skeleton width="xs" shape="pill" />
          </div>
        ))}
      </div>
      <div className="card pageskel__table" aria-hidden="true">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="pageskel__row">
            <Skeleton width="md" />
            <Skeleton width="sm" />
            <Skeleton width="xs" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Sayfa parçası yüklenemezse (ağ kopukluğu, yeni sürüm yayınlandı) hata sınırı yakalar.
 * React.lazy başarısız içe aktarımı önbelleğe aldığından "Yeniden dene" sayfayı tazeler.
 */
export class PageErrorBoundary extends Component<
  { children: ReactNode; resetKey: string },
  { failed: boolean; key: string }
> {
  override state = { failed: false, key: this.props.resetKey };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    props: { resetKey: string },
    state: { failed: boolean; key: string },
  ) {
    // Başka sayfaya geçilince hata durumu sıfırlanır.
    return props.resetKey === state.key ? null : { failed: false, key: props.resetKey };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="page">
        <EmptyState
          icon="alert"
          alert
          title="Sayfa yüklenemedi"
          description="Bağlantı kopmuş ya da panel güncellenmiş olabilir."
        >
          <button type="button" className="btn" onClick={() => window.location.reload()}>
            Yeniden dene
          </button>
        </EmptyState>
      </div>
    );
  }
}

/** Tembel sayfa sarmalayıcısı: hata sınırı + iskelet. */
export function LazyPage({ id, children }: { id: string; children: ReactNode }) {
  return (
    <PageErrorBoundary resetKey={id}>
      <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
    </PageErrorBoundary>
  );
}
