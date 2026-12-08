import type { Message } from "../../domain/types";
import { Avatar } from "../ui/Avatar";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { StatusPill, Tag } from "../ui/StatusPill";
import { ConnectionBanner } from "../inbox/ConnectionBanner";
import { MessageItem } from "../inbox/MessageItem";

const SWATCHES = [
  { name: "Ray", value: "#0E1116", note: "dikey gezinme" },
  { name: "Vurgu", value: "#0E9F6E", note: "nokta, tik, odak" },
  { name: "Eylem", value: "#0B7A55", note: "dolgulu buton" },
  { name: "Giden", value: "#F0F7F3", note: "giden mesaj" },
  { name: "Okunmadı", value: "#B45309", note: "sayaç, yıldız" },
  { name: "Zemin", value: "#F6F8F7", note: "çalışma alanı" },
  { name: "Yüzey", value: "#FFFFFF", note: "kart, panel" },
  { name: "Yüzey 2", value: "#EEF3F0", note: "kontrol zemini" },
  { name: "Seçili", value: "#E9F2ED", note: "aktif satır" },
  { name: "Çizgi", value: "#E6E9E8", note: "kenarlık" },
  { name: "Metin", value: "#0F172A", note: "gövde" },
  { name: "Soluk", value: "#667080", note: "yardımcı metin" },
  { name: "Hata", value: "#B91C1C", note: "kopuk hat" },
] as const;

const DEMO_MESSAGES: Message[] = [
  {
    id: "d1",
    direction: "in",
    at: "10:02",
    day: "today",
    body: { type: "text", text: "Merhaba, dolgu için randevu alabilir miyim?" },
  },
  {
    id: "d2",
    direction: "out",
    at: "10:04",
    day: "today",
    body: { type: "text", text: "Tabii, hangi gün sizin için uygun?" },
  },
];

