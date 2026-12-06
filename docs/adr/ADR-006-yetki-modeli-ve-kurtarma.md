# ADR-006: Yetki modeli, CEO/Admin yetkilendirmesi ve kurtarma (break-glass)
Durum: Taslak (2026-12-06). **`security` incelemesi ve insan onayı gerekli** (kritik alan). Kod yazılmaz. Kaynak kararlar: `docs/karar-kaydi.md` K2, K13, K15; takip T-26. Rapor v2.1 §13.

## Bağlam
Giden mesaj, içerik görme ve owner atama yetkiye bağlıdır. Hiyerarşi vardır (Zoho CRM profil/rol mantığı gibi). Yetkiyi yalnızca CEO ve Admin verip alır, kimse devredemez. CEO her şeyi görür ve yönetir. Tüm adımlar loglanır, MFA zorunludur. İki açık nokta: CEO hesabının kaybı/ele geçirilmesi ve bu modelin güvenlik incelemesi.

## Karar
1. **Yetki = rol + kapsam + isteğe bağlı bitiş.** Ayrı yetkiler: `chat.view`, `chat.send`, `chat.assign_owner`, `content.view`, `grant.manage`, `system.manage`, `audit.view`. "Gönder" "gör"ü kapsamaz. Kapsam: kurum, birim, ekip, hat (kanal) veya tek sohbet.
2. **Devretme yok.** Yetki sahibi yetkiyi başkasına aktaramaz. Şemada "grant option" (başkasına verme hakkı) alanı olmaz. `grant.manage` yalnızca CEO ve Admin rollerindedir.
3. **CEO/Admin ayrımı.** Admin'in yetki tavanı CEO tarafından daraltılabilir (ör. `content.view` veya `system.manage` kısıtı). Admin kendi tavanını genişletemez; CEO'nun yetkisini değiştiremez.
4. **CEO kendine yetki verebilir**, ama bu bir "kendi kendine verme" olayıdır: audit log'a ayrı olay türüyle yazılır ve **diğer tüm CEO'lara bildirim** gider.
5. **Her adım loglanır** (`audit_logs`, append-only, kural 2): yetki verme/alma/değiştirme, tavan değişikliği, giriş ve MFA olayları, içerik görüntüleme, gönderme, owner değişikliği, kurtarma kullanımı. Kaydın kim/ne/ne zaman/kapsam/gerekçe alanları zorunludur. Hash zincirinin kim tarafından hesaplanacağı hâlâ açık (ADR-002).
6. **Yetki kararı platformda verilir** (`packages/access`), Zoho profilinden değil (kural 4). Zoho yalnızca kullanıcı kimliğini eşler. Her API çağrısında sunucu tarafında hesaplanır; widget beyanına güvenilmez.
7. **MFA zorunlu** (TOTP veya WebAuthn); CEO ve Admin için oturum süresi kısa, yetki değiştiren işlemlerde yeniden doğrulama (step-up) istenir.

## Kurtarma ve ele geçirme (break-glass) — [ÖNERİ, ürün sahibi onayı bekler]
- **En az iki CEO düzeyinde hesap.** Son CEO hesabı silinemez, askıya alınamaz veya rolü düşürülemez; bu kural uygulamada ve veritabanında zorlanır.
- **CEO'nun MFA cihazını kaybetmesi:** başka bir CEO'nun onayı + bekleme süresi (öneri: 24 saat, bu sürede eski cihaz bildirim alır). Onay ve yeniden kayıt loglanır.
- **Hesap ele geçirme şüphesi:** herhangi bir CEO, başka bir CEO'nun oturumlarını anında sonlandırabilir ve hesabı dondurabilir ("freeze"); dondurma kaydı loglanır ve iki CEO'nun onayıyla kaldırılır.
- **Acil durum erişimi (tüm CEO'lar erişilemezse):** çevrimdışı, mühürlü kurtarma kodları, iki farklı kişide (ör. CEO ve hukuk/IT yöneticisi). Kullanım için iki kişi onayı, kısa ömürlü oturum (öneri: en çok 1 saat), anında alarm ve tam audit. Kullanımdan sonra tüm kimlik bilgileri ve MFA yenilenir. Kodlar depoya veya ajanlara verilmez (kural 7, 8).
- **Anormallik alarmı:** kendine yetki verme, toplu yetki verme, normal dışı saatte içerik görüntüleme, kısa sürede çok sohbet açma.

## Neden
- Tek hesaba bağlı sınırsız yetki, ele geçirilirse en yüksek hasarı verir; bu yüzden step-up, bildirim ve iki kişi kuralları var.
- Devretmeyi şemada hiç ifade etmemek, devretme hatasını engellemenin en basit yoludur.
- İçerik erişimi geniş olduğu için (CEO ve CRM ekibi) tek koruma izlenebilirliktir: her görüntüleme loglanır.

## Alternatifler
- İçerik görmeyi sistem yönetiminden ayırmak (rapor §13.2): ürün sahibi CEO için kabul etmedi (K15).
- Tek CEO + yalnızca e-posta ile kurtarma: ele geçirmeye açık, reddedildi.
- Yetkiyi Zoho profilinden türetmek: kural 4'e aykırı.

## Riskler ve açık noktalar
- CEO'nun geniş içerik erişimi KVKK açısından hukuk teyidi ister (K7, K14).
- Break-glass süreleri ve onay sayısı öneridir, onay bekler.
- İç tehdit: yetkili kişi içeriği dışarı çıkarabilir; yalnızca log ve alarm caydırıcıdır. Dışa aktarma kısıtları ayrı değerlendirilmeli.
- Audit log hash zinciri (ADR-002) ve yedek/kurtarma testi (rapor Faz 4).
- `security` incelemesi yapılmadı; yazan ve denetleyen aynı olmaz.
