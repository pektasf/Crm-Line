# MVP faz planı: yönetici takibi, İZGİ paneli, Zoho

Durum: **ONAYLANDI** (2026-12-09, ürün sahibi, K37). Kurallar: `AGENTS.md`; kapsam K30–K36, ADR-011, ADR-013.

**Amaç (K35):** yönetici tüm hatları tek panelden izler, kimin geç kaldığını görür; danışman telefonundan yazar.

**Yapıldı:** giriş ve roller, kullanıcı başına hat, mesaj ve medya, elle yanıt, kaçan mesaj tamamlama, Lead eşleme/açma, son mesaj alanı yazma, sohbet sahibi ve geçmişi, anlık güncelleme (PR #36).
**Açık:** Faz A. Faz B'nin takip ekranı (PR #37) A kapanmadan birleştirildi; B'nin kalan işleri A kapanınca başlar (AGENTS.md kural 5).

## Faz 0. Çalışma ağacını toparlama
- `apps/web`, ADR-012 ve `pnpm-lock.yaml` içindeki `apps/web` satırları tek PR olur (opencode commit eder, sonra yalnız inceler, K36).
- `vestacrm_...tsx` yalnız görsel referanstır: depo köküne girmez (lint'i kırar, Tailwind kullanır, numaraları gerçek gibi görünür; kural 1).

Kapanış: `main` temiz, lint ve test yeşil.

## Faz A. Sağlamlık, yetki ve Zoho doğruluğu
Bulgular Codex incelemesinden; kodda doğrulandı. A1–A8 `feat/faz-a-saglamlik` dalında yapıldı (PR #38, inceleme bekliyor).

| # | İş | Yer |
|---|---|---|
| A1 | Danışman yalnız kendi hat durumunu görür: sohbet, mesaj, medya, geçmiş, gönderim uçları kapanır (K36) | `app.ts` |
| A2 | Zoho 5xx/belirsiz yanıtta Lead açma kaydı silinmez (mükerrer riski) | `lead-sync.ts` |
| A3 | Telefon eşleşmesi son 10 hane yerine tam numarayla | `lead-sync.ts` |
| A4 | Sahip eşitlemesi tüm bağlı sohbetleri kapsar (bugün 50) | `store.ts` |
| A5 | Yanlış (canlı) Zoho hesabına yazmaya karşı koruma: `www` adresinde deneme hesabındaki Lead okunmadan yazılmaz (`ZOHO_TRIAL_LEAD_ID`) | `trial-guard.ts` |
| A6 | Hatta ilk mesaj kaçarsa da tamamlama (hat bağlanma zamanı; migration gerekirse insan onayı) | `backfill.ts` |
| A7 | Gönderim sayaçları yeniden başlatmada korunur | `sender.ts` |
| A8 | Medya türü dosya içeriğinden doğrulanır | `media.ts`, `outgoing.ts` |

`Gelen`/`Giden` alan yazımı çalışıyor (ürün sahibi beyanı, 2026-12-09).

Ürün sahibi işi (Zoho deneme hesabı): mükerrer yanıtı, zorunlu alanlar ve Lead açınca tetiklenen otomasyonlar denenir.

Canlı deneme geçti (ürün sahibi beyanı, 2026-12-09): Lead açma ve alan yazımı, medya, sahip değişimi ve geçmişi, danışman ekranı, kaçan mesaj tamamlama, çoklu hat. **Kalan: Codex ve DeepSeek incelemesi.**

Kapanış: iki incelemede BLOCK yok; veritabanı testleri koşmuş; 3 hat aynı anda canlı denenmiş; gelen ve giden mesaj Zoho'da doğru alanlara yazılmış.

## Faz B. Yönetici takibi
- Takip ekranı, bekleme süresi, sıralama (PR #37; 15/60 dk eşikleri onay bekliyor).
- Kopukluk aralığı işareti ("şu aralıkta mesaj alınmamış olabilir").
- Zoho'da sahip değişince kısa gecikmeyle panele ve geçmişe işlenmesi (Zoho bildirim yolu doğrulanacak).
- Takipte ölçü **bekleme süresi**dir: danışman panelde okumadığı için okunmamış sayacı yalnız yanıt verilince sıfırlanır.

Kapanış: kimin geç kaldığı tek ekranda; yeni mesaj yenilemeden görünür; Zoho sahip değişimi geçmişte.

## Faz C. İZGİ paneli (tek arayüz)
Kod tabanı `apps/web` (kendi bileşenleri ve testleri, Tailwind yok). Görsel ve yerleşim referansı VestaCRM dosyası.

| # | Dilim |
|---|---|
| C1 | Görsel dil: sıcak zemin + koyu yeşil (`styles.css` belirteçleri), geniş liste, sağ bilgi çekmecesi |
| C2 | Gerçek veri: giriş/roller, API uyarlayıcı, anlık akış. Arayüz tipleri API ile uyuşmuyor (`domain/types.ts` ↔ `api-types.ts`), yalnız servis değiştirmek yetmez |
| C3 | Gelen kutusu: hat renk şeridi ve etiketi, aranabilir hat seçici, bekleme rozeti; yanıt kutusu kapalı başlar, "Müdahale et" ile açılır |
| C4 | Zoho çekmecesi: Lead adı ve bağlantısı, sahip, sahip geçmişi, eşleme/yazma hatası |
| C5 | Takip, Hatlar (durum tablosu), QR bağlama; eski panel kaldırılır, ADR-012 güncellenir |

Çıkarılacaklar: demo durumu seçici; grup, favori, kapatılan, spam süzgeçleri ve etiketler (arkasında veri yok).

VestaCRM'deki diğer özellikler MVP'de yoktur, aşağıdaki "MVP sonrası" listesindedir. HubSpot ve Cloud API ibareleri alınmaz (CRM Zoho'dur).

Kapanış: A ve B ölçütleri yeni arayüzle geçer; XSS/CSP testleri geçer.

## Faz D. Pilot
Sunucu ve HTTPS, yedek (medya klasörü dahil), kapatma anahtarı, WAHA deposunun şifresiz geçmişi için karar, güvenlik incelemesi, 3–4 kendi hattı, **gerçek hasta yok** (K34). Gerçek veriden önce K1 ve hukuk teyidi şart.

## Zoho bağlantıları (faz özeti)
| Bağlantı | Durum | Faz |
|---|---|---|
| Numarayla Lead eşleme ve açma | Var, A2/A3 açık | A |
| Son mesaj zamanı ve yönü (`Skype_ID`, `Industry`) | Var, çalışıyor | A |
| Lead sahibinden sohbet sahibi ve geçmişi | Var, 50 sınırı ve gecikme açık | A, B |
| Panelde Lead bilgisi ve bağlantısı | Eski panelde var | C |
| Zoho içi danışman widget'ı, `Contacts` | MVP dışı | Sonra |

Mesaj metni Zoho'ya gitmez (K5, K13).

## Her PR için
Kodu Claude yazar; Codex ve opencode/DeepSeek incelemesi PR'a yazılmadan birleştirilmez (K36).

## MVP sonrası (ertelendi, reddedilmedi; K37)
Her biri başlamadan kendi kapsam kararını ister.

| İş | Önce netleşecek |
|---|---|
| Zoho içi danışman widget'ı, `Contacts` | Widget kimlik doğrulaması (K10, K35) |
| Satış hunisi, fırsat tutarı | Zoho'daki hangi alanlardan okunacağı |
| İç not ve etiket, hazır yanıt | Notun kime görüneceği |
| Panelden elle sahip atama | Zoho sahibiyle çakışma kuralı (K20) |
| Otomasyonlar ve gecikme uyarıları | Bildirim kanalı; otomatik mesaj gönderimi ayrı karar |
| Yapay zekâ özeti ve çeviri | Sağlık verisi: hukuk teyidi ve veri işleyen |
| Günlük hacim/kota göstergesi | Neyin sınır sayılacağı |
| Grup, çoklu şirket, davet e-postası | K36, K17 |

Toplu/otomatik gönderim bu listede değildir; K16 sınırı sürer.
