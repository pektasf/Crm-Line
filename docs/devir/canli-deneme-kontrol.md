# Canlı deneme kontrol listesi (Faz A + tam donanım, yerel)

Yalnız deneme WhatsApp hatları ve deneme Zoho hesabı. Gerçek hasta verisi yok.

## Hazırlık
1. `node apps/sandbox/scripts/setup.mjs` (0006 uygulanmış olmalı), sandbox sunucusunu yeniden başlat.
2. Zoho API Console: **Server-based Applications** türünde istemci; Authorized Redirect URI = `http://127.0.0.1:3100/api/zoho/callback`. Yeni Client ID/Secret'ı kendi `.env` dosyana yaz (ajan görmez).
3. `ZOHO_TRIAL_LEAD_ID` deneme hesabındaki bir Lead'e ayarlı.

## Kontroller (işaretle)
- [ ] Yönetici girişi; danışman girişi (danışman yalnız kendi hattını görür).
- [ ] Hatlar: 3 hat aynı anda bağlanır (QR); durumlar doğru.
- [ ] Zoho'ya bağlan → izin → panele dönüş "bağlı"; Bağlantıyı kes → "bağlı değil".
- [ ] Gelen mesaj bir kez görünür; yenilemeden akar; medya açılır.
- [ ] Müdahale et → yanıt gider, teslim durumu ilerler; kapatma anahtarı açıkken gitmez.
- [ ] Yeni numara → Lead açılır/eşlenir; mükerrer Lead oluşmaz.
- [ ] Zoho'da `Gelen`/`Giden` alanı ve son mesaj zamanı doğru yazılır.
- [ ] Zoho'da sahip değiştir → "Şimdi eşitle" ile panelde sahip ve geçmiş güncellenir.
- [ ] İç not: yalnız mevcut sahip ve yönetici yazar; WhatsApp'a ve Zoho'ya gitmez; silinemez; sonraki sahip görür.
- [ ] Etiket ekle/çıkar/süz; hazır yanıt kutuya metin koyar, göndermez.
- [ ] Kullanıcı ekle, askıya al (oturum anında kapanır), parola sıfırla.
- [ ] Takip: 15 dk uyarı, 60 dk kritik; kapalıyken kaçan mesaj tamamlanır, kopukluk ayırıcısı görünür.
- [ ] Yedek: `node apps/sandbox/scripts/yedek.mjs yedekle` ve boş ortamda `geri-yukle`.
