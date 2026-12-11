# ADR-018: Yeni Lead alanları ve ilk mesajların Zoho'ya bir kez aktarımı (sandbox)

Durum: ÖNERİLDİ (2026-12-11). Dayanak: K40 (ürün sahibi, 2026-12-10, aynı gün daraltıldı), K5, K13, K19, K31, K34, K38; ADR-011, ADR-014, ADR-016. Kapsam: yalnız `apps/sandbox`, deneme Zoho hesabı, yerel. **Yeni migration yok.**

## Karar
1. **Genel kural değişmez (K5/K13):** mesajlar Zoho'ya aktarılmaz. Sürekli Not eşitlemesi **yoktur** (kodda da yoktur; açmak yeni ürün sahibi kararı ister). Mevcut `write_fields` (son iletişim zamanı/yönü) aynen sürer.
2. **İstisna — ilk aktarım:** yalnız sandbox'ın **kendisinin açtığı** Lead için (Zoho aramasında yoktu ve `createLead` `DUPLICATE_DATA` dönmedi), Lead kimliği alındığı anda sohbet "ilk aktarım" kuyruğuna girer (`lead-sync.ts` → `onCreated`, Lead bağlanmadan önce). Kapsam, **Lead açılış anına kadar kaydedilmiş** (`messages.created_at <= açılış`) GELEN mesajlardır:
   - ilk `ZOHO_FIRST_MESSAGES` (varsayılan 10, en çok 50) metinli mesaj → her biri bir Not;
   - ilk `ZOHO_FIRST_MEDIA` (varsayılan 5, en çok 20) görsel/belge → her biri bir ek dosya. Ses ve video aktarılmaz.
   - Sıra eski → yeni (`sent_at, created_at, id`). Giden mesaj, sonradan gelen mesaj ve var olan Lead'e hiçbir şey yazılmaz.
