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
| K13 | Ürün kapsamı: sohbet nerede yaşar | VERİLDİ (2026-12-06, ürün sahibi) | Sohbetler Zoho'ya **aktarılmaz**; platform içinde izlenir ve oradan yazılabilir. Her sohbet bir Zoho kayıt ID'sine (Leads/Contacts `record_id`) bağlıdır. Zoho içinde widget ile aynı sohbet izlenir. Zoho'da kayıt owner'ı değişince sohbet owner'ı da (isteğe bağlı, kural/ayara bağlı) değişir; erişim yine platformun erişim servisinden gelir (kural 4). **Etkisi:** K5 ("yalnızca özet alanlar") ve ADR-004 ("mesaj gövdesi saklanmaz") yeniden ele alınmalı (T-16, T-22); mevcut `write_fields` özeti isteğe bağlı kalabilir. **Doğrulanacak:** Zoho owner değişikliğini bildirme yolu (Notification API/webhook/workflow, gecikme, kapsam), widget yetki modeli |
| K14 | QR hattı kapsamı | VERİLDİ (2026-12-06, ürün sahibi beyanı) | Bağlanan hatlar yalnızca şirket hattıdır; kişisel konuşma beklenmez. **KVKK yükümlülükleri yine geçerlidir** (sohbetler hasta/sağlık verisi içerir: aydınlatma, saklama, erişim, silme, yazılı çalışan onayı); hukuk teyidi (K7) bekler. QR'ın rapordaki "yalnızca izleme, platform giden mesaj göndermez" sınırı (§10.2) K13 ile kaldırılıyor; önerilen sıra: önce izleme, sonra kontrollü/düşük hızlı gönderim (ayrı faz kapısı, numara kısıtlama riski T-23'te doğrulanır) |
| K15 | Giden mesaj yetkisi | VERİLDİ (2026-12-06, ürün sahibi) | Giden mesaj (platformdan yazma) **yetkiye bağlıdır**; hesaplar CRM ekibi ve yöneticilerdedir, hiyerarşi vardır. **CEO yetki verme/alma yetkisine sahiptir** ve isterse hiyerarşi dışındaki birine de (ör. bir satıcı) yetki verebilir. İlkeler (tasarım ADR'de netleşir): gönderme yetkisi görme yetkisinden ayrı; kapsamlı (hangi hat/ekip/sohbet) ve isteğe bağlı süreli; her verme/alma audit log'a yazılır (append-only, kural 2); yetki kararı platformun erişim servisinden gelir, Zoho'dan değil (kural 4); mesaj içeriğini görme yetkisi sistem yönetiminden ayrı kalır (rapor §13.2). **Yetki, QR numara kısıtlama riskini azaltmaz:** gönderim hız sınırı ve koruma yetkiden bağımsız uygulanır (T-23). **Netleşenler (2026-12-06, ürün sahibi):** (1) **Hiç kimse yetkiyi devredemez**; yetki verme/alma yalnızca CEO ve Admin'dedir (Zoho CRM gibi profil/rol hiyerarşisi). (2) Admin'in bazı yetkileri CEO tarafından kısıtlanabilir. (3) CEO kendine de yetki verebilir; bu dahil **her adım** değiştirilemez audit log'a yazılır. (4) CEO tüm bağlı hesapları, anlık sohbetleri, sohbet içeriklerini ve owner'ları görür ve yönetir. (5) CRM ekibi geniş yetkilidir: owner atama, mesaj içeriği görme, yanıt verme vb. (6) **MFA zorunlu**. **Not:** (4) rapor §13.2'deki "içerik görme ayrı yetki" ilkesinden farklıdır; CEO için bilinçli istisna, içerik erişimi yine loglanır. Kalan açık: CEO yetkisinin tek kişiye bağlı olması (hesap kaybı/ele geçirme) için kurtarma ve ikinci CEO/break-glass; KVKK açısından geniş içerik erişiminin hukuk teyidi |
| K12 | Ürün yönü: birincil kanal | VERİLDİ (2026-12-06, ürün sahibi) | Hedef, TimelinesAI benzeri çalışmak: şirket numarası WhatsApp "Bağlı cihazlar" ile QR üzerinden bağlanır, sohbetler izlenir ve Zoho'ya aktarılır. Resmî Cloud API ikincil/opsiyonel kanaldır (Meta uygulaması kısıtlı, T-21). **Doğrulanmadı:** bu yolun WhatsApp şartları, numara kısıtlama riski, KVKK/rıza ve teknik kütüphane durumu (T-23). Doğrulama + ADR + hukuk teyidi olmadan QR kodu yazılmaz |

## Faz 0 açık maddeleri
- Başlangıç tarihi (H0): AÇIK
- Build-vs-buy sonucu (Zoho yerleşik, Chatwoot): AÇIK
- Saklama süreleri, geçmiş mesaj göçü, Direkt Cloud API / BSP: AÇIK
