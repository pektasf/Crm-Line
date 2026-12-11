# Hatlar ve Kullanıcılar sayfaları: ayrım kuralı (ürün sahibi notu, 2026-12-11)

Bugün her kullanıcının en çok bir hattı olduğu için iki sayfa aynı satırı gösterme eğilimindedir. **İki ayrı kavram, iki ayrı sayfa:**

| | Hatlar | Kullanıcılar |
|---|---|---|
| Nedir | WhatsApp bağlantısı (cihaz/oturum) | Kişi/hesap (giriş yapan) |
| Soru | "Bağlantı sağlıklı mı, mesaj akıyor mu?" | "Kim, hangi yetkiyle, ne yapıyor?" |
| Öne çıkan | durum (WORKING/QR gerekli/…), QR bağlama/kesme, günlük gönderim çubuğu, kopukluk aralıkları, hat rengi | rol, askı durumu, son giriş/görülme, bekleyen sohbet, ilk yanıt süresi, parola sıfırlama |
| Eylemler | QR bağla, bağlantıyı kes, "sohbetleri aç" | düzenle, askıya al, parola sıfırla |
| Birbirine bağ | satırda "Sahibi: <kullanıcı>" bağlantısı | satırda "Hattı: <hat> (durum rozeti)" bağlantısı |

Kural: aynı sütunu iki sayfada tekrarlama; diğer sayfaya **bağlantı** ver. Hat sağlığı Hatlar'da, kişi performansı Kullanıcılar'da.

## Gelecek: şirket ana hatları (yalnız bilgi, şimdi YAPILMAZ)
Şirkete ait ana hatlar (bir kullanıcıya bağlı olmayan) ileride eklenecek. Pilotta eklenmez ve arayüzde yer tutucu çizilmez. Tasarımı buna kapalı bırakmamak için:
- Veri modeli zaten uygundur: `LineView.userId` null olabilir (sandbox'ın mevcut `default` hattı "ana hat"tır).
- Hatlar sayfası kullanıcısız hattı doğal olarak gösterebilmelidir ("Sahibi: —" ya da "Ortak hat"); liste ve filtre bir kullanıcının varlığını **varsaymaz**.
- Kullanıcı–hat bağı 1:1 varsayımı (kullanıcı başına bir hat) kod ve metinlerde sabitlenmez; "hat sayısı" ayrı bir alan olarak düşünülür.
- Ana hat için yetki kuralı (kim görür/yazar), K36 ve ADR-006 kararı gerektirir: ayrı karar, bu planın dışında.