3. **Not biçimi:** başlık `WhatsApp - <WhatsApp profil adı>` (ad yoksa `WhatsApp`, 120 karakter); içerik `[gg.aa.yyyy ss:dd] <metin>` (Europe/Istanbul). İçerik kod noktası sınırında **2000 karaktere** kırpılır (`… [kırpıldı]`). Zoho `Note_Content` üst sınırı belgede bulunamadı (**doğrulanacak**); 32000 varsayılmadı, küçük güvenli sınır seçildi.
4. **Medya:** sandbox diskindeki AES-256-GCM şifreli dosya `media.ts` ile çözülür, imza (ilk baytlar) beyan edilen MIME ile yeniden doğrulanır, `ZOHO_ATTACHMENT_MAX_MB` (varsayılan 10, en çok 20) sınırı uygulanır. Çözülemeyen, sınırı aşan veya imzası uymayan medya yüklenmez; yerine `[gg.aa.yyyy ss:dd] [medya yüklenemedi]` Notu yazılır. Dosya adı: görselde `whatsapp-gorsel.<uzantı>`, belgede `downloadName` (kontrol karakteri ve uzantı hilesi temizlenmiş).
5. **Yeni Lead alanları (yalnız oluştururken; mevcut Lead'e yazılmaz):** `Last_Name` = profil adı, `Phone` = `+<numara>`, `Company` = `ZOHO_LEAD_COMPANY` (varsayılan "Fatih Clinic"; Zoho'da zorunlu olabilir), `Lead_Status` = `ZOHO_LEAD_STATUS_NEW` ("Yeni Başvuru"), `Lead_Source` = `ZOHO_LEAD_SOURCE` ("Whatsapp"), dil alanı `ZOHO_FIELD_LANGUAGE` ("Languages"), tedavi alanı `ZOHO_FIELD_TREATMENT` (**varsayılan boş = yazılmaz**; Make'teki ad `lgilenilen_Tedavi` bozuk görünüyor, gerçek ad doğrulanacak). Boş env değeri o alanı kapatır.
6. **Dil ve tedavi ayıklama yerel, ağsız, kural tabanlıdır** (`lead-profile.ts`, bağımlılık yok). Girdi: hastanın ilk 3 gelen mesajı.
   - Dil: yazı sistemi (Arapça, Yunanca; Kiril'de Rusça/Ukraynaca ayrımı `ыэъё` / `іїєґ` harfleri ve sık sözcüklerle), Latin dillerde ayırt edici sık sözcük + harf ipucu puanı. En yüksek puan ≥ 2 ve ikinciden ≥ 1 fazla değilse **boş** (ör. "Hello", "ok", Danca/Norveççe ortak sözcükler).
   - Tedavi: çok dilli anahtar sözcükler (TR, EN, DE, AR, RU, UK ve FR/ES/IT/PT'den birkaçı); sözcük başı eşleşme (Arapça alt dize). **Tek** kategori eşleşirse yazılır; hiç ya da birden çok → **boş**. "Other" hiçbir zaman yazılmaz.
7. **Geçersiz alan/seçenek Lead açmayı engellemez:** `createLead` `INVALID_DATA`/`MANDATORY_NOT_FOUND` (kesin red, 4xx) dönerse, Zoho alanı adlandırdıysa (`details.api_name`, **doğrulanacak**) yalnız o, yoksa atlanabilen tüm alanlar (Status, Source, dil, tedavi) çıkarılıp yeniden denenir. Atlanan alan `zoho_alan_atlandi <alan> <kod>` olarak loglanır ve yönetici bandında "Zoho alanı atlandı: …" görünür. Not: Zoho belgesine göre seçim listesine olmayan değer **yeni seçenek olarak eklenebilir**; yani yanlış değer her zaman hata vermeyebilir → `zoho-alanlar.mjs` ile önceden doğrulanmalı.
8. **İdempotans ve kalıcılık:** `data/first-transfer.json` (`json-file.ts` deseni; sohbet kimliği, Lead kimliği, mesaj kimliği + öğe türü; numara ve metin YOK). Her istekten önce öğe "uçuşta" yazılır; yeniden başlatmada uçuşta kalan öğe **tekrarlanmaz**, `belirsiz` olarak vazgeçilir (çift Not yerine eksik Not tercih edildi). Kuyruğa ikinci kez alma etkisizdir. Bayrak (`finished`) yalnız tüm öğeler yazılınca veya vazgeçilince kapanır.
9. **Hata ve hız:** 429, 5xx, ağ hatası/zaman aşımı geçicidir: sohbet `60 sn × 2^deneme` (en çok 1 saat) sonra yeniden denenir; 5 denemede vazgeçilir. Diğer 4xx kalıcıdır: öğe atlanır, kodu yazılır, sıradakine geçilir (tur kilitlenmez). `kill_switch`, `not_connected`, `oauth_*`: tur durur, deneme hakkı tüketilmez. **Risk:** 5xx'te Not Zoho'da oluşmuş olabilir; yeniden deneme çift Not üretebilir (kabul edildi, ürün isteği "tekrar dene").
10. **Koruma:** ilk aktarım Zoho turunda, Lead eşlemeden sonra çalışır; bağlantı yoksa, kapatma anahtarı açıksa veya deneme hesabı doğrulanmadıysa (A5) tur hiç başlamaz. Ayrıca **öğe başına** `!kill.active() && trialGuard.allowed()` sorulur ve Zoho istemcisi `killableZoho` ile sarılıdır (O2): anahtar tur ortasında açılırsa kalan öğeler gitmez.
11. **Panel:** `StateView.firstTransfer` (salt okunur, yalnız yönetici; danışmanda `null`): `pending` (bitmemiş sohbet), `failed` (vazgeçilen öğe), `skippedFields`. Bantta "İlk aktarım: x bekliyor, y hatalı" yalnız iş varken görünür. Web tarafında tek satır + `domain/zoho.ts` biçimleyici.
12. **Loglar:** yalnız güvenli kod (`ilk_aktarim INVALID_DATA` vb.); mesaj metni, numara, ad, dosya adı yazılmaz.

## Zoho API (v8) — doğrulama durumu (kaynak: zoho.com/crm/developer/docs/api/v8/, okundu 2026-12-11)
| Konu | Durum |
|---|---|
| Not ekleme `POST /crm/v8/{module}/{record_id}/Notes`, gövde `{data:[{Note_Content, Parent_Id:{module:{api_name}, id}}]}`, yanıt `data[0].code = SUCCESS`, `details.id` | Belgede (create-notes.html) |
| Kapsam: `ZohoCRM.modules.ALL` veya modül kapsamı **ve** `ZohoCRM.modules.notes.{ALL,WRITE,CREATE}` | Belgede |
| `Note_Title` anahtarı | **Doğrulanacak** (yalnız Deluge örneğinde geçiyor; anahtar listesinde yok) |
| `Note_Content` / `Note_Title` üst sınırı | **Doğrulanacak** (belgede yok) |
| Ek yükleme `POST /crm/v8/{module}/{record_id}/Attachments`, multipart `file`, çağrı başına tek dosya, yanıt `details.id` | Belgede (upload-attachment.html) |
| Ek kapsamı: modül kapsamı **ve** `ZohoCRM.modules.attachments.{op}` | Belgede; işlem adı (CREATE/ALL) **doğrulanacak** |
| Ek dosya boyut sınırı ve izinli türler | **Doğrulanacak** (belgede yok; 10 MB varsayılan) |
| Alan meta verisi `GET /crm/v8/settings/fields?module=Leads` (`api_name`, `data_type`, `system_mandatory`, `pick_list_values`) | Belgede; seçenek anahtarları (`actual_value`/`display_value`) ve düzene özgü zorunluluk **doğrulanacak** |
| `INVALID_DATA` hatasında `details.api_name` | **Doğrulanacak** (örnek gövde yok; yoksa tüm atlanabilir alanlar çıkarılır) |
| Hız sınırı: eşzamanlılık tabanlı, `TOO_MANY_REQUESTS`; HTTP 429 | Kod belgede; HTTP durumu **doğrulanacak** (ikisi de geçici sayılır) |

Panelden bağlanma kapsamı `ZohoCRM.modules.ALL` Notes ve Attachments'ı kapsamalı (**doğrulanacak**); `.env` Self Client yolunda kapsama `ZohoCRM.modules.notes.CREATE` ve `ZohoCRM.modules.attachments.CREATE` eklenmelidir.

## Neden
Yeni başvuran hastanın ilk talebi (ne istediği, gönderdiği görsel/rapor) Zoho'da Lead açıldığında satış ekibinin göreceği yerde olmalı; Make.com akışı bunu LLM ile yapıyordu. Sürekli eşitleme K5/K13 ile çelişir ve Notlar sekmesini kirletir; ürün sahibi kapsamı "yeni Lead'in ilk mesajları, bir kez" olarak daralttı. Var olan Lead'e yazmamak, mevcut müşteri kaydının elle yönetilen durumunu ve dilini korur.

## Alternatifler
- **Make.com + LLM (Groq) ile dil/tedavi ayıklama: reddedildi.** Sağlık verisi (hastanın mesajı, görseli) dış LLM sağlayıcısına gider; KVKK açısından ayrı veri işleyen, yurt dışı aktarım ve sözleşme gerektirir, denetlenemez. Kural tabanlı yerel ayıklama daha az isabetlidir ama belirsizde boş bırakır; yanlış değer yerine boş alan tercih edildi.
- Hazır dil tanıma paketi (franc-min vb.): gerekmedi; 20 dilli sabit liste ve kısa mesajlar için kural yeterli, bağımlılık eklenmedi.
- Sürekli Not eşitlemesi (her gelen mesaj): K40 daraltmasıyla reddedildi; kodda yok.
- Notları tek istekte toplu (100'e kadar) göndermek: öğe başına idempotans ve hata ayrımı için tek tek gönderim seçildi (ilk aktarım en çok 10+5 istek).
- Kalıcılık için yeni tablo: migration gerektirir; `json-file.ts` deseni yeterli (yedeğe `data/` ile girer).
- 5xx'te yeniden denememe (yalnız "belirsiz"): çift Not riskini sıfırlar ama geçici Zoho kesintisinde mesaj kaybolur; ürün isteği tekrar denemeydi.

## Riskler
- **Hasta verisi Zoho'da:** ilk mesajlar ve görseller Zoho'ya kopyalanır; Zoho'daki saklama, erişim ve silme izgi'nin denetiminde değildir (silme talebinde Zoho'dan ayrıca silinmeli). **KVKK/hukuk teyidi (sağlık verisi, yurt dışı aktarım, Zoho veri merkezi K9) alınmadan gerçek hasta verisiyle kullanılmaz;** K1 ve K34 sürer.
- Yanlış dil/tedavi: kural tabanlı ayıklama yanılabilir (özellikle kısa veya karışık dilli mesajlar). Eşik yüksek tutuldu; yanlış değer satış ekibince elle düzeltilir.
- Seçim listesinde olmayan değer Zoho'da yeni seçenek oluşturabilir: `zoho-alanlar.mjs` ile önceden doğrulanmalı.
- `Company` varsayılanı ("Fatih Clinic") deneme hesabı içindir; başka kuruluşta env ile değiştirilmelidir.
- Saat kayması: açılış anı Node saatinden, `created_at` DB saatinden gelir (aynı bilgisayar; saniye altı fark ihmal edildi).
- Ledger dosyası silinirse aynı sohbet yeniden kuyruğa alınmaz (kuyruk yalnız Lead açılışında dolar); yani çift aktarım yerine aktarım kaybı olur.
