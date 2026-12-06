# Karar kaydı (rapor v2.1, Bölüm 6 ve 20.1)

Durumlar: VERİLDİ / VARSAYIM (onay bekler) / AÇIK (karar gerekli)

| # | Konu | Durum | Karar / not |
|---|---|---|---|
| K1 | Bir numara, birden fazla hasta | VERİLDİ | Desteklenir; mesaj bazında patient_id |
| K2 | Eski owner erişimi | VARSAYIM | Anında kapanır; süreli handover grant |
| K3 | Yeni cloud sohbeti | VARSAYIM | Ekip kuyruğunda başlar |
| K4 | Zoho hasta modülü | VERİLDİ | Değişken: `Leads` veya `Contacts` desteklenir (`zoho_module` esnek). **2026-12-05 (ürün sahibi): deneme Zoho sürümünde önce yalnızca Leads ile ilerlenir, Contacts sonra** (takip T-12/T-18) |
| K5 | Mesajın Zoho karşılığı | VERİLDİ | Yalnızca özet alanlar (`write_fields`: son iletişim/yön/tarih); Notlar sekmesi kirletilmez |
| K6 | Çok kiracılık | VARSAYIM | Şirket içi araç; organization_id şemada |
| K7 | Silinemez kayıt ve KVKK imha | VERİLDİ | Denetimli imha/anonimleştirme; hukuk teyidi |
| K8 | QR kullanımı | VERİLDİ | Şirket hattı/telefonu; tam denetim (izleme), allowlist opsiyonel (varsayılan tüm trafik) |
| K9 | Hosting / Zoho veri merkezi | VERİLDİ | Türkiye (KVKK için yerel sunucu) + Zoho EU/TR uyumu |
| K10 | Widget kimlik doğrulama | VERİLDİ | Sunucu tarafı doğrulama |
| K11 | Ekip | VARSAYIM | Yalın çekirdek + kademeli |
| K12 | Ürün yönü: birincil kanal | VERİLDİ (2026-12-06, ürün sahibi) | Hedef, TimelinesAI benzeri çalışmak: şirket numarası WhatsApp "Bağlı cihazlar" ile QR üzerinden bağlanır, sohbetler izlenir ve Zoho'ya aktarılır. Resmî Cloud API ikincil/opsiyonel kanaldır (Meta uygulaması kısıtlı, T-21). **Doğrulanmadı:** bu yolun WhatsApp şartları, numara kısıtlama riski, KVKK/rıza ve teknik kütüphane durumu (T-23). Doğrulama + ADR + hukuk teyidi olmadan QR kodu yazılmaz |

## Faz 0 açık maddeleri
- Başlangıç tarihi (H0): AÇIK
- Build-vs-buy sonucu (Zoho yerleşik, Chatwoot): AÇIK
- Saklama süreleri, geçmiş mesaj göçü, Direkt Cloud API / BSP: AÇIK
