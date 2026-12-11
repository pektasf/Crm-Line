import { CRITICAL_MINUTES, WARN_MINUTES } from "../../../../sandbox/src/wait-levels.js";
import { GUIDE_HASH } from "../../lib/route";
import { HelpCard, HelpSection } from "../ui/HelpCard";

/** Sütun başlıklarının kısa açıklaması: tabloda `title`, yardımda sözlük (aynı kaynak). */
export const USER_COLUMNS: readonly { label: string; text: string }[] = [
  { label: "Kişi", text: "Ad ve giriş e-postası." },
  { label: "Rol", text: "Yönetici ya da Danışman; ne yapabileceğini belirler." },
  { label: "Durum", text: "Etkin: giriş yapabilir. Askıda: giriş yapamaz." },
  { label: "Hattı", text: "Kişiye bağlı WhatsApp hattı ve bağlantı durumu; yoksa —." },
  {
    label: "Son giriş / Son görülme",
    text: "Son parola girişi ve panelde son işlem zamanı (yaklaşık).",
  },
  {
    label: "Açık / Bekleyen",
    text: "Hattındaki açık sohbet sayısı / yanıt bekleyen (son mesajı karşı taraftan) sohbet sayısı.",
  },
  {
    label: "En uzun bekleme",
    text: `Yanıt bekleyen en eski sohbetin süresi; ${WARN_MINUTES} dk dikkat, ${CRITICAL_MINUTES} dk kritik.`,
  },
  {
    label: "İlk yanıt (7 g)",
    text: "Son 7 günde gelen mesaja ilk yanıtın ortalama süresi (telefondan yazılanlar dahil).",
  },
];

export const columnHint = (label: string) => USER_COLUMNS.find((c) => c.label === label)?.text;

/**
 * Kullanıcılar sayfası açıklaması (K45). Kurallar koddan: roller ADR-021, işlemler ADR-016
 * (askı ve parola sıfırlamada oturumlar anında kapanır, son yönetici düşürülemez).
 */
export function UsersHelp({ defaultOpen }: { defaultOpen: boolean }) {
  return (
    <HelpCard
      title="Kullanıcılar nasıl yönetilir?"
      summary="Roller, kullanıcı ekleme, hat atama, askıya alma ve parola sıfırlama"
      icon="users"
      defaultOpen={defaultOpen}
    >
      <HelpSection id="uh-roles" title="Roller ne yapabilir?">
        <ul>
          <li>
            <b>Yönetici:</b> tüm hatları ve sohbetleri görür, sohbette <b>Müdahale et</b> ile yanıt
            yazar; Takip, Hatlar, Kullanıcılar, Raporlar ve Ayarlar'ı kullanır.
          </li>
          <li>
            <b>Danışman:</b> yalnız kendi sohbetlerini (kendi hattındakiler ve kendisine
            devredilenler) görür ve yanıtlar; Gelen kutusu ve Hattım sayfalarını kullanır.
            Yöneticiye özel notları ve diğer danışmanların sohbetlerini görmez.
          </li>
        </ul>
      </HelpSection>

      <HelpSection id="uh-add" title="Kullanıcı nasıl eklenir?">
        <ol>
          <li>
            <b>Kullanıcı ekle</b> deyin; ad soyad, e-posta, parola (en az 8 karakter) ve rolü yazın.
          </li>
          <li>
            Parolayı kişiye güvenli bir yoldan iletin; kişi girişten sonra kendisi değiştirir.
          </li>
          <li>
            Kişinin WhatsApp hattı için <a href="#/lines">Hatlar</a> sayfasında <b>Yeni hat aç</b>:
            kişiyi seçin, Bağla deyip QR okutun.
          </li>
        </ol>
      </HelpSection>

      <HelpSection id="uh-line" title="Hat ataması">
        <p>
          Her kullanıcıya en çok bir hat açılır; hat Hatlar sayfasında kişiye bağlanır. Hat başka
          kişiye taşınmaz: gerekiyorsa Hatlar'da hattı <b>Kaldır</b>, yeni kişiye yeni hat açın
          (eski sohbetler silinmez).
        </p>
      </HelpSection>

      <HelpSection id="uh-actions" title="İşlemler ne yapar?">
        <ul>
          <li>
            <b>Askıya al:</b> kişi hemen çıkış yapar (tüm oturumları kapanır) ve giriş yapamaz.
            Hattı açık kalır; WhatsApp bağlantısını Hatlar'dan ayrıca kesin.
          </li>
          <li>
            <b>Etkinleştir:</b> askıdaki kişi yeniden giriş yapabilir.
          </li>
          <li>
            <b>Parola sıfırla:</b> yeni parolayı siz yazarsınız ya da boş bırakınca geçici parola
            üretilir ve yalnız bir kez ekranda görünür. Kişinin tüm oturumları kapanır, giriş kilidi
            kalkar.
          </li>
          <li>
            <b>Düzenle:</b> ad ve rol. Kendi rolünüzü değiştiremez, kendinizi askıya alamazsınız;
            son yönetici düşürülemez.
          </li>
        </ul>
      </HelpSection>

      <HelpSection id="uh-cols" title="Tablo sütunları" wide>
        <dl className="helpcard__terms">
          {USER_COLUMNS.map((c) => (
            <div key={c.label}>
              <dt>{c.label}</dt>
              <dd>{c.text}</dd>
            </div>
          ))}
        </dl>
        <p>
          Ayrıntı: <a href={GUIDE_HASH}>Kullanım kılavuzu → Kullanıcılar</a>.
        </p>
      </HelpSection>
    </HelpCard>
  );
}
