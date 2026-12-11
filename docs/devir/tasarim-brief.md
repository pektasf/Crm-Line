# Tasarım brief'i: İZGİ paneli (`apps/web`)

> **Güncel kaynak:** onaylı plan `docs/devir/tasarim-plani.md` (K39). Bu belge genel kısıtları tutar; çelişkide plan geçerlidir. Yeni görsel yön: koyu yan menü + açık içerik + yeşil vurgu.

Bu belge, tasarımı yapacak ekip/model içindir. Kodu yazan ajan tasarımı yapmaz; tasarımcı işlevi bozmadan görünümü yeniler. Kural kaynağı `AGENTS.md`; burada tekrarlanmaz.

## Yön
- Referans: VestaCRM düzeni (üç sütun: sol rail, geniş liste, sohbet, sağ bilgi çekmecesi). Dosya depoda değil: `Masaüstü\Zoho-referans\vestacrm_oklu_whatsapp_crm_ve_ortak_gelen_kutusu.tsx`. **Kopyalanmaz**; yalnız yerleşim ve his referansıdır. İZGİ'nin kendi dili olacak (mevcut sıcak zemin + koyu yeşil belirteçleri başlangıç noktasıdır, değiştirilebilir).
- Ton: sakin, klinik, güven veren; yoğun ama okunaklı. Danışmanlar gün boyu bakar: göz yormayan, bekleyen/geciken sohbet bir bakışta seçilir.
- Dil: Türkçe. Hiçbir ekranda gerçek isim, numara veya mesaj yok (kural 1); yalnız sahte veri.

## Kısıtlar (bozulmaz)
- Tailwind ve UI kütüphanesi yok. Stil `apps/web/src/styles/` (giriş: `index.css`) + bileşen CSS'i; belirteçler üç katmanlı CSS değişkenleri (ADR-017).
- CSP `default-src 'none'; script-src 'self'`: satır içi stil/betik, `data:` görsel, dış yazı tipi/CDN yok. Yazı tipleri sistem yazı tipi veya yerel dosya.
- Erişilebilirlik: klavye ile gezilebilir, odak halkası görünür, kontrast AA, renk tek başına anlam taşımaz (bekleme/uyarı için ikon+metin).
- Mobil: danışman telefondan yazar; tek sütun akışı gerekir.
- Bileşen mantığına, `services/api.ts` ve `domain/` iş kurallarına dokunulmaz. Değişiklik JSX yapısı + CSS ile sınırlı; yapı değişirse `domain` testleri ve `typecheck` yeşil kalır.
- Hat başına renk (`--line`, `--line-bg`) ve bekleme eşikleri (15 dk uyarı, 60 dk kritik) anlam taşır; korunur.

## Ekran envanteri
| Ekran | Dosya | Not |
|---|---|---|
| Giriş / ilk kurulum | `components/auth/Login.tsx` | |
| Gelen kutusu: liste | `inbox/ChatList.tsx`, `LinePicker.tsx` | hat, sahip, etiket süzgeçleri; bekleme rozeti |
| Sohbet | `inbox/Conversation.tsx`, `MessageItem.tsx`, `MediaViewer.tsx` | kopukluk ayırıcısı, teslim durumu |
| Yanıt kutusu | `inbox/Composer.tsx`, `CannedPicker.tsx` | kapalı başlar, "Müdahale et" ile açılır; hazır yanıt `/` |
| Sağ çekmece | `inbox/DetailsPanel.tsx`, `NotesSection.tsx`, `TagsSection.tsx` | Zoho Lead, sahip, sahip geçmişi, iç not, etiket |
| Takip | `follow/FollowPage.tsx`, `OpsPanel.tsx` | kim geç kaldı, kapatma anahtarı, sahip eşitleme |
| Hatlar | `lines/LinesPage.tsx`, `zoho/ZohoCard.tsx` | hat durumu, QR bağlama, Zoho'ya bağlan |
| Danışman hattım | `lines/MyLine.tsx` | danışmanın tek ekranı |
| Kullanıcılar | `users/UsersPage.tsx` | ekleme, askıya alma, takip tablosu |
| Kabuk | `shell/Rail.tsx`, `App.tsx` | uyarı bandı |

## Özel durumlar tasarlanmalı
Boş durum, yükleniyor, hata, çevrimdışı, kapatma anahtarı açık bandı, hat kopuk, QR süresi doldu, Zoho bağlı değil, bekleyen/kritik sohbet, uzun isim/metin, çok etiket.

## Teslim
1. Önce tasarım dili özeti (renk, tipografi, boşluk, bileşen kuralları) ve 3 ekran taslağı (gelen kutusu, Takip, Hatlar).
2. Onaydan sonra `styles.css` + JSX uygulaması, tek PR.
3. `pnpm typecheck`, `pnpm lint`, `pnpm test` ve `pnpm --filter @izgi/web build` yeşil; ekran görüntüleri yalnız sahte veriyle.