export function DesignPage() {
  return (
    <div className="page">
      <header className="pagehead">
        <div>
          <h1 className="pagehead__title">Tasarım galerisi</h1>
          <p className="pagehead__sub">
            M1 bileşenleri, renkler ve durumlar. Bu sayfa tasarımın tek kaynağıdır; hepsi sahte
            veriyle çalışır.
          </p>
        </div>
      </header>

      <section className="gsec">
        <h2 className="gsec__title">Renkler</h2>
        <div className="swatches">
          {SWATCHES.map((swatch) => (
            <div key={swatch.name} className="sw">
              <span className="sw__chip" style={{ background: swatch.value }} />
              <span className="sw__name">{swatch.name}</span>
              <span className="sw__value">{swatch.value}</span>
              <span className="sw__note">{swatch.note}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Tipografi</h2>
        <div className="typescale">
          <div className="typescale__row">
            <span className="typescale__sample typescale__sample--h1">Sayfa başlığı</span>
            <span className="typescale__meta">20 px · 600 · 1.3</span>
          </div>
          <div className="typescale__row">
            <span className="typescale__sample typescale__sample--h2">Sohbet başlığı</span>
            <span className="typescale__meta">16 px · 600 · 1.3</span>
          </div>
          <div className="typescale__row">
            <span className="typescale__sample">Gövde metni ve mesajlar</span>
            <span className="typescale__meta">14 px · 400 · 1.5</span>
          </div>
          <div className="typescale__row">
            <span className="typescale__sample typescale__sample--small">Yardımcı metin</span>
            <span className="typescale__meta">12.5 px · 400 · 1.45</span>
          </div>
          <div className="typescale__row">
            <span className="typescale__sample typescale__sample--small">
              Etiket ve zaman damgası
            </span>
            <span className="typescale__meta">11 px · 600 · 0.05em</span>
          </div>
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Butonlar</h2>
        <div className="row">
          <button type="button" className="btn btn--primary">
            <Icon name="plus" />
            Birincil
          </button>
          <button type="button" className="btn">
            İkincil
          </button>
          <button type="button" className="btn btn--danger">
            Bağlantıyı kes
          </button>
          <button type="button" className="btn btn--ghost">
            Hayalet
          </button>
          <button type="button" className="btn" disabled>
            Pasif
          </button>
          <button type="button" className="iconbtn" aria-label="Panel">
            <Icon name="panel" />
          </button>
          <button type="button" className="iconbtn is-on" aria-label="Seçili">
            <Icon name="star" />
          </button>
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Durumlar</h2>
        <div className="row">
          <StatusPill tone="ok">Bağlı</StatusPill>
          <StatusPill tone="warn">QR bekliyor</StatusPill>
          <StatusPill tone="bad">Koptu</StatusPill>
          <StatusPill tone="neutral">Durduruldu</StatusPill>
          <StatusPill tone="info">Bilgi</StatusPill>
        </div>
        <div className="row row--gap">
          <Tag tone="info">grup</Tag>
          <Tag tone="warn">Lead</Tag>
          <Tag tone="neutral">randevu</Tag>
          <Tag tone="ok">açık</Tag>
          <span className="badge-channel">
            <Icon name="whatsapp" />
            WhatsApp
          </span>
          <span className="chatrow__badge">3</span>
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Avatarlar</h2>
        <div className="row">
          <Avatar name="Ayşe Yıldız" size="xs" />
          <Avatar name="Mehmet Kaya" size="sm" />
          <Avatar name="Diş Ekibi" size="md" />
          <Avatar name="Zeynep Tan" size="lg" />
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Mesaj balonları</h2>
        <div className="design__chat">
          {DEMO_MESSAGES.map((message) => (
            <MessageItem
              key={message.id}
              message={message}
              chatName="Ayşe Yıldız"
              showReceipt={message.id === "d2"}
              onOpenImage={() => undefined}
              onRetryMedia={() => undefined}
            />
          ))}
          <div className="gaprow">
            <Icon name="alert" />
            <span>10:12 – 10:40 arasında mesaj alınmadı</span>
          </div>
          <div className="divider">
            <span>Geçmiş mesajlar</span>
          </div>
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Bildirim şeritleri</h2>
        <div className="design__stack">
          <ConnectionBanner demo="offline" />
          <ConnectionBanner demo="restricted" />
          <div className="banner banner--info">
            <Icon name="shield" />
            <span>Gönderim ayrı bir adımda açılacak; şimdilik yalnızca izleme.</span>
          </div>
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Boş, hata ve yetki durumları</h2>
        <div className="design__empties">
          <EmptyState
            compact
            icon="inbox"
            title="Sohbet yok"
            description="Hat bağlandığında sohbetler burada görünür."
          />
          <EmptyState
            compact
            icon="alert"
            title="Yüklenemedi"
            description="Bağlantıyı kontrol edip yeniden deneyin."
          />
          <EmptyState
            compact
            icon="lock"
            title="Yetkiniz yok"
            description="Bu sohbeti görme yetkiniz bulunmuyor."
          />
        </div>
      </section>

      <section className="gsec">
        <h2 className="gsec__title">Ölçüler</h2>
        <div className="tokens">
          <div className="token">
            <span className="token__box" style={{ width: 8, height: 8 }} />
            <span>Boşluk: 4 · 8 · 12 · 16 · 24 · 32 px</span>
          </div>
          <div className="token">
            <span className="token__box token__box--radius" />
            <span>Köşe: 4 · 6 · 8 · 10 · 12 · 14 px · kapsül 999</span>
          </div>
          <div className="token">
            <span className="token__box token__box--shadow" />
            <span>Gölge: 0 1px 2px rgba(15,23,42,.06) · yükselti 0 2px 12px</span>
          </div>
          <div className="token">
            <span className="token__box token__box--control" />
            <span>Kontrol: 28 · 32 · 36 px · dokunmada 44 px</span>
          </div>
        </div>
      </section>
    </div>
  );
}
