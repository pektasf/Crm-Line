import type { DemoMode } from "../../domain/types";
import { Icon } from "../ui/Icon";

export function ConnectionBanner({ demo }: { demo: DemoMode }) {
  if (demo === "offline") {
    return (
      <div className="banner banner--warn" role="status">
        <Icon name="alert" />
        <span>Bağlantı yok. Son görülen 12:04. Yeni mesajlar gecikebilir.</span>
      </div>
    );
  }
  if (demo === "restricted") {
    return (
      <div className="banner banner--bad" role="alert">
        <Icon name="shield" />
        <span>Hat kısıtlandı. Yeniden bağlanma otomatik yapılmaz.</span>
      </div>
    );
  }
  return null;
}
