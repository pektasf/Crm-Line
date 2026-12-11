import type { ReactNode } from "react";

import { CRITICAL_MINUTES, WARN_MINUTES } from "../../../../sandbox/src/wait-levels.js";
import {
  GUIDE_SECTIONS,
  guideAnchor,
  LEAD_CREATE_PER_HOUR,
  LOGIN_LOCK,
  SEND_PROBLEMS,
  type GuideSectionId,
} from "../../domain/guide";
import { LINE_STATUS_HELP, sendingRulesText } from "../../domain/lines";
import { shortcutGroups } from "../../domain/shortcuts";
import { isMac } from "../../lib/key-target";
import { GUIDE_HASH, settingsHash } from "../../lib/route";
import { Icon } from "../ui/Icon";
import { LineStatus } from "../ui/LineStatus";
import "./guide.css";

/** Bölüm başlığına kaydırır ve odağı başlığa verir (hash değişmez; yönlendirme hash'tedir). */
function jumpTo(id: GuideSectionId) {
  const target = document.getElementById(guideAnchor(id));
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const heading = target.querySelector<HTMLElement>("h2");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

function Section({ id, children }: { id: GuideSectionId; children: ReactNode }) {
  const title = GUIDE_SECTIONS.find((s) => s.id === id)?.title ?? "";
  return (
    <section
      id={guideAnchor(id)}
      className="guide__section"
      aria-labelledby={`${guideAnchor(id)}-t`}
    >
      <h2 id={`${guideAnchor(id)}-t`}>{title}</h2>
      {children}
    </section>
  );
}

/**
 * Kullanım kılavuzu (K45): Ayarlar'ın altında (`#/settings/kilavuz`), iki role açık, yalnız
 * statik metin; hiçbir uç çağırmaz. Sayılar kuralın kendi sabitinden okunur (domain/guide.ts,
 * domain/lines.ts, wait-levels.ts); kısayollar yardım penceresiyle aynı kaynaktan
 * (shortcutGroups). Yazdırılabilir: kabuk ve içindekiler baskıda gizlenir (guide.css).
 */
export function GuidePage({ role }: { role: "admin" | "agent" }) {
  const admin = role === "admin";
  const groups = shortcutGroups(isMac(), role);
  return (
    <div className="page">
      <h1 className="sr-only">Kullanım kılavuzu</h1>
      <div className="guide">
        <nav className="guide__toc card" aria-label="Kılavuz bölümleri">
          <p className="guide__toctitle" aria-hidden="true">
            İçindekiler
          </p>
          <ol>
            {GUIDE_SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={GUIDE_HASH}
                  onClick={(e) => {
                    e.preventDefault();
                    jumpTo(s.id);
                  }}
                >
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
          {admin && (
            <a className="guide__back" href={settingsHash()}>
              <Icon name="back" /> Ayarlar'a dön
            </a>
          )}
        </nav>

        <article className="guide__body card">
          <header className="guide__intro">
            <p className="guide__kicker">Kullanım kılavuzu</p>
            <p>
              Bu sayfa paneli adım adım anlatır. Her bölüm bağımsız okunabilir; sol taraftaki
              içindekilerden istediğiniz bölüme gidin. Sayfayı yazdırabilirsiniz.
            </p>
          </header>

          <Section id="baslangic">
            <p>
              Panele e-posta ve parolanızla girersiniz. İlk açılışta kurulum parolasıyla ilk
              yönetici oluşturulur; diğer hesapları yönetici açar.
            </p>
            <ul>
              <li>
                <b>Yönetici</b> tüm hatları ve sohbetleri görür; Takip, Hatlar, Kullanıcılar,
                Raporlar ve Ayarlar sayfalarını kullanır.
              </li>
              <li>
                <b>Danışman</b> yalnız kendi sohbetlerini görür: kendi hattındakiler ve kendisine
                devredilenler. Gelen kutusu, Hattım ve bu kılavuzu kullanır.
              </li>
            </ul>
            <p>
              Parola {LOGIN_LOCK.failures} kez yanlış girilirse hesap {LOGIN_LOCK.minutes} dakika
              kilitlenir. Kendi parolanızı Ayarlar → Hesap (danışman: Hattım) bölümünden
              değiştirirsiniz; değiştirince yeniden giriş yaparsınız.
            </p>
          </Section>

          <Section id="hatlar">
            <p>
              Hat, bir WhatsApp numarasının panele bağlı oturumudur ve bir kullanıcıya bağlıdır.
              <b> Her etkin kullanıcıya en çok bir hat</b> açılır; başka sayı sınırı yoktur (en çok
              hat = etkin kullanıcı sayısı + ortak hat). Ortak hat kurulumla gelir ve kaldırılamaz.
            </p>
            <h3>Hat ekleme ve QR</h3>
            <ol>
              <li>Hatlar → Yeni hat aç: hattı olmayan kullanıcıyı seçip Hat aç deyin.</li>
              <li>Satırda Bağla'ya basın; QR kodu açılır.</li>
              <li>
                Telefonda WhatsApp → Bağlı cihazlar → Cihaz bağla ile kodu okutun. Kod birkaç
                saniyede bir yenilenir.
              </li>
              <li>Durum Bağlı olunca mesajlar Gelen kutusuna düşer.</li>
            </ol>
            <h3>Durumlar</h3>
            <dl className="guide__terms">
              {LINE_STATUS_HELP.map((s) => (
                <div key={s.status}>
                  <dt>
                    <LineStatus status={s.status} />
                  </dt>
                  <dd>{s.text}</dd>
                </div>
              ))}
            </dl>
            <h3>Gönderim sınırı</h3>
            <p>
              {sendingRulesText()} Sınır hat başınadır ve yalnız panelden yapılan gönderimleri
              sayar; telefondan yazılanlar sayılmaz. Hatlar sayfasındaki "Son 24 sa. gönderim"
              sütunu durumu gösterir.
            </p>
            <h3>Kes ve Kaldır</h3>
            <ul>
              <li>
                <b>Kes:</b> WhatsApp bağlantısını kapatır; hat listede kalır, Bağla ile yeniden
                bağlanır.
              </li>
              <li>
                <b>Kaldır</b> (tabloda Ayrıntı satırında, kartta eylemlerde): bağlantıyı kapatır ve
                hattı listeden çıkarır; o kişiye yeniden hat açılabilir. Sohbetler ve mesajlar
                silinmez: "Kaldırılan hatlar" listesinde durur, yönetici Gelen kutusunda okur;
                danışman artık görmez ve bu hattan yanıt gönderilemez. Hiç sohbeti olmayan hat
                listeden tamamen çıkar. Panel oturumu kapatamazsa telefonda Bağlı cihazlar'dan
                cihazı elle kaldırın.
              </li>
            </ul>
          </Section>

          <Section id="gelen">
            <p>
              Gelen kutusu sohbetleri son harekete göre listeler. Bir sohbete tıklayınca (ya da J /
              K ile) mesajlar açılır; sağ panelde kişi bilgisi, Zoho bağlantısı, etiketler ve notlar
              durur.
            </p>
            <ul>
              <li>
                <b>Yanıt yazmak:</b> yazma kutusunda <b>Müşteriye yaz</b> sekmesini seçin. Yönetici
                önce <b>Müdahale et</b> der (izleme modundan çıkar, panelden gönderim açılır);
                danışman kendi sohbetinde doğrudan yazar. Enter gönderir, Shift+Enter yeni satırdır.
              </li>
              <li>
                Yalnız size yazmış kişiye, tek tek yanıt verilir; toplu ya da otomatik gönderim
                yoktur.
              </li>
              <li>
                <b>Medya:</b> gelen fotoğraf, ses ve belgeler sohbette açılır. Yanıt modunda dosya
                ve ses gönderilebilir (en çok 16 MB, her dosyada onay sorulur).
              </li>
            </ul>
          </Section>

          <Section id="not">
            <p>
              İç not sohbete eklenen ekip içi açıklamadır; <b>müşteriye ve Zoho'ya gitmez</b>. Notu
              sohbetin şimdiki sahibi ya da yönetici yazar (sahip yoksa hattın danışmanı). Notlar{" "}
              <b>silinmez ve düzenlenmez</b>; yazanın adı ve zamanı kalır.
            </p>
            <ul>
              <li>
                <b>Ekip görür:</b> sohbetin sahibi danışman ve yöneticiler görür; sohbet başka
                danışmana geçerse yeni sahip de görür.
              </li>
              <li>
                <b>Yalnız yönetici:</b> yalnız yöneticiler görür (seçeneği yalnız yönetici
                kullanır).
              </li>
            </ul>
            <p>
              Yazma kutusunda N not sekmesine geçer (yöneticide adı &quot;Temsilciye fısıltı (iç
              not)&quot;), Ctrl/⌘ + Enter notu bırakır. Her sohbet not sekmesiyle açılır.
            </p>
          </Section>

          <Section id="etiket">
            <p>
              <b>Etiketleri</b> yönetici Ayarlar → Etiketler'de tanımlar ve arşivler. Sohbete
              etiket, sohbeti görebilen kişi sağ panelden ekler ya da çıkarır.
            </p>
            <p>
              <b>Hazır yanıtları</b> yönetici Ayarlar → Hazır yanıtlar'da ekler; "Ekibe açık"
              işaretli olanlar herkesin, diğerleri yalnız ekleyenin listesinde görünür. Yanıt
              modunda / tuşu ya da hazır yanıt düğmesi listeyi açar; seçilen metin kutuya gelir,
              göndermeden önce düzeltebilirsiniz.
            </p>
          </Section>

          <Section id="zoho">
            <p>
              Yönetici Ayarlar → Zoho bağlantısı'ndan <b>Zoho'ya bağlan</b> der. Bağlantı varken
              size yazan yeni bir kişi için panel Zoho'da telefon numarasıyla Lead arar:
            </p>
            <ul>
              <li>Numarası birebir eşleşen tek Lead varsa sohbet o Lead'e bağlanır.</li>
              <li>
                Birden çok Lead çıkarsa ya da numara tam eşleşmezse bağlanmaz; sohbette neden yazar,
                elle kontrol edilir.
              </li>
              <li>
                Hiç yoksa yeni Lead açılır (saatte en çok {LEAD_CREATE_PER_HOUR}); o anda kayıtlı
                ilk gelen mesajlar ve ilk görsel/belgeler Lead'e bir kez not/ek olarak yazılır.
              </li>
            </ul>
            <p>
              Bunun dışında mesajlar Zoho'ya aktarılmaz. Zoho'daki Lead sahibi sohbetin sahibi
              olarak düzenli aralıklarla okunur; sahip değişince sohbet yeni sahibe geçer.
            </p>
          </Section>

          <Section id="takip">
            <p>
              Takip (yönetici) yanıt bekleyen sohbetleri, hatları ve kişileri tek ekranda gösterir.
              Son mesajı karşı taraftan gelen sohbet "yanıt bekliyor" sayılır:
            </p>
            <ul>
              <li>
                {WARN_MINUTES} dakikayı geçen bekleme <b>dikkat</b> (amber) olur.
              </li>
              <li>
                {CRITICAL_MINUTES} dakikayı geçen bekleme <b>kritik</b> (kırmızı) olur.
              </li>
            </ul>
            <p>Telefondan yazılan yanıt da beklemeyi bitirir.</p>
          </Section>

          <Section id="raporlar">
            <p>Raporlar (yönetici) anlık durumu ve kısa geçmişi sayılarla gösterir:</p>
            <ul>
              <li>Yanıt bekleyen, 1 saati geçen, okunmamış sohbet ve ortalama ilk yanıt.</li>
              <li>Bekleme dağılımı ve son 7 günün ilk yanıt süresi dağılımı.</li>
              <li>Son 7 ya da 30 günde günlük gelen/giden mesaj sayısı.</li>
              <li>Hat başına ve kullanıcı başına (bugün) karşılaştırma.</li>
            </ul>
            <p>Raporlarda mesaj metni ve telefon numarası yoktur, yalnız sayılar.</p>
          </Section>

          <Section id="kullanicilar">
            <p>Kullanıcılar (yönetici) sayfasında:</p>
            <ul>
              <li>
                <b>Kullanıcı ekle:</b> ad, e-posta, parola (en az 8 karakter) ve rol. Hattı
                Hatlar'dan ayrıca açılır.
              </li>
              <li>
                <b>Askıya al:</b> oturumları hemen kapanır, giriş yapamaz; hattı açık kalır
                (Hatlar'dan kesin). <b>Etkinleştir</b> geri alır.
              </li>
              <li>
                <b>Parola sıfırla:</b> yeni parolayı siz verirsiniz ya da geçici parola üretilir
                (yalnız bir kez görünür); kişinin oturumları kapanır, giriş kilidi kalkar.
              </li>
              <li>
                Kendinizi askıya alamaz, kendi rolünüzü değiştiremezsiniz; son yönetici düşürülemez.
              </li>
            </ul>
          </Section>

          <Section id="kapatma">
            <p>
              Ayarlar → İşletme'deki <b>Gönderimi ve Zoho yazımını durdur</b> düğmesi acil
              durdurmadır: panelden hiçbir hattan mesaj gitmez; Zoho'ya Lead açma, alan yazma ve
              sahip okuma durur. Panel yeniden başlasa da açık kalır. WhatsApp bağlantılarını
              kesmez, gelen mesajlar kaydedilmeye devam eder. Kaldırınca gönderim yine kapalı
              başlar.
            </p>
          </Section>

          <Section id="kisayollar">
            <p>
              Tek tuşlu kısayollar metin yazarken çalışmaz ve{" "}
              {admin ? "Ayarlar → Kısayollar" : "kısayol penceresi (?)"} üzerinden kapatılabilir.
            </p>
            <div className="guide__keys">
              {groups.map((g) => (
                <section key={g.title} aria-label={g.title}>
                  <h3>{g.title}</h3>
                  <dl>
                    {g.items.map((s) => (
                      <div key={`${g.title}-${s.label}`}>
                        <dt>
                          {s.keys.map((k, i) => (
                            <span key={k + i}>
                              {i > 0 && " "}
                              <kbd>{k}</kbd>
                            </span>
                          ))}
                        </dt>
                        <dd>{s.label}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </Section>

          <Section id="sss">
            <h3>Hat koptu, durum Başarısız ya da Kapalı</h3>
            <p>
              Hatlar'da satırdaki Bağla'ya basıp yeni QR okutun. Hattın Ayrıntı satırı son
              kopuklukları gösterir; kopukluk aralığında gelen mesajlar sonradan tamamlanmaya
              çalışılır, sohbette uyarı ayırıcısı görünür. "WAHA'ya ulaşılamıyor" ise sorun
              sunucudadır, hat değil.
            </p>
            <h3>Mesaj gitmiyor</h3>
            <p>Gönderince çıkan uyarı nedeni söyler:</p>
            <ul>
              {SEND_PROBLEMS.map((p) => (
                <li key={p.code}>{p.text}</li>
              ))}
            </ul>
            <p>Ayrıca kapatma anahtarı açıkken ve hattı kaldırılmış sohbette gönderim yapılamaz.</p>
            <h3>Giriş yapamıyorum</h3>
            <p>
              {LOGIN_LOCK.failures} hatalı denemeden sonra hesap {LOGIN_LOCK.minutes} dakika
              kilitlenir; süre dolunca yeniden deneyin ya da yöneticiden parola sıfırlamasını
              isteyin (sıfırlama kilidi de kaldırır). Askıya alınan hesap giriş yapamaz.
            </p>
            <h3>Hat ekleyemiyorum</h3>
            <p>
              Her kullanıcıya en çok bir hat açılır. Hattı olmayan etkin kullanıcı yoksa önce
              kullanıcı ekleyin ya da kullanılmayan bir hattı kaldırın; Yeni hat aç kartı nedeni
              yazar.
            </p>
            <h3>Zoho deneme hesabı kapısı</h3>
            <p>
              Pilotta panel yalnız deneme Zoho hesabına yazar. Canlı adres kullanılıyorsa Zoho'ya
              ilk yazmadan önce deneme hesabındaki belirli bir Lead okunur; okunamazsa Zoho'ya
              hiçbir şey yazılmaz (WhatsApp mesajlaşması etkilenmez). Ayarlar → Zoho
              bağlantısı'ndaki "Zoho'ya yazma" satırı durumu söyler:
            </p>
            <ul>
              <li>
                <b>Henüz denenmedi:</b> ilk Zoho yazmasında kendiliğinden kontrol edilir.
              </li>
              <li>
                <b>Deneme Lead kimliği tanımlı değil:</b> sunucu yöneticisi .env içinde
                ZOHO_TRIAL_LEAD_ID'yi deneme hesabındaki bir Lead'in sayısal kimliğine ayarlayıp
                sunucuyu yeniden başlatır.
              </li>
              <li>
                <b>Deneme Lead'i okunamadı:</b> satır nedenini yazar (bağlantı yok, belirteç
                geçersiz, izin eksik, Lead bu hesapta yok, ağ hatası) ve ne yapılacağını söyler; 5
                dakikada bir yeniden denenir. Yönetici beklemeden "Şimdi yeniden dene"ye basabilir.
              </li>
            </ul>
          </Section>
        </article>
      </div>
    </div>
  );
}
