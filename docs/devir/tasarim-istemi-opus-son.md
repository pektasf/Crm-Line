# Son tasarım denetimi (Opus): dilim 4–8 sonrası

Ne zaman: dilim 4, 5, 6, 7 ve 8 PR'ları açıldıktan sonra, Codex ve opencode incelemesinden **önce**. Amaç: Sonnet'in uyguladığı ekranları tasarım sözleşmesine ve referansa göre denetlemek, tasarım borcunu kapatmak. Sonnet tasarım kararı vermez; çıkan her tasarım sorusu bu aşamaya gelir.

## Girdi

- `docs/design/tasarim-sozlesmesi.md` (tek kaynak), ADR-017, `docs/devir/tasarim-dilim{4,5,6,7,8}-notlar.md`.
- Referanslar: `C:\Users\fpekt\Masaüstü\Zoho-referans\` (kod kopyalanmaz; yerleşim ve his).
- Açık tasarım soruları (Sonnet raporlarından): her dilim PR gövdesindeki "açık nokta" listesi.
- Dal sırası: `feat/tasarim-sozlesme` (#52) → 4a → 4 Hatlar (#57); 5 Takip+Kullanıcılar (#53); 6 Ayarlar (#54); 7a (#56) → 7 Raporlar; 8 cila.

## Ürün sahibi geri bildirimi (2026-12-11, öncelikli)

Menü, ikonlar ve animasyonlar referansa göre **çok sert** bulundu. Denetimin ilk maddesi bu olsun:

1. **Yan menü (rail):** ikon çizgi kalınlığı, boyut, aralık, köşe yarıçapı, etkin/üzerine gelme durumu; referanstaki yumuşak his (daha ince çizgi, yuvarlak köşe, hafif dolgu geçişi). Dar ve geniş menü, tooltip, rozet.
2. **İkon seti:** `components/ui/Icon.tsx` ikonlarının çizgi ağırlığı ve köşe dili referansla aynı aileden mi; sert/köşeli olanları yumuşat (yeni ikon gerekiyorsa ürün sahibine sor; dişli dilim 6'da eklendi, işaret mevcut haliyle kalır).
3. **Animasyonlar:** süre, eğri (ease-out, yumuşak), sayfa geçişi, menü açılma/daralma, düğme/satır üzerine gelme, çekmece, komut paleti, iskelet nabzı. Ani/keskin geçişleri yumuşat; yalnız transform/opacity, `prefers-reduced-motion` tümünü kapatır.
4. Referansla yan yana karşılaştır (`Zoho-referans`); kod kopyalanmaz. Değişiklikler belirteçlerde (süre/eğri/yarıçap/gölge) toplansın, ekran başına dağılmasın.

## Görevler

1. **Denetim:** her ekranı (Gelen kutusu, Takip, Hatlar, Kullanıcılar, Ayarlar, Raporlar, Hattım/MyLine, danışman rail'i) tarayıcıda 1440 / 1024 / 760 / 390 px'te, yönetici ve danışman rolüyle, tüm durumlarıyla (boş, yükleniyor, hata, çevrimdışı, kritik bekleme) gez. Sözleşmeden sapmaları ve referanstan uzak kalan yerleri listele (ekran görüntüsü + madde).
2. **Tutarlılık:** belirteç, boşluk, rozet tonu, ikon, başlık dili ekranlar arasında aynı mı? Dilimler arası çatışan sınıf/CSS varsa tek kurala indir.
3. **Erişilebilirlik ve kontrast:** klavye yolu, odak halkası, ≥4.5:1 metin / ≥3:1 bileşen, renk tek başına anlam taşımaz, `prefers-reduced-motion`. Ölçüm tablosu.
4. **Sözleşme güncellemesi:** Sonnet'in tahmin ettiği veya §9'da açık kalan her maddeyi karara bağla; sözleşme ve ADR-017'yi güncelle (karar, neden, alternatif, risk).
5. **Düzeltme listesi:** her bulgu için dosya, sınıf ve beklenen görünüm. Küçük düzeltmeleri kendin uygula; mantık/uç gerektireni "onay gerekir" diye işaretle. Yeni backend ucu, migration, `domain/` iş kuralı değişikliği yok.
6. **Danışman görünümü (ADR-021):** rail, Hattım özeti, yanıt alanı, devir sonrası durumlar; yönetici-yalnız eylemlerin danışmanda çizilmediğini doğrula.

## Bozulmaz kısıtlar

`docs/devir/tasarim-istemi-opus.md` "Bozulmaz kısıtlar" bölümü aynen geçerlidir (CSP, Tailwind yok, a11y, bekleme eşikleri, sahte veri, Türkçe). `.env` ve gizli dosyaları okuma.

## Teslim

- `docs/devir/tasarim-denetim-son.md`: bulgular, ölçümler, kararlar.
- Düzeltmeler ayrı PR (`feat/tasarim-9-denetim`), ilgili dalların birleşmiş hâli üstünde. Commit/PR önceden onaylı; birleştirme Codex + opencode incelemesinden sonra, ürün sahibi onayıyla.
- Aşama sonunda ürün sahibine kısa özet ve karar bekleyen sorular.

## Başlatma

Bu belge yürütme planıdır; Opus, Codex ve opencode incelemesi PR #60'a yazıldıktan sonra başlatılır (ürün sahibi sırası: önce inceleme, sonra Opus) (Agent, `model: opus`, bu dosyayı yol olarak ver).
