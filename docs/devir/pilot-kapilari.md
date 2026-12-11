# Pilot kapıları ve sıralama (2026-12-11)

Kaynak: `docs/yol-haritasi.md`, `docs/takip.md`. Ayrıntı ve güncel durum orada; bu belge özettir, kural kopyalamaz (`AGENTS.md`).

**Pilot kapısı:** ≥%99,5 aktarım, kayıp 0, yetkisiz erişim 0. Faz 2, 3 ve 4 kapıları da geçilmiş olmalı.

| Engel | Durum | Kim kapatır |
|---|---|---|
| K1: migration 0001–0004'ün gerçek/pilot DB'ye uygulanması (yedek, 0002, 0003, worker'ları durdurma, 0004, `izgi_app` rol kaydı) | Ertelendi (K29); canlı DB, gerçek veri ve dağıtımdan önce zorunlu | İnsan (T-05) |
| Migration 0006 / 0007 | 0006 yerel sandbox DB'ye uygulandı; 0007 (notlar silinmez) için ayrıca onay gerekir | Ürün sahibi |
| K3 / T-19: kalan düşük güvenlik maddeleri, production'da statik Zoho token'ın kapatılması | Büyük kısmı kapandı | Ajan + `security` incelemesi |
| T-23: QR kanal doğrulamaları + ADR + hukuk teyidi | QR kodu bunlarsız yazılmaz; `apps/sandbox` yalnız deneme hesaplarıyla istisna (K30) | Ürün sahibi + hukuk |
| T-21: Meta uygulaması `App Restricted` | Gerekçe Meta'dan belirsiz | Ürün sahibi (itiraz) |
| T-22 / T-16: ham webhook payload'ında mesaj metni, saklama süresi | Karar ve ADR açık | Ürün sahibi |
| Faz 4: pentest, yedek testi, KVKK listesi | Başlanmadı | İnsan + `security` |
| Kritik alanlar (yetki, audit, Zoho, WhatsApp, şema) | Birleştirmeden önce insan gözden geçirmesi şart | Ürün sahibi |

## Sıralama (ürün sahibi onayı: 2026-12-11)
1. **Kod, yerel:** Opus tasarımı yapar → Sonnet dilim 4–8'i uygular. Her dilim ayrı PR; Codex + opencode incelemesi PR'a yazılmadan birleşmez (K36).
2. **Paralel kararlar (ürün sahibi):** T-23 hukuk teyidi, T-22/T-16 mesaj saklama kararı, T-21 Meta itirazı.
3. **Sonra:** K1 migration'ları (insan uygular), 0007 onayı, `security` incelemesi, T-19 kalanları.
4. **Son:** pentest, yedek testi, KVKK listesi. Pilot ancak bundan sonra başlar.

Not: `docs/takip.md` aşama tablosu 2026-12-11'de panel koduna göre güncellendi.

## Sonra yapılacaklar (ürün sahibi: 2026-12-11 akşam, "sonra yapalım")
Durum: #66–#73 birleşti; açık PR yok. Kural kaynağı `AGENTS.md`; burada kural tekrarlanmaz.

**Canlı deneme (ürün sahibinin kendi test WhatsApp hesapları, hasta verisi yok; hukuk teyidi askıda):**
- [ ] Zoho ilk aktarım görsel testi: Zoho'da kaydı olmayan yeni numaradan önce görsel, hemen ardından metin; Lead'de Attachments ve Notes kontrol (ADR-018: yalnız Lead açılırken kayıtlı ilk mesajlar/görseller, sonradan gelenler yazılmaz).
- [ ] `docs/devir/canli-deneme-kontrol.md` kalan maddeleri: danışman erişimi, 3 hat, sahip eşitleme, iç not/etiket, kullanıcı askıya alma, takip eşikleri (15/60 dk), yedek/geri yükleme.
- [ ] Hat kaldırma (arşiv, K45): önce önemsiz deneme hattıyla elle dene (DB entegrasyon testi DB'siz atlandı).
- [ ] Karar: Lead açılışını ilk mesajdan sonra kısa süre (örn. 30 sn) geciktirip ilk görsellerin kaçmasını azaltmak.
- [ ] Karar: ürün adı "Vesta OS" olacak mı (#71 yalnız görünümü değiştirdi).

**Belge ve inceleme (küçük PR):**
- [ ] Codex ve opencode istemlerini #69–#73 dahil güncel kapsama al (şu an f840690'a kadar); incelemeyi ürün sahibi yapar.
- [ ] ADR-016…020 durumunu "KABUL" yap (kod birleşti, belge "ÖNERİLDİ").
- [ ] K44 (yönetici içerik erişimi loglanır) ve K45 (hat arşivleme, Zoho kapısı) için ürün sahibi teyidi.
- [ ] `docs/takip.md` #70–#73'ü yansıtsın.

**Gerçek veri ve pilot öncesi (güvenlik incelemesi bulguları):**
- [ ] B1 ham payload saklama süresi/ayıklama, B2 MFA ve parola kurtarma (ADR-006), B3 audit HMAC ve dış çapa (ADR-007), B5 AAD'li şifre biçimi ve anahtar yönetimi, B6 telefon/ad şifreleme kararı, B8 TLS/`Secure` çerez/HSTS, B10 Zoho sahibi eşleşmesinin yetki kaynağı olarak kabulü, B11 not imha politikası, B16 sütun bazlı GRANT, B17 webhook hız sınırı.
- [ ] T-19 kalanı: `oauth_*` bekleme yaşı alarmı/üst sınır, tam PSL listesi, worker MIME allowlist, smoke OAuth hata senaryosu, lease zaman bütçesi.
- [ ] K1 migration'ları pilot DB'ye (insan), Faz 4 pentest, pilot ortamında yedek geri yükleme testi, KVKK listesi.
- [ ] Üretim hattı (`apps/webhook`, `apps/worker`) Faz 2–3 tamamlanması.

**Doğrulanacak:** WAHA çoklu oturum lisansı (Core/Plus), Kaldır onay penceresinin ekran okuyucu denemesi, Zoho kapsam hatasının gerçek hesapta dönen kodu.
