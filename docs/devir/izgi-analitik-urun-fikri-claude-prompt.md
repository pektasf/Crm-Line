# Claude prompt: İzgi sohbet ve başvuru analitiği

```text
İzgi için ürün fikrini analiz et ve uygulanabilir, karar vermeye hazır bir ürün önerisine dönüştür. Bu görev analiz ve ürün tanımıdır; kod yazma, dosya değiştirme, migration oluşturma veya kapsamı onaylanmış kabul etme.

## Ürün bağlamı

İzgi, WhatsApp sohbetlerini Zoho CRM’deki Lead kayıtlarıyla ilişkilendiren bir platformdur. Hedef kullanıcılar klinik yöneticileri ve danışmanlardır. Ürün yönü; danışmanların başvurularını takip etmek, yöneticilere ekip görünürlüğü sağlamak ve sohbetlerin Zoho’daki başvuru sonuçlarıyla ilişkisini kurmaktır.

Kullanıcı, ürünün yalnızca WhatsApp gelen kutusu olarak kalmasını istemiyor. Önerilen yeni değer:
- Zoho’da danışmanlara atanmış Lead’leri panelde göstermek.
- Bu Lead’lerin varsa WhatsApp sohbetlerini ilişkilendirmek.
- Danışman performansını ve başvuru sonuçlarını ölçmek.
- Raporlama/istatistik alanında, özellikle başvurunun hangi aşamada ilerlediğini gösteren funnel analitiği sunmak.
- Sohbet bazında ilk mesaj, ilk danışman yanıtı, yanıt süresi ve Lead’in Zoho’daki güncel sonucu gibi bilgileri birlikte göstermek.

## Önce incele

Depodaki `AGENTS.md` dosyasını ve yalnızca bu işe doğrudan bağlı belgeleri oku. Özellikle `docs/mvp-plan.md`, `docs/karar-kaydi.md`, `docs/takip.md`, ilgili ADR’ler ve varsa mevcut rapor/analitik tasarım belgelerini kontrol et.

Onaylı kapsamı, ertelenmiş işleri, açık kararları ve gerçek hasta verisiyle ilgili kısıtları bul. Mevcut özellikleri yeni fikir gibi sunma. Belgeyle doğrulayamadığın bilgileri varsayım olarak belirt.

## Ürün önerisi

Aşağıdaki ürün yapısını değerlendir ve eksik noktaları tamamla:

### 1. Zoho Lead’leri ve WhatsApp sohbetleri

- Danışman panelinde Zoho’da o danışmana atanmış Lead’ler görünmelidir.
- Lead’e bağlı WhatsApp sohbeti varsa sohbet ve Lead aynı görünümde ilişkilendirilmelidir.
- Henüz sohbeti olmayan Lead’i sohbet varmış gibi gösterme. Ayrı bir “sohbet yok / WhatsApp teması görülmedi” durumu olarak sun.
- Sohbeti Zoho Lead’iyle eşleştirmek mümkün değilse yanlış kişiye bağlama; “eşleşmedi” veya “eşleşme gerekli” durumunu açıkça göster.
- Zoho sahipliği değişirse güncel iş yükü, sohbet sahibi ve geçmiş sahiplik arasındaki ilişkiyi tanımla.
- Aynı kişinin birden fazla Lead’i, mükerrer kayıtlar, Lead birleşmeleri ve numara eşleşme sorunları için ürün davranışı öner.
- Zoho verisinin gecikmesi, senkron hatası veya eksik olması halinde kullanıcıya ne gösterileceğini açıkla.

### 2. Analitik sayfası

Raporlama/istatistik için ayrı bir “Analitik” veya “Raporlar” alanı öner. Şunları değerlendir:

- Dönem seçimi.
- Danışman filtresi.
- Zoho Lead kaynağı filtresi; yalnızca kaynak verisi güvenilir ve mevcutsa.
- Zoho Lead aşaması filtresi; yalnızca gerçek alanlar doğrulandıysa.
- Başvuru, sohbet, ilk yanıt, yanıtsızlık ve randevu ölçüleri.
- Grafiklerden ilgili Lead listesine ve yetki varsa sohbet detayına inme.
- Her grafikte dönem, örneklem sayısı, metrik tanımı ve veri eksikliği göstergesi.
- Yetersiz veriyle yanıltıcı karşılaştırma yapılmasını önleme.

Önerilen ekranı ve kullanıcı akışını tarif et. Örneğin özet kartları, funnel chart, ilk yanıt süresi dağılımı, danışman tablosu ve takip edilmesi gereken başvurular listesi. Bu düzeni zorunlu varsayma; daha iyi bir bilgi mimarisi öneriyorsan gerekçelendir.

### 3. Funnel

Başlangıç funnel’ı için şu olası aşamaları değerlendir:

`Zoho’da atanmış Lead → WhatsApp sohbeti var → Danışman yanıt verdi → Zoho’da nitelikli/uygun aşamaya geçti → Randevu oluşturuldu → Randevu gerçekleşti`

- Her aşamanın veri kaynağını belirt.
- Zoho’da karşılığı olmayan bir aşamayı uydurma veya tahmin edilmiş sonucu gerçekmiş gibi gösterme.
- Randevu veya gerçekleşme verisi Zoho’da güvenilir değilse bu aşamayı ilk sürüme dahil etme; eksikliği görünür kıl.
- Her aşama için sayım birimini, dönüşüm paydasını ve hangi kayıtların kapsam dışında kaldığını tanımla.
- Funnel’dan bir sonraki aşamaya geçiş oranını nasıl hesaplayacağını belirt.
- Tekrarlanan başvuruların, zaman aralıklarının ve sahip değişikliklerinin sayımı nasıl etkilediğini açıkla.

### 4. Metrik tanımları

En az aşağıdaki metrikleri tanımla; her biri için formül, veri kaynağı, istisnalar ve olası yanlış yorumları yaz:

- İlk gelen mesaj zamanı.
- İlk danışman yanıt zamanı.
- İlk yanıt süresi.
- Mesai içi aktif yanıt süresi ve gerçek geçen süre.
- Yanıtsız başvuru.
- Belirli süreden uzun bekleyen sohbet.
- Sohbeti olan/olmayan Lead sayısı.
- Zoho’da sonucu eksik Lead oranı.
- Randevuya dönüşüm; yalnızca Zoho’da güvenilir sonuç alanı varsa.
- Danışman başına Lead ve sohbet sayısı.

Ortalama tek başına yanıltıcı olabileceği için medyanı ve süre dağılımını değerlendir. Mesai takvimi tanımlanmamışsa aktif mesai süresi uydurma; gerçek geçen süreyi göster. Telefon uygulamasından gönderilen mesajlar analitik kaynağına dahil olabiliyorsa bunun ölçüme etkisini açıkla; ayrılamıyor veya güvenilir değilse uyarı olarak belirt.

### 5. Danışman performansı ve atıf

Danışmanları tek bir puanla sıralama. Başvuru sayısı, kaynak, çalışma saatleri, Lead aşaması ve örneklem büyüklüğünün karşılaştırmayı nasıl etkilediğini açıkla.

Aşağıdaki atıf kurallarını ayrı ayrı değerlendir:

- Güncel iş yükü: Lead’in mevcut Zoho sahibi.
- İlk yanıt performansı: ilk yanıt anındaki sohbet sahibi.
- Dönüşüm sonucu: hangi danışmana ve hangi döneme yazılacağı.
- Devir halinde eski ve yeni sahip geçmişinin raporlara etkisi.
- Gerekirse “başvuruyu alan” ve “sonuca ulaştıran” danışmanın ayrı ölçülmesi.

Önerilen varsayılan kuralı seç, gerekçelendir ve karar gerektiren noktaları açıkça listele. Geçmiş sahipliği yeni danışmana sessizce yazma.

### 6. Yetki ve görünürlük

Depodaki mevcut erişim modelini esas al. Aşağıdakiler için öneri ver:

- Danışmanın kendi Lead’lerini ve sohbetlerini görmesi.
- Danışmanın kendi performansını görmesi.
- Yöneticinin ekip toplamlarını ve yetkili olduğu detayları görmesi.
- Başka danışmanların kişi bazlı sonuçlarının kimlere açık olduğu.
- Zoho’dan atanmış fakat sohbeti olmayan Lead’lerin görünürlüğü.
- Sohbet detayına tıklama, telefon/mesaj içeriği gösterimi ve audit gereksinimi.

Mevcut erişim kararlarıyla bu öneri çelişiyorsa çelişkiyi belirt; erişim sınırını sessizce genişletme.

### 7. Yapay zekâ

İlk sürümde temel zaman, sayım ve dönüşüm metriklerini deterministik kurallarla hesapla; AI’ı zorunlu bağımlılık yapma.

AI’ı ancak sonradan eklenebilecek ayrı bir aşama olarak değerlendir:
- Raporu sade dille özetleme.
- Dönemler arası farkları veriye dayanarak açıklama.
- Klinikçe tanımlanmış başvuru kategorilerini sınıflandırma.

AI’a randevu sonucu uydurtma, klinik tavsiye verdirtme veya otomatik hasta mesajı göndertme. Mesaj içeriğinin harici modele gitmesi veya sağlık verisinin AI tarafından işlenmesi için gizlilik, hukuk ve veri işleyen koşullarının ayrıca çözülmesi gerektiğini açıkça yaz.

### 8. Gizlilik, güvenlik ve veri kalitesi

Proje kurallarına göre gerçek hasta verisi, hukuk ve güvenlik kapıları kapanmadan kullanılamaz. Bu sınırı koru.

En az şunları değerlendir:
- Sağlık verisi ve sohbet içeriğinin raporlara etkisi.
- Toplulaştırılmış ölçüler ile kişi/sohbet detaylarının ayrımı.
- Yetkisiz veri dışa aktarımı ve audit.
- Zoho’nun veri kaynağı olması; platformda hangi alanların saklanacağı.
- Saklama süresi ve silme/imha kararlarının analitiğe etkisi.
- Sohbet senkron kopukluğu, geç gelen mesajlar, yanlış eşleşme ve eksik Zoho sonuçları.
- Analitik sonuçların “eksik veri” veya “ölçüm güvenilir değil” durumlarını dürüstçe göstermesi.

Hukuki uygunluk garantisi verme. Hukuk uzmanı veya ürün sahibinin kararı gereken konuları ayır.

### 9. Aşamalandırma ve başarı ölçümü

Öneriyi şu aşamalara böl:
1. Zoho’ya atanmış Lead’leri gösterme ve sohbeti olmayanları ayırma.
2. Sohbet zaman çizelgesi ve ilk yanıt/bekleme analitiği.
3. Zoho aşamaları doğrulanınca funnel ve randevu dönüşümü.
4. Yeterli veri ve izin koşulları oluşursa dönem özeti veya AI destekli açıklama.

Her aşama için bağımlılıkları, kabul ölçütlerini, riskleri ve neden bu sırada önerildiğini yaz. Ürünün başarısını ölçmek için kullanım ölçütleriyle iş sonucu ölçütlerini birbirinden ayır. Örnek: yanıtsız başvuru oranı, ilk yanıt süresi, sonuç bilgisi eksik Lead oranı, analitik kullanım oranı ve güvenilir Zoho sonuçları içindeki randevu dönüşümü.

## Kesin sınırlar

- Kod yazma veya dosya değiştirme.
- Yeni kapsamı onaylanmış gibi sunma.
- Mevcut MVP kararlarını geçersiz sayma.
- Gerçek hasta verisiyle kullanım veya canlıya çıkış önermeden önce proje kapılarını belirt.
- Zoho alan adlarını, rapor uçlarını veya mevcut veri kabiliyetlerini doğrulamadan gerçekmiş gibi yazma.
- AI’ı temel metriklerin hesaplanması için şart koşma.
- Belirsiz noktaları varsayım diye etiketle; gerektiğinde ürün sahibine karar sorusu olarak sun.
- Fikri genel “AI ile analiz” seviyesinde bırakma. Kullanıcı akışı, ölçüm tanımları, funnel, atıf ve kapsam sınırları somut olsun.

## İstenen çıktı

Türkçe ve karar vermeye elverişli bir ürün önerisi hazırla. Şu başlıkları kullan:

1. Ürün tezi ve rakiplerden ayrışma
2. Hedef kullanıcı ve çözülen sorun
3. Kullanıcı rolleri ve ana akışlar
4. Analitik sayfasının bilgi mimarisi
5. Metrik sözlüğü ve formüller
6. Funnel aşamaları, veri kaynakları ve eksikler
7. Danışman performansı ve atıf kuralları
8. Yetki, gizlilik, güvenlik ve veri kalitesi
9. Aşamalar, bağımlılıklar ve kabul ölçütleri
10. Başarı ölçümleri
11. Açık kararlar ve varsayımlar
12. Hazır / hazır değil değerlendirmesi

Önemli her güvenlik, gizlilik veya operasyon riski için önem seviyesini, sorumluyu ve gerekli kanıtı belirt. Depo dosyası ve satır referansı mümkün olan yerlerde ekle. Bulguları gözlem, öneri ve varsayım olarak ayır. Nihai öneride bu analitik katmanın mevcut onaylı kapsamı değiştirdiğini açıkça belirt ve ürün sahibinin hangi kararları vermesi gerektiğini listele.
```
