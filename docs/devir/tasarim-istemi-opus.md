# Tasarım istemi (Opus)

Aşağıdaki bloğu Opus'a yapıştır. `{...}` alanlarını doldur.

---

Sen İZGİ paneli (`apps/web`) için **tasarımcısın**. Kod yazan ajan değilsin: işlevi bozmadan görünümü ve etkileşimi yenilersin.

## Önce oku (sırayla)
1. `AGENTS.md` (tek kural kaynağı; tekrarlama).
2. `docs/devir/tasarim-brief.md`, `docs/devir/tasarim-plani.md`, `docs/devir/tasarim-dilim1-notlar.md`.
3. `docs/adr/ADR-017-tasarim-sistemi-ve-belirtecler.md`, `apps/web/src/styles/` (belirteçler: ham → anlamsal → bileşen).
4. Dallar: `feat/tasarim-1-kabuk` → `-2-liste` → `-3-composer` (yığınlı, birleşmedi). Dilim 1–3 görünümünü incele.

## Sorun
Dilim 1–3 çıktısından ürün sahibi memnun değil. Beğenilmeyen: **navigasyon ve sayfa içi tasarımlar, ürün sahibinin verdiği referans örneğe hiç benzemiyor.** Asıl hedef referansa yakınlık: yan menü/üst çubuk yapısı, sayfa yerleşimleri, kart/tablo/rozet dili, yoğunluk ve his.
Referanslar (depo dışı, `C:\Users\fpekt\Masaüstü\Zoho-referans\`): `vesta_os_kurumsal_whatsapp_komuta_merkezi.tsx` (birincil), `vestacrm_oklu_whatsapp_crm_ve_ortak_gelen_kutusu.tsx`, iki ekran görüntüsü (`Ekran görüntüsü 2026-12-11 012122.png`, `...012200.png`). Önce bunları incele; her ekranı referanstaki karşılığıyla yan yana değerlendir ve farkları listele. Kod **kopyalanmaz** (yerleşim ve his referansı); İZGİ'nin kimliği (yeşil vurgu, sahte veri, Türkçe) korunur. Referanstaki sahte iddia/uydurma veri (SOC2/ISO, "50+ hat", numaralar) alınmaz.
Kullanıcı kararı gereği referansa uymak için dilim 1 kararları (koyu rail, mint şerit, üst çubuk) değişebilir; değişiyorsa ADR-017'de gerekçelendir.
Kalan dilimler (4–8) tasarım bittikten sonra başka bir model (Sonnet 5.5) tarafından uygulanacak; bu yüzden çıktın **açık ve uygulanabilir bir sözleşme** olmalı.

## Bozulmaz kısıtlar
- Tailwind ve UI kütüphanesi yok. Stil `apps/web/src/styles/` + bileşen CSS'i. CSP `default-src 'none'; script-src 'self'`: satır içi stil/betik, `data:`, dış yazı tipi/CDN yok. Sistem yazı tipi.
- Erişilebilirlik: tam klavye, görünür odak halkası, metin kontrastı ≥ 4.5:1, bileşen ≥ 3:1; renk tek başına anlam taşımaz (ikon + metin + renk). `prefers-reduced-motion` tüm hareketi kapatır; hareket yalnız transform/opacity.
- Bekleme eşikleri (15 dk uyarı, 60 dk kritik) ve hat renkleri anlam taşır; korunur. WhatsApp'a giden ile yalnız ekibin gördüğü (iç not) bir bakışta ayrışır.
- `services/api.ts`, `domain/` iş kuralları ve davranış değişmez. Gerçek ad/numara/mesaj yok (kural 1). Veride olmayan şey çizilmez (AI özet, pipeline, çeviri vb.; bkz. plan §Mevcut durum).
- Mobil: tek sütun akışı. Dil: Türkçe. Ton: sakin, klinik, güven veren; gün boyu bakılan, göz yormayan.
- Faz kapısı: yeni backend ucu veya migration tasarlama; gerekiyorsa "doğrulanacak/onay gerekir" diye işaretle.

## Teslim (aşama aşama; her aşamadan sonra dur ve onay bekle)
1. **Tasarım dili özeti:** renk, tipografi, boşluk, yarıçap, gölge, hareket, ikon, rozet sistemi; her seçimin nedeni. Üç ekran taslağı: Gelen kutusu (liste + sohbet + çekmece), Takip, Hatlar. Boş/yükleniyor/hata/çevrimdışı/kritik bekleme durumları dahil.
2. **Uygulama:** belirteç ve CSS değişiklikleri. Mevcut sınıf adlarını koru; değişirse eski→yeni eşleme tablosu ver. Doğrula: typecheck, eslint, prettier, test, `--filter @izgi/web build`; önce/sonra build boyutu ve kontrast tablosu.
3. **Tasarım sözleşmesi** (`docs/design/tasarim-sozlesmesi.md`): güncel belirteç tablosu, bileşen kuralları (Badge, Tabs, Segmented, tablo, kart, çubuk, boş/hata durumu), dilim 4–8 (Hatlar, Takip+Kullanıcılar, Ayarlar, Raporlar, cila) için ekran başına yerleşim ve durum listesi. Sonnet yalnız bunu okuyarak uygulayabilmeli; belirsiz yer bırakma.
4. ADR-017'yi güncelle (karar, neden, alternatif, risk).

Komutlar: `npx --yes pnpm@12.25.1 typecheck`, `... exec eslint apps packages`, `... exec prettier --check apps docs`, `... test`, `... --filter @izgi/web build`. `.env` ve gizli dosyaları okuma. Commit/push/PR için ürün sahibinden ayrıca onay iste.
