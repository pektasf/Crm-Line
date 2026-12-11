import { LINE_STATUS_HELP, sendingRulesText } from "../../domain/lines";
import { GUIDE_HASH } from "../../lib/route";
import { HelpCard, HelpSection } from "../ui/HelpCard";
import { LineStatus } from "../ui/LineStatus";

/**
 * Hatlar sayfasının açıklaması (K45). Kurallar koddan: kullanıcı başına tek hat
 * (0005 `channels_one_qr_per_user`), yalnız etkin kullanıcıya hat (store.createLine), gönderim
 * sınırı (sender.ts LIMITS), kaldırma (K45, append-only). Sayılar gerçek veriden.
 */
export function LinesHelp({
  activeUsers,
  userLines,
  freeUsers,
  defaultOpen,
}: {
  /** Etkin kullanıcı sayısı; liste alınamadıysa null. */
  activeUsers: number | null;
  /** Kullanıcıya bağlı hat sayısı (ortak hat hariç). */
  userLines: number;
  /** Hattı olmayan etkin kullanıcı; liste alınamadıysa null. */
  freeUsers: number | null;
  defaultOpen: boolean;
}) {
  return (
    <HelpCard
      title="Hatlar nasıl çalışır?"
      summary="Hat nedir, kaç hat açılır, QR ile bağlama, durumlar, gönderim sınırı ve kaldırma"
      defaultOpen={defaultOpen}
    >
      <HelpSection id="lh-what" title="Hat nedir?">
        <p>
          Hat, bir WhatsApp numarasının panele bağlı oturumudur. Her hat bir kullanıcıya bağlıdır; o
          numaraya yazılan sohbetler Gelen kutusunda bu hattın adıyla görünür. Danışman yalnız kendi
          sohbetlerini (kendi hattındakiler ve kendisine devredilenler) görür, yönetici hepsini.
        </p>
        <p>
          <b>Ortak hat</b> kurulumla gelen ana hattır; bir kişiye bağlı değildir, sohbetlerini
          yalnız yönetici görür ve kaldırılamaz.
        </p>
      </HelpSection>

      <HelpSection id="lh-count" title="Kaç hat açılabilir?">
        <p>
          <b>Her etkin kullanıcıya en çok bir hat</b> açılır; bu bir veritabanı kuralıdır. Başka bir
          sayı sınırı yoktur: en çok hat sayısı, etkin kullanıcı sayısı artı ortak hattır. Askıdaki
          kullanıcıya yeni hat açılamaz.
        </p>
        <p>
          Şu an:{" "}
          {activeUsers === null ? (
            "kullanıcı sayısı alınamadı."
          ) : (
            <>
              {activeUsers} etkin kullanıcı, {userLines} kullanıcı hattı;{" "}
              <b>{freeUsers ?? 0} kullanıcıya daha hat açılabilir.</b>
            </>
          )}
        </p>
        <p>
          Hattı olmayan kullanıcı kalmadıysa önce <a href="#/users">Kullanıcılar</a> sayfasından
          kullanıcı ekleyin ya da kullanılmayan bir hattı kaldırın.
        </p>
      </HelpSection>

      <HelpSection id="lh-add" title="Hat nasıl eklenir?">
        <ol>
          <li>
            <b>Yeni hat aç</b> kartında hattı olmayan kullanıcıyı seçip <b>Hat aç</b> deyin. Hat
            listeye "Bağlanmadı" durumuyla gelir.
          </li>
          <li>
            Satırdaki <b>Bağla</b> düğmesine basın. Birkaç saniye içinde QR kodu açılır.
          </li>
          <li>
            Telefonda WhatsApp'ı açın: <b>Bağlı cihazlar → Cihaz bağla</b>, ekrandaki kodu okutun.
            Kod birkaç saniyede bir yenilenir.
          </li>
          <li>
            Durum <b>Bağlı</b> olunca hat hazırdır; yeni mesajlar Gelen kutusuna düşer.
          </li>
        </ol>
      </HelpSection>

      <HelpSection id="lh-send" title="Gönderim sınırı ne demek?">
        <p>{sendingRulesText()}</p>
        <p>
          Sınır hat başınadır: yönetici ve danışman aynı hakkı kullanır. Yalnız panelden yapılan
          gönderimler sayılır (başarısız deneme dahil); telefondan yazılanlar sayılmaz. "Son 24 sa.
          gönderim" sütunu bunu gösterir. Sınır dolunca o hattan panelden gönderim durur; süre
          geçtikçe kendiliğinden yeniden açılır.
        </p>
        <p>
          <b>Kapatma anahtarı</b> (Ayarlar → İşletme) açıkken hiçbir hattan panelden gönderim
          yapılmaz ve Zoho'ya yazılmaz; WhatsApp bağlantıları ve gelen mesaj kaydı sürer.
        </p>
      </HelpSection>

      <HelpSection id="lh-status" title="Durumlar ne anlama gelir?" wide>
        <dl className="helpcard__terms">
          {LINE_STATUS_HELP.map((s) => (
            <div key={s.status}>
              <dt>
                <LineStatus status={s.status} />
              </dt>
              <dd>{s.text}</dd>
            </div>
          ))}
        </dl>
      </HelpSection>

      <HelpSection id="lh-remove" title="Kes ile Kaldır farkı" wide>
        <ul>
          <li>
            <b>Kes:</b> WhatsApp bağlantısını kapatır, hat listede kalır. Yeniden bağlamak için{" "}
            <b>Bağla</b> deyip QR okutursunuz.
          </li>
          <li>
            <b>Kaldır</b> (tabloda Ayrıntı satırında, kartta eylemlerde): bağlantıyı kapatır ve
            hattı listeden çıkarır; o kullanıcıya yeniden hat açılabilir.{" "}
            <b>Sohbetler ve mesajlar silinmez</b> (kayıtlar değiştirilemez): "Kaldırılan hatlar"
            listesinde durur, yönetici Gelen kutusunda okur, danışman artık görmez ve bu hattan
            yanıt gönderilemez. Hiç sohbeti olmayan hat listeden tamamen çıkar.
          </li>
        </ul>
        <p>
          Ayrıntı: <a href={GUIDE_HASH}>Kullanım kılavuzu → Hatlar</a>.
        </p>
      </HelpSection>
    </HelpCard>
  );
}
