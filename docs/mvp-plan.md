# MVP planı: tek kullanıcılı, TimelinesAI benzeri (2026-12-08, ürün sahibi yönü)

Durum: PLAN, Codex analizi ve ürün sahibi onayı bekliyor. Kurallar: `AGENTS.md`; mevcut kapsam K30–K32, ADR-011.

## Kapsam
Tek kullanıcı, kendi deneme WhatsApp ve Zoho hesabı, yerel bilgisayar. Hedef: medya ve ses, mesaj takibi, Zoho'da son mesaj bilgisi, kullanışlı arayüz.
Kapsam dışı (sonraya): kullanıcılar/roller, devir, widget, çok şirket, sunucuya dağıtım, grup, toplu/otomatik gönderim.

## Mevcut durum (`apps/sandbox`, PR #22 ve #23)
QR bağlantısı, birebir metin mesajı alma/gösterme (şifreli), numarayla Lead eşleme/açma, elle yanıt, arama, okunmamış sayacı.

## Paketler (her biri ayrı branch ve PR)
| # | Paket | İçerik | Kabul ölçütü |
|---|---|---|---|
| M1 | Zoho mesaj takibi | Son gelen / son giden tarihi ve son yön Lead'e yazılır (mevcut worker'daki alan eşitleme mantığı örnek alınır); kalıcı iş (yeniden başlatmada kaybolmaz); mesaj metni gitmez | Gelen ve giden mesajdan sonra Zoho'da doğru alanlar güncellenir; tekrar olayda gereksiz yazma yok |
| M2 | Teslim takibi | Gönderildi / iletildi / okundu işaretleri; "yanıt bekliyor" süzgeci | Durum yalnız ileri gider; sırasız olayda bozulmaz |
| M3 | Medya ve sesli mesaj (alma) | Resim, ses, video, belge indirme; şifreli saklama; panelde gösterme/oynatma | İzinli MIME listesi ve boyut sınırı (T-19), `nosniff`, `Content-Disposition`; indirilemeyen medya açıkça görünür |
| M4 | Arayüz (UI/UX) | Üç sütun (liste, sohbet, Lead bilgisi), süzgeçler, anlık güncelleme, mobil uyum | Yazılan metin kaybolmaz; XSS/CSP testleri geçer |
| M5 | Medya gönderme, hızlı yanıtlar, not/etiket | Dosya ve ses gönderme (aynı gönderim kapısı), şablon metinler, sohbet notu | Hız sınırı medya için de geçerli |
| M0 | Sağlamlık (araya serpiştirilir) | Tek komutla açılış, kopma uyarısı ve kopukluk aralığı işareti, `@lid`/`@c.us` bölünmesi | "Kayıp yok" iddiası yalnız ölçülen aralıkta |

## Codex incelemesinden kalanlar (2026-12-08)
- **M0, öncelikli:** panel/DB kapalıyken mesaj kaybı. Açılışta WAHA deposundan eksik aralığı tamamlama (kod yazıldı, canlı doğrulama bekliyor: `chats/all/messages` yanıtı, kimlik biçimi, eski medyanın indirilmesi); aralık işareti henüz yok.
- **M0:** Lead açma sınırı ve mükerrer koruması bellekte → kalıcı hale getirilecek.
- Zoho mükerrer yanıtı ve zorunlu alanlar gerçek hesapta doğrulanacak.

## Karar bekleyenler (öneri)
1. **Arayüz teknolojisi:** Vite + React tek sayfa, aynı Fastify sunucusundan sunulur (ileride Zoho widget'ında kullanılabilir). ADR-001'deki Next.js/NestJS ertelenir. Alternatif: bugünkü sunucu tarafı HTML (hızlı, ama medya ve anlık güncellemede zorlanır).
2. **Zoho alanları:** Lead modülünde üç özel alan: `Son Gelen Mesaj` (tarih-saat), `Son Giden Mesaj` (tarih-saat), `Son Mesaj Yönü` (Gelen/Giden). Faz 1'de yeniden kullanılan `Skype_ID`/`Industry` yerine (T-18; `Gelen` seçeneği o listede eksik). API adları alanlar açıldıktan sonra okunur.
3. **Medya saklama:** yerel diskte AES-256-GCM şifreli dosya (S3/MinIO sonraya), boyut sınırı 25 MB.

## Doğrulanacak (kural 9)
WAHA medya indirme ayarları ve dosya ömrü; `message.ack` olay biçimi; ses gönderme biçimi (dönüştürme gereği); Zoho tarih-saat alan biçimi; CRM kayıt adresi biçimi.

## Bilinen açıklar
WAHA oturumu ve geçmiş deposu diskte şifresiz; gönderim sınırları ve Lead mükerrer hafızası bellekte; audit yok; hukuk teyidi ertelendi (K31).

## Codex görevi (salt inceleme)
```text
pektasf/Crm-Line için bağımsız reviewer'sın. Kod yazma, dosya değiştirme, commit atma, PR birleştirme.
Önce AGENTS.md, docs/karar-kaydi.md (K30–K32), docs/adr/ADR-011, docs/mvp-plan.md oku.
Branch: docs/mvp-plan (PR #22 ve #23'ün üstünde). .env ve .env.local dosyalarını açma; gerçek veri veya mesaj yazma.
1) apps/sandbox kodunu incele: mesaj kaybı/tekrarı, yanlış sohbete gönderim, yanlış Lead bağlama veya mükerrer Lead,
   sır/metin sızıntısı, yeniden başlatmada kaybolan durum.
2) MVP planını eleştir: eksik adım, yanlış sıra, M1/M3 riskleri, bu kod yapısının büyümeye uygunluğu.
Çıktı (Türkçe): ilk satır BLOCK / CHANGES REQUESTED / APPROVE WITH NOTES; her bulgu: önem, dosya:satır, sorun,
etki, en küçük düzeltme. Doğrulayamadığın şeyi açıkça söyle.
```
