# ADR-015: Sandbox'ta iç not, etiket ve hazır yanıt

Durum: KABUL (ürün sahibi, K38, 2026-12-10). Kapsam: yalnız `apps/sandbox` ve `apps/web`; ürün sahibinin kendi hatları, gerçek hasta verisi yok. Şema: `0006_sandbox_notlar_etiket_zoho.sql` (`chat_notes`, `tags`, `chat_tags`, `canned_replies`).

## Karar
**İç not**
- Not WhatsApp'a ve Zoho'ya hiçbir yoldan gitmez: giden mesaj, Zoho iş kuyruğu ve Zoho not yazma koduna bağlantısı yoktur (entegrasyon testi giden mesaj ve `zoho_sync_jobs` sayısının değişmediğini sınar).
- Metin `crypto.ts` ile AES-256-GCM şifrelenir (`SANDBOX_CONTENT_KEY`, mesajlarla aynı anahtar) ve `body_enc` alanına yazılır. En çok 2000 karakter.
- Görünürlük: `team` (hat sahibi danışman ve yönetici) ve `admin` (yalnız yönetici). Yönetici her sohbette ikisini görür ve yazar. Danışman yalnız kendi hattının sohbetinde `team` notu görür ve yazar; `admin` not yazmaya çalışırsa 403, `admin` notunu silmeye çalışırsa 404 (varlığı sızmaz).
- Başka hattın sohbeti ve notu danışmana 404 döner (A1 kuralı korunur: sahiplik `store.chatLine().userId` ile denetlenir).
- Silme yumuşaktır (`deleted_at`): yazan veya yönetici. Satır silinmez; liste silinmişi göstermez.
- Yazar adı ve zaman her notta gösterilir. Arayüz metni düz metin çizer (React kaçışlar, `dangerouslySetInnerHTML` yok); sunucu CSP `script-src 'self'` kalır.
- Audit (`audit_logs`): `note.create`, `note.delete`, `tag.create`, `tag.archive`, `chat.tag_add`, `chat.tag_remove`, `canned.create`, `canned.archive`. Not veya yanıt metni audit'e yazılmaz.

**Etiket**
- Kuruluş etiketi: ad 1-32, 6 renk (`green, blue, amber, red, violet, gray`), aynı adlı (büyük/küçük harfsiz) etkin etiket tekrarlanmaz (409). Yalnız yönetici oluşturur ve arşivler. Yönetici ve hat sahibi danışman sohbete ekler ve çıkarır. Arşivlenen etiket listelerden ve sohbetlerden düşer; `chat_tags` satırları kalır.
- `GET /api/state` her sohbete `tagIds`, ayrıca `tags` listesini taşır. Arayüzde etikete göre süzme yapılır.

**Hazır yanıt**
- Ortak (`owner_user_id` null; yalnız yönetici oluşturur ve arşivler) ve kişisel (yalnız sahibi görür ve arşivler; yönetici de başkasınınkini görmez). Başlık 1-60, metin 1-1000.
- Arayüz `/` ile açılan seçici veya düğme sunar. Seçim yalnız metni yanıt kutusuna koyar; **otomatik veya toplu gönderim yoktur** (K16). "/" seçicisinde Enter ilk eşleşmeyi kutuya koyar, göndermez.

**Anlık güncelleme:** her yazma `changes.notify()` ile mevcut SSE sinyalini üretir; veri yetki denetimli uçlardan yeniden okunur (sinyalde içerik yok).

**Ek sertleştirme:** Origin denetimi `POST`'tan `PUT/PATCH/DELETE`'e genişletildi (yeni değiştirici uçlar için).

## Neden
3-4 kişilik ekip, sohbet üzerinde iç koordinasyon (not, etiket, hazır yanıt) ister; bunlar hasta mesajı değil, ekibin kendi verisidir ama içerikte hasta bilgisi geçebileceğinden mesajlarla aynı şifreleme ve yetki özeni uygulanır.

## ADR-006 ile fark (bilerek, geçici)
- ADR-006'da yetki `packages/access` erişim servisinden gelir ve izin ∩ kapsam ∩ tenant olarak hesaplanır; burada sandbox'ın iki rolü ve hat sahipliği (`admin`/`agent`, ADR-013) kullanılır, `notes-routes.ts` içinde denetlenir. Sınıflandırılmış izinler (`content.view*`), takım kapsamı ve step-up yoktur.
- `admin` görünürlüğü, ADR-006'daki ayrı izin yerine rol denetimidir. Anahtar tektir (yönetici de çözebilir); anahtar başına/tenant başına şifreleme yoktur.
- Asıl ürüne geçişte notlar erişim servisine (`note.view`, `note.write` gibi izinler) bağlanmalı ve veri yeni anahtar modeline göçürülmelidir.

## Alternatifler
Notu Zoho'ya yazmak (reddedildi: iç not Zoho'ya gitmez, K38); görünürlüğü kullanıcı listesiyle seçmek (3-4 kişi için ağır); notları düz metin saklamak (mesajlarla tutarsız); hazır yanıtı seçince göndermek (K16 ihlali).

## Risk
- Not metni hasta bilgisi içerebilir: yalnız sahte veriyle denenir; anahtar kaybı notları okunmaz kılar (mesajlarla aynı).
- Yönetici anahtarı ve DB erişimi olan herkes `admin` notlarını okuyabilir; `admin` görünürlüğü uygulama katmanı sınırıdır, kriptografik değildir.
- Danışman web ekranı (`MyLine`) bugün not/etiket sunmaz ve danışmanın `/api/state` yanıtı boştur; danışman uçları (A1 uyumlu) hazırdır, ekranı ayrı iş olarak eklenmeli.
- `/api/events` yalnız yöneticiye açıktır; danışman ekranı eklendiğinde SSE kapsamı yeniden değerlendirilmelidir.
- 0006 yetkileri not satırının yalnız `deleted_at` alanını güncellemeye izin verir; metin sonradan değiştirilemez.
