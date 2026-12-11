# Tasarım aşama 1: tasarım dili ve üç ekran taslağı

Durum: **ONAY BEKLİYOR** (2026-12-11). Hazırlayan: tasarımcı (Opus). Kod/CSS yok; aşama 2'ye
ürün sahibi onayı gelmeden geçilmez.

Kaynaklar: `docs/devir/tasarim-istemi-opus.md` (ana dizinde; bu dalda yok), `tasarim-brief.md`,
`tasarim-plani.md`, `tasarim-dilim1/2/3-notlar.md`, ADR-017, `apps/web/src/styles/`, dilim 1–3
bileşenleri (dal `feat/tasarim-4-referans`, `9308a3b`). Referans (depo dışı):
`vesta_os_kurumsal_whatsapp_komuta_merkezi.tsx` (birincil), `vestacrm_…tsx`, iki ekran görüntüsü.
Referanstan kod alınmadı; yalnız yerleşim, ölçü ve his. Bu belgedeki bütün adlar, sayılar ve
metinler uydurmadır (kural 1).

Okuma kılavuzu: §1 fark listesi, §2 dilim 1 kararları, §3 tasarım dili (belirteçler), §4 kabuk,
§5–7 üç ekran, §8 duyarlılık, §9 kontrast, §10 onay/doğrulama listesi, §11 ADR-017 önerisi.

---

## 0. Özet: ne değişiyor

1. **Kabuk referansa yaklaşır:** koyu rail kalır; etkin öğe ince mint şerit yerine **dolu yeşil
   hap** olur; marka 40px karo; altta avatar + ad + rol kartı. Üst çubuk 52px, ortada geniş arama.
2. **Gelen kutusu listesi sadeleşir:** başlıktaki üç açılır liste "Süzgeç" düğmesine taşınır;
   sekmeler küçük hap olur; satır avatarsız, **iki satır önizlemeli** (104px), alt satırda renkli hat
   çipi + bekleme rozeti + okunmamış sayacı.
3. **Sohbet tuvali:** ortalanmış 768px sütun; giden mesaj **dolu koyu yeşil**, gelen beyaz kart,
   iç not **tam genişlik amber kart** (plan §Ekranlar). Başlık ve çekmece başlığı 64px, aynı hizada.
4. **Composer:** üstteki 3px renkli çizgi kalkar; mod, hap + kutu tonu + düğme rengiyle ayrışır.
   Not düğmesi dolu koyu amber, yanıt düğmesi dolu yeşil.
5. **Takip ve Hatlar:** referansın KPI kartı + araç çubuğu + tablo kartı dili. Takip'te en önemli
   tablo (yanıt bekleyenler) en üste çıkar. Hatlar kart ızgarasından **tablo/kart geçişine** döner.
6. **Belirteçler:** `--muted` koyulaşır (AA payı), yarıçap 6/8/12/16, yazı ölçeğine 13px eklenir,
   girdi kenarlığı için `--border-input`, bilgi tonu ve dolu amber için yeni anlamsal belirteçler.

İZGİ kimliği korunur: yeşil vurgu (mavi yok), sıcak kum zemin, sistem yazı tipi, Türkçe, sahte veri.

---

## 1. Referans ile mevcut (dilim 1–3) arasındaki farklar

"Öneri" sütunu bu belgedeki kararı özetler. "Alınmaz" satırları veri yokluğu veya kural gereğidir.

### 1.1 Kabuk

| # | Alan | Referans | Mevcut | Öneri |
|---|---|---|---|---|
| K1 | Rail zemini | mavi-siyah `#0B0F19` | yeşil-obsidiyen `#0E1512` | **Korunur** (kimlik) |
| K2 | Rail genişliği | 68 / 224px | 64 / 216px | 68 / 224px |
| K3 | Etkin öğe | dolu mavi hap, beyaz metin, gölge | koyu yeşil zemin `#1F3A2D` + 3px mint şerit | dolu yeşil hap `#2B7A50`, beyaz metin, gölgesiz |
| K4 | Marka | 40px renkli karo + ad + alt satır | 24px mint işaret + "izgi" | 40px mint karo içinde obsidiyen işaret + "izgi" |
| K5 | Genişlet düğmesi | markanın yanında, üstte | menü altında | üstte, marka satırında (daralmışta markanın altında) |
| K6 | Rozetler | menü içinde sayı | yalnız Takip'te amber sayı | Gelen kutusu: okunmamış (nötr); Takip: bekleyen (amber); Hatlar: bağlı olmayan (pas) |
| K7 | Alt bölüm | ⌘K düğmesi + avatar/ad/rol + çıkış | ad metni + çıkış | avatar/ad/rol kartı + çıkış; ⌘K rail'de **tekrarlanmaz** (tek giriş üst çubukta) |
| K8 | Üst çubuk | 52px; "MARKA / Sayfa"; ortada geniş ⌘K araması; J/K ipucu; "6/8 Hat Çevrimiçi" | 48px; konum; sağa yaslı küçük arama; hat ve canlı hapı; `?` | 52px; arama ortada (240–420px); J/K ipucu; hat hapı Hatlar'a bağlantı |
| K9 | Hap biçimi | yarıçap 8, kenarlıklı | tam yuvarlak | yarıçap 8 |
| K10 | Canlı noktası | yanıp söner | sabit | **Sabit kalır** (dikkat dağıtmaz; dilim 1 kararı) |
| K11 | Görünüm geçişi | 240ms yukarı kayarak belirme | yok | aynı, yalnız transform+opacity; hareket azaltmada kapalı |

### 1.2 Gelen kutusu

| # | Alan | Referans | Mevcut | Öneri |
|---|---|---|---|---|
| G1 | Liste genişliği | 350px beyaz | 360px beyaz | 360px (korunur) |
| G2 | Liste başlığı | arama + sekmeler (+ etkin hat şeridi) | başlık "Gelen kutusu" + hat sayısı + hat seçici + arama + 44px sekmeler + 3 açılır liste | arama + Süzgeç düğmesi; hap sekmeler; etkin süzgeç çipleri şeridi. Görünür başlık kalkar (h1 ekran okuyucuda kalır) |
| G3 | Sekmeler | küçük hap, etkin koyu dolu, mono sayı | sayı üstte büyük, etiket altta, alt çizgi | 28px hap, etkin `--accent` dolu, sayı yanda |
| G4 | Satır | avatarsız; ad + saat; 2 satır önizleme; hat çipi + SLA rozeti + okunmamış | avatar + ad/etiket/saat + hat pili/önizleme/rozet; 60px | avatarsız, 104px (sıkı seçenek 86px, §5.2) |
| G5 | Hat kimliği | renkli zeminli çip "KOD • Ad" | nötr pil + renk noktası | renkli zeminli çip (hat adı); renk yalnız kimlik |
| G6 | Seçili satır | açık mavi zemin + 3px sol çizgi | açık yeşil zemin + 3px sol çizgi | korunur |
| G7 | Sohbet başlığı | 64px; kare koyu avatar; ad + hat çipi; telefon; atama seçici; "Detaylar" | 72px; yuvarlak avatar; ad; hat etiketi + sahip; bekleme; "Zoho" | 64px; kare avatar; ad + hat çipi; sahip/Lead satırı; bekleme; "Ayrıntılar". Atama **salt okunur** çip |
| G8 | Mesaj sütunu | ortada en çok 768px | tam genişlik | ortada en çok 768px |
| G9 | Giden balon | dolu mavi, beyaz metin | açık yeşil zemin, yeşil kenar | dolu `--accent`, beyaz metin |
| G10 | İç not | tuvalde amber kart "EKİP İÇİ FISILTI" | yalnız çekmecede liste | tuvalde tam genişlik amber kart (plan) + çekmecede liste |
| G11 | Composer | mod hapları; not kutusu amber; dolu düğme | segment kutusu; 3px renkli üst çizgi; not düğmesi açık amber | hap modlar; amber/yeşil kutu; dolu düğmeler; çizgi kalkar |
| G12 | Çekmece | 360px beyaz; 64px başlıkta iki sekme; kartlar | 340px kum; büyük ortalanmış avatar; art arda kartlar | 360px beyaz; 64px başlık, iki sekme ("Özet", "Kişi ve geçmiş"); büyük avatar kalkar |
| G13 | AI özet, çeviri, AI yanıt, pipeline/tutar, e-posta/konum, atama yazma | var | yok | **Alınmaz** (veri/uç yok) |

### 1.3 Takip (referansta karşılığı: "SLA & Performans") ve Hatlar ("WhatsApp Filosu")

| # | Alan | Referans | Mevcut | Öneri |
|---|---|---|---|---|
| T1 | Sayfa başlığı | yok (konum çubukta) | görünür h1 + açıklama | görünür başlık kalkar (h1 `sr-only`); açıklamalar kart başlıklarına taşınır |
| T2 | KPI kartı | büyük etiket büyük harf, büyük değer, sağda ikon karosu, değişim yüzdesi | küçük etiket + 26px değer | referans düzeni; **değişim yüzdesi yok** (geçmiş veri yok) |
| T3 | Tablo | kart içinde; gri başlık satırı, büyük harf başlık; sağa yaslı eylem | kart içinde başlık + sade tablo | referans düzeni; eylem sütunu sağda |
| T4 | Takip sırası | — | hatlar → kullanıcılar → işletme → bekleyenler | KPI → **bekleyenler (2/3) + hatlar (1/3)** → kullanıcılar → işletme |
| H1 | Hatlar üst bölüm | 3 kart: bağlı hat, ort. yanıt, "Yeni hat ekle" | Zoho kartı en üstte | 3 kart: bağlı hat, yanıt bekleyen, **"Yeni hat aç"** (mevcut form buraya) |
| H2 | Araç çubuğu | durum sekmeleri + arama + tablo/kart | yok | aynı; tercih `localStorage` |
| H3 | Hat listesi | tablo (kod, temsilci, telefon, departman, durum, ort. yanıt, günlük hacim/kota, eylem) | kart ızgarası | tablo/kart. Sütunlar yalnız var olan veriden (§7.3). Telefon, departman, filo ort. yanıt **alınmaz** |
| H4 | Günlük hacim çubuğu | "toplam / kota" | yok | "Bugün 62 / 100 gönderim" çubuğu **dilim 4a ucuna bağlı** (onay gerekir); uç yokken sütun gizli |
| H5 | QR bağlama | kalıcı modal | kartta kendiliğinden QR | tabloda satırın altına açılan QR satırı; kart görünümünde kart içinde |
| H6 | Zoho kartı | yok | Hatlar'ın en üstü | sayfa sonunda "Entegrasyon" bölümü; dilim 6'da Ayarlar'a taşınır |

### 1.4 Alınmayanlar (kesin)

Mavi vurgu; degrade karo ve renkli gölge parıltısı; yanıp sönen noktalar; `backdrop-blur`;
SOC2/ISO, "50+ hat", "Enterprise v2.4", "Sistem Çevrimiçi" gibi metinler; uydurma numara/tutar;
AI özet/yanıt/çeviri; CRM Pipeline ve Otomasyon menüleri (Kanban yalnız taslak, plan); departman;
müşteri e-posta/konum; atama seçici (yazma ucu yok); SLA uyum yüzdesi ve değişim oranları; mono
yazı tipiyle sayı gösterimi (§3.2); J/K'da döngüsel dolanma (dilim 2 kararı: dolanma yok).

---

## 2. Dilim 1 kararları: değişenler ve gerekçe

| Karar | Durum | Gerekçe |
|---|---|---|
| Koyu rail | **Korunur**, ton aynı (`#0E1512`) | Referansın da omurgası. Yeşil-siyah İZGİ kimliğini taşır; maviye dönmek plan kararını (mavi vurgu yok) bozar. |
| Etkin öğe: `#1F3A2D` zemin + 3px mint şerit | **Değişir** → dolu `#2B7A50` hap, şerit kalkar | Referansta en çok göze çarpan öğe dolu etkin haptır; ürün sahibinin "benzemiyor" itirazının ana kaynağı. Ayrıca eski etkin zemin rail ile yalnız **1.50:1** ayrışıyordu, etkinliği şerit tek başına taşıyordu. Yeni hap rail'den **3.53:1** ayrışır (WCAG 1.4.11 ≥ 3), beyaz metin **5.25:1**. Şerit gereksizleşir. |
| Marka: 24px işaret | **Değişir** → 40px mint karo (`#95D5B2`) içinde obsidiyen işaret | Referansın marka karosu yerleşimi; mint karo İZGİ rengini taşır, rail'de 10.96:1. İşaret çizimi taslak kalır. |
| Genişlik 64/216 | **Değişir** → 68/224 | 44px hedef (12px iç boşluk), referansla aynı oran. |
| Genişlet düğmesi altta | **Değişir** → üstte | Referansla aynı yer. Odak sırası yine görsel sırayı izler (marka → genişlet → menü). |
| Üst çubuk 48px, konum + hat + canlı | **Korunur, büyür** → 52px, arama ortada | Öğeler zaten referansla aynı; fark yerleşimde. Ortada geniş arama referansın imzası. |
| Canlı noktası yanıp sönmez | **Korunur** | Gün boyu bakılan ekranda sürekli hareket yorar (brief tonu). |
| Bağlantı göstergesi `role=status` taşımaz | **Korunur** | Çift duyuru olmasın (dilim 1). |

---

## 3. Tasarım dili

### 3.1 Renk

İlke: zemin sıcak ve sakin (kum), veri beyaz yüzeyde, vurgu tek (koyu yeşil). Kırmızı yalnız kritik,
amber yalnız dikkat/iç not, pas yalnız bağlantı/hat sorunu. Renk tek başına anlam taşımaz; her
anlamda ikon + metin vardır.

**Ham palet ekleri/değişiklikleri** (`tokens.css` §1):

| Belirteç | Eski | Yeni | Neden |
|---|---|---|---|
| `--p-ink-500` | `#6b7280` | `#5b6270` | `--muted` kum zeminde 4.51 (sınırda), hover'da 4.10, seçili satırda 4.15 idi (AA altı). Yeni değer: beyaz 6.13, kum 5.72, hover 5.20, seçili 5.27. Dilim 2'deki "bu zeminlerde `--text-2` kullan" istisnası gereksizleşir. |
| `--p-green-650` | — | `#2b7a50` | Rail etkin hap (§2). |
| `--p-sand-500` | — | `#8f8b80` | Girdi kenarlığı: beyazda 3.40, kumda 3.18 (WCAG 1.4.11). Eski `--border-strong` 1.53 idi. |
| `--p-blue-50` | — | `#e8f0f9` | Bilgi tonu zemini ("Başlıyor" çipi). |

Kalan ham renkler aynen kalır.

**Anlamsal katman ekleri** (bileşenler yalnız bunları kullanır):

| Belirteç | Değer | Kullanım |
|---|---|---|
| `--muted` | `--p-ink-500` (yeni değer) | ikincil metin, tablo başlığı, saat |
| `--border-input` | `--p-sand-500` | form girdisi ve seçici kenarı (arama kutusu hariç, §3.8) |
| `--info-bg` | `--p-blue-50` | bilgi çipi zemini; metin `--info` |
| `--caution-solid` | `--p-amber-800` `#7a4b00` | dolu "Notu kaydet" düğmesi |
| `--on-caution` | `--p-white` | dolu amber üstü metin (7.41:1) |
| `--bubble-out-bg` | `--accent` | giden balon zemini |
| `--bubble-out-fg` | `--p-white` | giden balon metni (11.08:1) |
| `--bubble-out-meta` | `--p-green-300` `#b7d4c7` | giden balonda saat/teslim (6.99:1) |
| `--bubble-out-read` | `--p-green-200` `#95d5b2` | "okundu" işareti, kalın (6.56:1) |
| `--shadow-xs` | `0 1px 2px rgb(17 24 39 / 6%)` | segmentte etkin öğe |
| `--shadow-md` | `0 8px 24px rgb(17 24 39 / 12%)` | açılır pencere, örtü çekmece (eski `--shadow`) |
| `--shadow-lg` | `0 24px 48px rgb(17 24 39 / 18%)` | komut paleti, iletişim kutusu |

**Bileşen katmanı** (`--rail-*` güncellenir):

| Belirteç | Değer |
|---|---|
| `--rail-bg` | `#0e1512` (aynı) |
| `--rail-fg` / `--rail-fg-strong` / `--rail-fg-muted` | `#c9d3cd` / `#ffffff` / `#8fa39a` (aynı) |
| `--rail-hover-bg` | `rgb(255 255 255 / 6%)` (≈ `#1c2320`, aynı) |
| `--rail-active-bg` | `--p-green-650` `#2b7a50` (**değişti**) |
| `--rail-brand-bg` / `--rail-brand-fg` | `--p-green-200` / `--p-green-950` (yeni) |
| `--rail-badge-bg` / `--rail-badge-fg` | `rgb(255 255 255 / 10%)` (≈ `#262c2a`) / `--rail-fg` (nötr, yeni anlam) |
| `--rail-badge-active-bg` | `rgb(0 0 0 / 20%)` (≈ `#226240`), metin beyaz (yeni) |
| `--rail-badge-wait-bg` / `-fg` | `--p-amber-300` / `--p-green-950` (eski amber rozet) |
| `--rail-badge-warn-bg` / `-fg` | `--p-rust-200` `#f4c7b8` / `--p-green-950` (yeni) |
| `--rail-indicator` | **kaldırılır** (şerit yok); `--focus-on-dark` mint kalır |
| `--rail-w` / `--rail-w-open` / `--rail-w-narrow` | `68px` / `224px` / `56px` |
| `--topbar-h` | `52px` |
| `--pane-head-h` | `64px` (sohbet ve çekmece başlığı, yeni) |
| `--list-w` / `--drawer-w` | `360px` / `360px` (yeni) |
| `--thread-max` | `768px` (mesaj ve composer sütunu, yeni) |
| `--page-max` | `1280px` (Takip, Hatlar içerik genişliği, yeni) |
| `--chatrow-h` | `104px` (rahat), `86px` (sıkı) (**değişti**, §5.2) |

Hat tonları (`.line-tone-*`) ve etiket renkleri (`.tag--*`) değişmez; çip metni olarak kullanılınca
kontrast §9'da.

### 3.2 Tipografi

Sistem yazı tipi (`system-ui, "Segoe UI", Roboto, sans-serif`); dış font yok (CSP). Sayılar her yerde
`font-variant-numeric: tabular-nums`. **Mono yalnız `kbd` ve teknik kimlik** için; referanstaki mono
sayı/saat görünümü alınmaz: sistem mono'su işletim sistemine göre (Consolas, SF Mono) genişlik ve
karakter olarak çok değişir, Türkçe metinle yan yana gürültü yapar; tabular rakamla hizalama zaten
sağlanır (plan kuralı).

| Belirteç | px | Ağırlık / satır | Kullanım |
|---|---|---|---|
| `--fs-xs` | 11 | 600 / 16px | rozet, çip, tablo başlığı (büyük harf, `letter-spacing: .05em`), KPI etiketi (`.06em`) |
| `--fs-sm` | 12.5 | 400–600 / 18px | önizleme, ikincil metin, düğme `sm`, sekme hapı |
| `--fs-ui` | 13 | 400–600 / 20px | **yeni**: tablo hücresi, menü öğesi, konum, düğme `md`, liste adı (600) |
| `--fs-md` | 14 | 400 / 1.5 | gövde, mesaj metni, kart başlığı (600) |
| `--fs-lg` | 16 | 600 / 1.3 | — (az kullanılır) |
| `--fs-xl` | 20 | 700 / 1.25 | boş durum başlığı (büyük) |
| `--fs-2xl` | 24 | 700 / 1.2 | KPI değeri (**28 → 24**, referansla aynı) |

Büyük harf yalnız `--fs-xs` etiketlerde (tablo başlığı, KPI etiketi, iç not başlığı); `lang="tr"`
olduğu için (`apps/web/index.html`, denetlendi) `text-transform: uppercase` "i → İ" doğru üretir.

### 3.3 Boşluk ve yerleşim sabitleri

4px ölçeği aynı (`--space-1…12` = 4…48). Kullanım kuralı (uygulayıcı sabit px yazmaz):

| Yer | Değer |
|---|---|
| Sayfa iç boşluğu (Takip, Hatlar) | 24 (`--space-6`); ≤760px: 12 |
| Sayfa bölümleri arası | 20 (`--space-5`) |
| Kart iç boşluğu | 16 (`--space-4`); çekmece gövdesi 20 |
| Kartlar arası (ızgara) | 16 |
| Liste başlığı | 16 yan, 16 üst, 12 alt; satırlar arası 12 |
| Liste satırı | 10 dikey, 16 yan |
| Tablo hücresi | 12 dikey, 16 yan; başlık satırı 36px yükseklik |
| Mesaj sütunu | 24 dikey, 24 yan; mesajlar arası 12, aynı yönde art arda 6 |
| Composer | 12 üst, 16 alt, 24 yan |
| Simge–metin aralığı | 6 (çip/rozet 4, menü 12) |

### 3.4 Yarıçap, kenarlık, gölge

| Belirteç | Eski | Yeni | Kullanım |
|---|---|---|---|
| `--radius-sm` | 6 | 6 | çip, rozet (çip biçimi), sekme hapı, `kbd` |
| `--radius-md` | 10 | **8** | düğme, girdi, arama, hap (üst çubuk), segment kabı |
| `--radius-lg` | 14 | **12** | kart, tablo kartı, rail öğesi, marka karosu, composer kutusu |
| `--radius-xl` | — | **16** | mesaj balonu (bir köşe 4), komut paleti, iletişim kutusu |
| `--radius-pill` | 999 | 999 | durum çipi, bekleme rozeti, okunmamış sayacı |

Kenarlık 1px `--border` (kart, tablo satırı, ayırıcı); bölmeler arası (liste|tuval|çekmece) 1px
`--border` (eski `--border-strong` biraz ağırdı; referans tek açık ton kullanır). Kartlar **gölgesiz**
(sakin, düz); gölge yalnız yüzen katmanlarda (§3.1 `--shadow-*`). Rail hapında renkli gölge yok.

### 3.5 Hareket

Mevcut belirteçler aynı (120/200/240ms, `cubic-bezier(0.16,1,0.3,1)`). Yalnız `transform` ve
`opacity`. Eklenenler:

| Ad | Ne | Süre |
|---|---|---|
| `view-enter` | sayfa/sohbet değişince içerik `opacity 0→1`, `translateY(8px→0)` | 240ms |
| `pop-enter` | açılır pencere, palet: `opacity`, `scale(.97→1)` | 200ms |
| `drawer-enter` | örtü çekmece (≤1200px): `translateX(16px→0)` + opacity | 200ms |
| hover/odak | renk geçişi **yok** (renk canlandırılmaz); yalnız anında değişim | — |

`prefers-reduced-motion: reduce` genel kuralı hepsini kapatır (mevcut). Mesaj listesi yeni mesajda
kaydırmayı hareket azaltmada `auto` yapar (mevcut davranış).

### 3.6 İkon

Mevcut `Icon.tsx` kuralı: 24 ızgara, çizgi 1.7, `currentColor`. Boyutlar: menü 18, düğme/arama 16,
çip/rozet 12, KPI karosu 20, boş durum 24 (48px karo içinde). Eksik olup eklenecekler: `list`
(tablo görünümü), `user` (avatar yedeği gerekmez; yalnız menü/rol için gerekirse), `keyboard`
(kısayol yardımı), `settings` ve `chart` (dilim 6–7). Dekoratif ikon `aria-hidden`; anlamı yanındaki
metin taşır.

### 3.7 Rozet ve çip sistemi

Üç biçim: **çip** (yarıçap 6, kimlik/kategori), **durum hapı** (tam yuvarlak, durum/bekleme),
**sayaç** (20px daire). Hepsi 20px yükseklik (durum hapı 22), 11px 600, ikon 12px.

| Ad | Biçim | Zemin / metin | İkon + metin | Nerede |
|---|---|---|---|---|
| Hat çipi | çip, en çok 140px, üç nokta | `--line-bg` / `--line` | metin: hat adı | liste satırı, başlık, tablolar |
| Etiket çipi | çip, 1px `--border`, beyaz | `--surface` / `--text-2`, 8px `--tag` noktası | nokta + ad | çekmece |
| Etiket noktası | 8px daire | `--tag` | (ad ipucunda + satır adında) | liste satırı, en çok 3 + "+N" |
| Bekleme <15 dk | durum hapı | `--hover` / `--text-2` | saat + "8 dk" | liste, başlık, tablolar |
| Bekleme ≥15 dk | durum hapı, 1px `--caution-line` | `--caution-bg` / `--caution` | saat + "25 dk" | aynı |
| Bekleme ≥60 dk | durum hapı, dolu | `--danger` / `--on-danger` | uyarı + "1 sa+" | aynı |
| Hat: Bağlı (`WORKING`) | durum hapı | `--accent-weak` / `--accent` | onay + "Bağlı" | Takip, Hatlar |
| Hat: QR bekleniyor (`SCAN_QR_CODE`) | durum hapı | `--caution-bg` / `--caution` | QR + "QR bekleniyor" | aynı |
| Hat: Başlıyor (`STARTING`) | durum hapı | `--info-bg` / `--info` | yenile + "Başlıyor" | aynı |
| Hat: Kapalı/Bağlanmadı (`STOPPED`, `NONE`) | durum hapı | `--hover` / `--text-2` | duraklat + etiket | aynı |
| Hat: Başarısız/Ulaşılamıyor (`FAILED`, `UNREACHABLE`) | durum hapı | `--warn-bg` / `--warn` | uyarı + etiket | aynı |
| Okunmamış | sayaç | `--accent` / `--on-accent` | sayı ("99+") | liste |
| Zoho hatası | ikon 14 | `--warn` | uyarı ikonu, metin ipucunda + satır adında | liste, çekmece |

Etiketler `domain/inbox.ts` `LINE_STATUS`'tan gelir (değişmez). Eşikler `wait-levels.ts`'ten.

### 3.8 Ortak bileşen kalıpları

- **Düğme:** `sm` 28px (12.5/600, yan 10), `md` 36px (13/600, yan 14), `lg` 40px (composer). Türler:
  `primary` (`--accent` zemin, beyaz; üstüne gelince `--accent-hover`), `secondary` (beyaz, 1px
  `--border-strong`, `--text`; üstüne gelince `--hover`), `danger` (beyaz, metin `--danger`; üstüne
  gelince `--danger-bg`), `note` (dolu `--caution-solid`, beyaz). Bir satırda en çok bir `primary`.
- **Sekme hapı** (liste sekmeleri, Hatlar durum süzgeci, composer modu): 28px, yarıçap 6, yan 10,
  12.5/600. Pasif: saydam, `--text-2`, üstüne gelince `--hover`. Etkin: `--accent` dolu, beyaz;
  sayı `#d1d9d6` (7.71:1). `aria-pressed` (süzgeç) ya da `role=tab` (sekme deseni) taşır.
- **Segment** (Tablo/Kart, çekmece sekmeleri): kap `--hover` zemin, 1px `--border`, yarıçap 8,
  iç boşluk 2; öğe 28px, yarıçap 6. Etkin: `--surface` zemin, `--shadow-xs`, metin/ikon `--accent`
  600; pasif `--text-2`. (Renk + zemin + ağırlık birlikte; yalnız beyaz/gri farkı 1.18:1 olurdu.)
- **Kart:** `--surface`, 1px `--border`, yarıçap 12, gölgesiz. **Kart başlığı** 52px: başlık 14/600
  `--text`, altında açıklama 12.5 `--muted`; sağda yuva (sayaç, düğme); alt kenar 1px `--border`.
- **KPI kartı:** 88px yükseklik, iç 16. Sol: etiket (11, büyük harf, 600, `--muted`), 6px altında
  değer (24/700 `--text`) + isteğe bağlı ek ("/ 8", 14/500 `--muted`). Sağ: 40px ikon karosu
  (yarıçap 8, ton zemini + ton ikonu 20px). Tonlar: nötr (`--accent-weak`/`--accent`), kritik
  (`--danger-bg`/`--danger`, değer de `--danger`), dikkat (`--caution-bg`/`--caution`), uyarı
  (`--warn-bg`/`--warn`). Değişim yüzdesi alanı **yok**.
- **Tablo:** kart içinde, `overflow-x: auto` sarıcı. `th` 36px, 11 büyük harf 600 `--muted`, zemin
  `--bg`, alt kenar `--border`. `td` 13px, 12/16 boşluk (~48px satır), alt kenar `--border`, son
  satırda yok. Sayılar sağa yaslı; eylem sütunu sağa yaslı, düğmeler `sm`. Satırın tamamı tıklanmaz
  (bağlantı/düğme içeride); üstüne gelince zemin değişmez.
- **Arama kutusu:** 36px, yarıçap 8, zemin `--bg`, 1px `--border`, solda 15px büyüteç (`--muted`),
  yer tutucu `--muted`. Kenar kontrastı düşüktür (1.31) ama bileşen ikon + yer tutucuyla tanınır;
  odakta 2px `--focus` halka. Diğer form girdileri `--border-input` (3.40) kullanır.
- **Boş durum:** 48px yuvarlak karo (`--accent-weak`, ikon `--accent` 24), başlık 14/600, açıklama
  12.5 `--muted` (en çok 320px), altta sonraki adım düğmesi (`secondary md`). `role=status`.
- **Hata durumu:** aynı yerleşim; karo `--warn-bg`/`--warn`, `role=alert`, "Yeniden dene" düğmesi
  (yenile ikonu; işlem sürerken "Deneniyor…" ve devre dışı).
- **İskelet:** `--skeleton` bloklar, yarıçap 6, sabit yükseklik; nabız hareket azaltmada durur.
- **Bant** (üst çubuk altı): en az 36px, iç 8/24, ikon 16 + metin 13. Tonlar: `warn` (bağlantı,
  Zoho, geri yükleme notu), `danger` (kapatma anahtarı: `--danger-bg` zemin, `--danger` metin,
  kalkan ikonu, sonda "İşletme'ye git" bağlantısı → `#/follow`). Kapatma notu ayrı bant olur;
  diğer notlar tek bantta " · " ile birleşmeye devam eder.

---

## 4. Kabuk

### 4.1 Rail

```
Daralmış (68)          Genişlemiş (224)
┌──────────┐           ┌──────────────────────────────┐
│ ┌──────┐ │  16 üst   │ ┌──────┐  izgi          [‹] │  marka satırı 40px; [‹] 28×28
│ │  İ   │ │           │ │  İ   │                     │
│ └──────┘ │           │ └──────┘                     │
│   [›]    │  8        │                              │  20
│          │  20       │ ▣  Gelen kutusu          12  │  öğe 40px, yarıçap 12, aralık 6
│ ▣    ●12 │           │█◷  Takip█████████████████ 7█│  etkin: dolu #2B7A50 hap
│ ◷     ●7 │           │ ☏  Hatlar                 1  │
│ ☏     ●1 │           │ ☺  Kullanıcılar              │
│ ☺        │           │                              │
│          │           │                              │
│          │  (esnek)  │                              │
│──────────│  1px      │──────────────────────────────│  --rail-line
│  (FY)    │  12       │ (FY)  Uydurma Yönetici  [⇥] │  avatar 32; ad 13/600; rol 11
│   [⇥]    │           │       Yönetici               │
└──────────┘  16 alt   └──────────────────────────────┘
```

- İç boşluk 16 dikey, 12 yan; içerik genişliği 44 / 200.
- Marka karosu 40×40, yarıçap 12, `--rail-brand-bg`, işaret 22px `--rail-brand-fg`. Genişlemişte
  yanında "izgi" 15/700 beyaz, sağda genişlet düğmesi (28×28, yarıçap 8, zemin `--rail-hover-bg`,
  ok 16px). Daralmışta düğme karonun 8px altında, ortada.
- Öğe: 40px, yarıçap 12, yan 13 (daralmışta 18px ikon tam ortada), ikon–ad 12, ad 13/500
  `--rail-fg`. Üstüne gelince `--rail-hover-bg` + beyaz. Etkin (`aria-current=page`):
  `--rail-active-bg` + beyaz + 600.
- Rozet (genişlemiş): sağa yaslı, 18px, en az 20px, yarıçap 6, 11/700. Gelen kutusu: okunmamış
  sohbet sayısı (`unread > 0` olan sohbetler), nötr. Takip: yanıt bekleyen, amber. Hatlar: `WORKING`
  olmayan hat sayısı, pas; yalnız >0. Etkin öğedeki rozet `--rail-badge-active-bg` + beyaz.
  Daralmışta rozet sağ üstte, 2px `--rail-bg` halkalı (mevcut). Ekran okuyucu metni:
  "12 okunmamış", "7 bekleyen", "1 bağlı olmayan hat".
- Kullanıcı kartı: avatar 32 daire (`--rail-badge-bg`, 1px `rgb(255 255 255 / 12%)`, baş harf 12/600
  `--rail-fg`); ad 13/600 beyaz üç nokta; rol 11 `--rail-fg-muted` ("Yönetici"/"Danışman", `role`
  alanından). Çıkış 32×32 ikon düğmesi (`aria-label="Çıkış yap"`). Daralmışta avatar (ipucu: ad)
  ve altında çıkış öğesi.
- Odak halkası koyu zeminde `--focus-on-dark` (mint), 2px, ofset 2.
- Gelecek öğeler (dilim 6–7): Raporlar (`chart`), Ayarlar (`settings`) Kullanıcılar'ın altına.

### 4.2 Üst çubuk (52px)

```
┌───────────────────────────────────────────────────────────────────────────────────────────┐
│ izgi / Gelen kutusu        [⌕  Sohbet, hat veya kullanıcı ara…     Ctrl K]   J K Gezin  [● 6/8 hat bağlı] [● Canlı] (?) │
└───────────────────────────────────────────────────────────────────────────────────────────┘
  sol: 1fr                    orta: clamp(240px, 32vw, 420px)                      sağ: 1fr, sağa yaslı
```

- Izgara `grid-template-columns: 1fr minmax(240px, 420px) 1fr`, yan 24, alt kenar 1px `--border`,
  zemin `--surface`.
- Konum: "izgi" 13/700 `--text`; ayraç "/" `--border-strong` (CSS ile, ekran okuyucuya metin vermez);
  sayfa adı 13/600 `--text`. Sayfalarda görünür h1 olmadığı için görsel başlık budur; sayfa h1'i
  `sr-only` aynı adı taşır.
- Arama: 34px, tam genişlik, §3.8 arama görünümü, metin "Sohbet, hat veya kullanıcı ara…",
  sağda `kbd` "Ctrl K"/"⌘ K". Komut paletini açar (mevcut davranış).
- Sağ (aralık 12): J/K ipucu (yalnız Gelen kutusu, ≥1280px ve kısayollar açıkken; iki `kbd` +
  "Gezin" 11 `--muted`; `aria-hidden`, bilgi kısayol yardımında); hat hapı **`#/lines` bağlantısı**
  (30px, yarıçap 8, 1px `--border`; nokta/ikon + "6/8" 12/600 + " hat bağlı" 12/500; tümü bağlı:
  `ok` tonu, değilse `warn` + uyarı ikonu); canlı hapı (aynı biçim, "Canlı" / "Bağlantı kopuk");
  `?` 32×32 ikon düğmesi.

---

## 5. Ekran 1: Gelen kutusu

### 5.1 Yerleşim (1440 × 900)

```
68   ┌──────────────── üst çubuk 52 ───────────────────────────────────────────────────────────┐
rail ├─ liste 360 ───────────┬──────── tuval (1fr ≈ 652) ──────────────┬── çekmece 360 ────────┤
     │ [⌕ Ara…        ][⚲ 2] │ [UK] Uydurma Kişi 3  [Hat A]   (⏱ 25 dk)│ [Özet|Kişi ve geçmiş] ✕│ 64
     │ (Tümü 40)(Bana 10)    │      Sahip: Uydurma Danışman · Lead: —   [◫ Ayrıntılar]         │
     │ (Atanmamış 6)(Okun. 4)├──────────────────────────────────────────┼───────────────────────┤
     │ [Hat: A ×][Sahip ×] Temizle      ┌───── sütun ≤ 768 ─────┐       │ ┌ Zoho Lead ─ [Bağlı]┐│
     ├───────────────────────┤          │      ( 10 Aralık )     │       │ │ Uydurma Lead 12    ││
     │▌Uydurma Kişi 3   14:28│ ┌──────────────────┐               │       │ │ Sahip   Uyd. Dan.  ││
     │▌Uydurma önizleme      │ │ gelen, beyaz kart│ 14:15          │       │ │ Son     10 Ara 14:28│
     │▌metni iki satır…      │ └──────────────────┘               │       │ │ Mesaj   18         ││
     │▌[Hat A] (⏱25 dk) ●● ②│               ┌──────────────────┐ │       │ │ [↗ Zoho'da aç]     ││
     ├───────────────────────┤               │ giden, dolu yeşil│ │       │ └────────────────────┘│
     │ Uydurma Kişi 7   13:05│               └── 14:21 ✓✓ ─────┘ │       │ ┌ Etiketler ─────────┐│
     │ Yanıt: Uydurma…       │ ┌─ 🔒 İÇ NOT · YALNIZ EKİP · Uyd. 14:24┐│       │ │ (●A ×)(●B ×) [+]   ││
     │ [Hat B] (⚠ 1 sa+)  ① │ │ Uydurma not metni.                   ││       │ └────────────────────┘│
     ├───────────────────────┤ └──────────────────────────────────────┘│       │ ┌ Notlar (2) ────────┐│
     │ …                     │ ┌──────────────────┐                   │       │ │ …                  ││
     │                       │ │ gelen            │                   │       │ └────────────────────┘│
     │                       ├──────────────────────────────────────────┤       │                       │
     │                       │ (🔒 İç Not N)(➤ WhatsApp Yanıtı R)  🔒 Yalnız ekip görür        │
     │                       │ ┌──────────── amber kutu ─────────┐ [Ekip görür ▾]            │
     │                       │ │ Ekibe not yazın…                │ [🔒 Notu kaydet]  0/2000  │
     └───────────────────────┴──────────────────────────────────────────┴───────────────────────┘
```

Bölme kenarları 1px `--border`. Liste zemini `--surface`; tuval zemini `--bg`; çekmece `--surface`.

### 5.2 Liste

**Başlık** (iç 16/16/12, satırlar arası 12, alt kenar `--border`):
1. `h1#chatlist-title` "Gelen kutusu" `sr-only` (bölüm adı kalır; görsel başlık konum çubuğunda).
2. Satır A: arama (esnek) + **Süzgeç** düğmesi (36×36 `secondary`, süzgeç ikonu; etkin süzgeç
   sayısı varsa sağ üstte 16px `--accent` sayaç (mevcut `activeFilterCount`);
   `aria-label="Süzgeçler, 2 etkin"`,
   `aria-expanded`). Açılır pencere (280px, sağa hizalı, `--shadow-md`, yarıçap 12, iç 12, aralık
   12): **Hat** (mevcut `LinePicker` içeriği: aramalı liste), **Durum**, **Sahip**, **Etiket**
   seçicileri (`--border-input`), **Satır yoğunluğu** segmenti (Rahat/Sıkı; `localStorage`
   `izgi.list.density`), altta "Süzgeçleri temizle" bağlantısı. Esc kapatır, odak düğmeye döner.
3. Satır B: sahiplik sekmeleri (sekme hapı; "Tümü 40", "Bana atanan 10", "Atanmamış 6",
   "Okunmamış 4"; aralık 4; taşarsa yatay kayar, kenar gölgesi mevcut). ≤420px'te "Bana".
4. Satır C (yalnız etkin süzgeç varsa): kaldırılabilir çipler ("Hat: A ×", "Sahip: … ×",
   "Etiket: … ×", "Durum: … ×") + sonda "Temizle". Çip 24px, `--accent-weak`/`--accent`, ×
   düğmesi `aria-label="Hat süzgecini kaldır"`. Referanstaki "Hat: … Sıfırla" şeridinin karşılığı.

Eski "x/y hat bağlı" alt yazısı kalkar (üst çubukta var).

**Satır — Rahat (varsayılan, 104px sabit):**

```
│▌ Uydurma Kişi 3                         ⚠  14:28 │  20px: ad 13/600 (okunmamış 700) · Zoho ikonu · saat 11 tabular
│▌ Yanıt: Uydurma önizleme metni ilk satır…        │  36px: önizleme 12.5 / 18px, 2 satır kırpma
│▌ ikinci satır burada biter…                      │
│▌ [Hat A] (⏱ 25 dk) ● ● ● +2                  (3) │  20px: hat çipi · bekleme · etiket noktaları · ··· · okunmamış
```

- 10 + 20 + 4 + 36 + 4 + 20 + 10 = **104px**. Yan 16. Alt kenar 1px `--border`.
- Önizleme bloğu her zaman 36px yer ayırır (tek satırlıkta da): satır yüksekliği sabit kalır,
  J/K kaydırması ve `content-visibility` ölçüsü kaymaz. `-webkit-line-clamp: 2`.
- Renkler: ad `--text`; saat `--muted` (okunmamışta `--accent` 700); önizleme `--muted`
  (okunmamışta `--text-2`); "Yanıt:" 600.
- Seçili: `--accent-weak` zemin + solda 3px `--accent` (mevcut). Üstüne gelince `--hover`.
  Yeni `--muted` her iki zeminde AA geçtiği için renk değişimi istisnası kalkar.
- Avatar kalkar (referans; önizlemeye yer). Fotoğraf başlıkta ve çekmecede kalır.
- Erişilebilir ad, `listbox`/`option`, dolaşan tabindex, J/K: **değişmez** (dilim 2).

**Satır — Sıkı (86px):** önizleme tek satır (18px); geri kalanı aynı. Uzun günlerde daha çok satır
isteyen yönetici için. Bu seçenek isteğe bağlıdır (onay §10).

**Liste durumları:**

| Durum | Görünüm |
|---|---|
| Yükleniyor | 7 iskelet satırı, 104px: ad bloğu (%62), saat (36px), iki önizleme çizgisi (%100, %40), çip (64px) + rozet (36px). `aria-busy`, ekran okuyucuya "Sohbetler yükleniyor" (mevcut). |
| Boş: hiç sohbet | Boş durum: ikon telefon, başlık/açıklama mevcut `emptyCopy` metni ("Henüz sohbet yok"), düğme "Hatlara git". |
| Boş: süzgeç | ikon süzgeç, `emptyCopy` metni, "Süzgeçleri temizle". |
| Hata (veri hiç gelmedi) | Hata durumu, "Sohbetler yüklenemedi", "Yeniden dene" (mevcut). |
| Çevrimdışı (eski veri) | Başlığın altında pas bant (iç 8/16): uyarı ikonu + "Bağlantı koptu; liste güncel olmayabilir." (`role=alert`), "Son güncelleme 42 sn önce", `sm` "Yeniden dene". Satırlar `--bg` zemin + gri ton (mevcut). |
| Kritik bekleme | Satırda dolu kırmızı hap "⚠ 1 sa+"; okunmamış sayacıyla birlikte. Ayrıca sıra değişmez (liste son mesaja göre); kritik olanları toplu görmek için Takip. |
| Uzun ad/önizleme | Ad tek satır üç nokta; önizleme 2 satır kırpma; hat çipi en çok 140px. |
| Çok etiket | En çok 3 nokta + "+N" (ad listesi ipucunda ve erişilebilir adda). |

### 5.3 Sohbet tuvali

**Başlık** (`--pane-head-h` 64, yan 24, alt kenar `--border`, zemin `--surface`):
- Avatar 36×36 **kare** (yarıçap 8; fotoğraf yoksa `--text` zemin + beyaz baş harf 12/600, 17.74:1).
- Ad 14/600 + hat çipi (aynı satırda, 8 aralık). Hat bağlı değilse çipin yanında durum hapı
  ("QR bekleniyor" vb., §3.7).
- Alt satır 12.5 `--muted`: "Sahip: Uydurma Danışman · Lead: Uydurma Lead 12" (yoksa "Sahip yok",
  "Lead bağlı değil"). Telefon başlıkta **gösterilmez** (çekmecede; ek istek ve görünürlük azalır).
- Sağda (aralık 8): bekleme hapı (varsa); "Ayrıntılar" `secondary md` (panel ikonu,
  `aria-pressed`, `aria-controls` çekmece). Atama seçici **yok** (salt okunur).
- ≤760px: solda geri düğmesi; avatar, bekleme ve alt satır gizlenir (mevcut kural).

**Mesaj alanı** (zemin `--bg`, iç 24, sütun `max-width: var(--thread-max)` ortada):
- Gün çipi: ortada, 22px, yarıçap pill, `--surface` + 1px `--border`, 11.5 `--muted`, üst-alt 12.
- Gelen: `--surface`, 1px `--border`, yarıçap 16 (sol alt 4), iç 10/14, 14/1.5, en çok
  `min(64ch, 80%)`. Saat sağ altta 11 `--muted`.
- Giden: `--bubble-out-bg`, metin `--bubble-out-fg`, kenarlık yok, yarıçap 16 (sağ alt 4). Meta
  `--bubble-out-meta`; teslim işaretleri ✓ / ✓✓, "okundu"/"dinlendi" `--bubble-out-read` 700.
  `title` + `aria-label` mevcut. **Gönderilemedi:** balon aynı, altında balon dışına sağa yaslı
  satır: uyarı ikonu + "Gönderilemedi" 12/600 `--danger` (kum zeminde 6.04:1). (Koyu yeşil üstünde
  kırmızı okunmaz.)
- Medya: görsel en çok 320px yükseklik, yarıçap 10; dosya satırı; "Medya alınamadı" pas.
- **İç not kartı** (plan §Ekranlar, tuvalde): sütunun tam genişliği, `--caution-bg`, 1px
  `--caution-line`, yarıçap 12, iç 12/14. Başlık satırı 11/600 büyük harf `--caution`: kilit ikonu +
  "İç not · Yalnız ekip" (yönetici notunda "Yalnız yönetici") + " · " + yazar; sağda saat. Metin
  13.5 `--text`. Notlar `createdAt` sırasıyla mesajların arasına yerleşir. Veri: mevcut
  `api.notes(chatId)` (yeni uç yok); çekme `NotesSection`'dan tuvale taşınır ya da paylaşılır
  (uygulama ayrıntısı, §10).
- Kopukluk işareti (`gapmark`): tam genişlik, `--warn-bg`, 1px `--warn-line`, yarıçap 8, iç 8/12,
  uyarı ikonu + mevcut metin 12.5 `--warn`, `role=note`.

**Composer** (zemin `--surface`, üst kenar 1px `--border`, iç 12/24/16; içerik sütunu
`--thread-max`, ortada):
- Mod çubuğu (aralık 6): iki sekme hapı "🔒 İç Not `N`" ve "➤ WhatsApp Yanıtı `R`". Etkin not:
  `--caution-bg` zemin, 1px `--caution-strong`, `--caution` metin. Etkin yanıt: `--accent` dolu,
  beyaz. Sağda kapsam metni 12.5/600 ("🔒 Yalnız ekip görür" `--caution` / "➤ Hastaya gider"
  `--accent`) ve yanıt modunda "İzlemeye dön" bağlantısı. Eski 3px renkli üst çizgi **kalkar**.
- Kutu: yarıçap 12, iç 10/14, 2 satır (64px), 14px. Not: `--caution-bg` zemin, 1px
  `--caution-strong` (3.32:1). Yanıt: `--surface`, 1px `--accent-mid` (6.39:1). Odakta 2px
  `--focus`.
- Sağ blok (alta hizalı, aralık 6): not modunda görünürlük seçici ("Ekip görür"/"Yalnız yönetici");
  gönder düğmesi `lg` (not: `note` türü "🔒 Notu kaydet"; yanıt: `primary` "WhatsApp'ta gönder");
  altında sayaç 11 `--muted` "0/2000".
- Yanıt modunda kutunun solunda 36px ikon düğmeleri: ek, ses, hazır yanıt (mevcut).
- İzleme (müdahale yok): kalkan ikonu + "İzleme modu: danışman telefonundan yazar…" 13
  `--text-2` + `secondary` "Müdahale et" (mevcut metin).

**Tuval durumları:**

| Durum | Görünüm |
|---|---|
| Sohbet seçilmedi | Ortada boş durum: karo `inbox`, "Bir sohbet seçin", "Soldaki listeden açın. J ve K ile sohbetler arasında geçebilirsiniz." + iki `kbd` (kısayollar kapalıysa son cümle yok). |
| Yükleniyor | Yalnız sohbetin mesajları için ayrı yükleniyor sinyali varsa: üç iskelet balon (sol 48px, sağ 64px, sol 40px). Sinyal yoksa çizilmez (doğrulanacak §10). |
| Boş sohbet | "Bu sohbette henüz mesaj yok." 12.5 `--muted`, ortada. |
| Hata | Mesajlar alınamazsa sütunun üstünde pas bant + "Yeniden dene". |
| Çevrimdışı | Composer: gönderim düğmeleri devre dışı, kutunun üstünde pas satır "Bağlantı yok; gönderim kapalı." (mevcut `offline` davranışı). Mesajlar eski veriyle kalır. |
| Gönderim kapalı / kapatma anahtarı | Composer'da mevcut "Gönderim kapalı. Yeniden aç" uyarısı; kapatma anahtarı açıksa ayrıca üst bantta kırmızı not (§3.8). |
| Hat kopuk | Başlıkta hat çipinin yanında durum hapı; tuvalin sonunda açık kopukluk işareti (mevcut `gapmark`). |
| Kritik bekleme | Başlıkta dolu kırmızı "⚠ 1 sa+" hapı (tam süre ipucunda). |

### 5.4 Çekmece

- 360px, `--surface`, sol kenar 1px `--border`. ≥1360px'te yan yana (mevcut varsayılan açık);
  1200–1359px'te kullanıcı açarsa yan yana; <1200px'te tuvalin üstüne örtü (`--shadow-md`,
  `drawer-enter`); ≤760px'te tam ekran.
- Başlık 64px (tuval başlığıyla aynı hizada), yan 20/16: segment sekmeler ("Özet", "Kişi ve
  geçmiş"; `role=tablist`, ←/→ ile geçiş, `aria-controls`), sağda 32×32 kapat (`aria-label=
  "Ayrıntıları kapat"`). Seçili sekme sohbet değişince korunur.
- Gövde iç 20, kartlar arası 16, kart iç 16, kart başlığı 13/600 + sağ yuva.
- **Özet:** (1) Zoho Lead kartı: başlık + durum hapı (Bağlı `ok` / Bağlı değil nötr / Hata
  `warn`); Lead adı 14/600 ya da "Henüz bağlı değil" `--muted`; `dl` (iki sütun, `dt` 12.5 `--muted`,
  `dd` 13 `--text`): Sahip, Son mesaj ("10 Ara 14:28 · gelen"), Mesaj sayısı; "Zoho'da aç"
  `secondary sm` tam genişlik; Zoho hatası `--warn-bg` kutu, uyarı ikonu + metin. (2) Etiketler
  (mevcut `TagsSection`, çip biçimi §3.7). (3) Notlar: başlıkta sayı; liste (yazar 12.5/600, saat
  11 `--muted`, metin 13; yönetici notunda "Yalnız yönetici" çipi); altında mevcut yardım metni.
- **Kişi ve geçmiş:** (1) Kişi kartı: ad 14/600, Telefon (tabular; "Numara çözülemedi" mevcut).
  (2) Sahiplik geçmişi: zaman çizgisi, solda 2px `--accent-line`, her kayıt 8px `--accent` nokta +
  sahip 13/600 + aralık ve sayılar 12.5 `--muted` (mevcut veri).
- Durumlar: telefon gelene kadar "…" iskelet (80px); geçmiş boşsa "Kayıt yok."; Zoho bağlı
  değilse kart nötr tonda.

---

## 6. Ekran 2: Takip

### 6.1 Yerleşim (içerik genişliği ≈ 1324 → `--page-max` 1280, ortada)

```
┌ üst çubuk: izgi / Takip ─────────────────────────────────────────────────────────────────┐
│ (kapatma anahtarı açıksa kırmızı bant)                                                  │
│  24                                                                                    │
│ ┌ YANIT BEKLEYEN ──[◷]┐ ┌ 1 SAATİ GEÇEN ──[⚠]┐ ┌ EN UZUN BEKLEME ─[⏱]┐ ┌ BAĞLI HAT ──[☏]┐ │ 88
│ │ 12                  │ │ 3   (kırmızı)       │ │ 2 sa 10 dk          │ │ 6 / 8           │ │
│ └─────────────────────┘ └─────────────────────┘ └─────────────────────┘ └─────────────────┘ │
│  20                                                                                    │
│ ┌ Yanıt bekleyenler (12) ──────────────────────────┐ ┌ Hatlar ───────────────────────┐ │
│ │ En uzun bekleyen önde                             │ │ Hat başına bekleyen           │ │
│ │ KİŞİ      HAT     SAHİP   ZOHO LEAD   BEKLEME   ↗ │ │ HAT     DURUM    BEKL.  EN UZUN│ │
│ │ Uyd. 3   [Hat A]  Uyd. D  Lead 12   (⚠ 2 sa)  Aç │ │ [Hat A] (✓Bağlı)    4  (⚠1 sa)│ │
│ │ …                                                 │ │ [Hat C] (QR bekl.)  2  (⏱20dk)│ │
│ └──────────────────────────────── 2fr ──────────────┘ └──────────── 1fr ───────────────┘ │
│  20                                                                                    │
│ ┌ Kullanıcılar ─────────────────────────────────────────────────────────────────────────┐ │
│ │ Danışman başına bugün                                                                │ │
│ │ KİŞİ   HAT DURUMU   SON GÖRÜLME   BEKLEYEN   EN UZUN   BUGÜN GÖN./ALIN.   İLK YANIT (7G)│ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│  20                                                                                    │
│ ┌ İşletme ──────────────────────────────────────────────────────────────────────────────┐ │
│ │ ┌ Kapatma anahtarı ─ (Kapalı) ─────────┐   ┌ Zoho sahip eşitleme ────────────────────┐ │ │
│ │ │ metin…   [Gönderimi ve Zoho yazımını  │   │ metin…                    [Şimdi eşitle]│ │ │
│ │ │           durdur] (danger)            │   │                                         │ │ │
│ │ └───────────────────────────────────────┘   └─────────────────────────────────────────┘ │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
```

### 6.2 Ayrıntı

- `h1` "Takip" `sr-only`. Sayfa iç 24, bölümler arası 20, içerik `--page-max` ortada.
- **KPI** (4 sütun, aralık 16; ≤1100px 2, ≤560px 1):
  - Yanıt bekleyen: sayı; karo nötr, `clock`.
  - 1 saati geçen: sayı; >0 ise kritik ton (karo + değer `--danger`), 0 ise nötr; `alert`.
  - En uzun bekleme: `waited()` metni ("2 sa 10 dk"); seviye ≥15 dk dikkat, ≥60 dk kritik tonu;
    bekleyen yoksa "—"; `clock`.
  - Bağlı hat: "6" + "/ 8"; hepsi bağlı değilse uyarı tonu; `phone`.
- **Yanıt bekleyenler** (2fr): başlık "Yanıt bekleyenler" + sayaç, açıklama "En uzun bekleyen
  önde". Sütunlar: Kişi (bağlantı 13/600 → sohbet), Hat (çip), Sahip, Zoho Lead ("bağlı değil"
  `--muted`), Bekleme (hap), eylem (`secondary sm` "Aç", ok ikonu; erişilebilir ad "Uydurma Kişi 3
  sohbetini aç"). Sıra mevcut (`waitingChats`).
- **Hatlar** (1fr): başlık "Hatlar", açıklama "Hat başına bekleyen". Sütunlar: Hat (çip; düğme →
  gelen kutusunu o hatla süzer, mevcut), Durum (hap), Bekleyen (sağa yaslı), En uzun (hap/"—").
- ≤1200px'te iki kart alt alta (bekleyenler önce).
- **Kullanıcılar** (tam genişlik): açıklama "Danışman başına bugün". Kişi (avatar 28 + ad),
  Hat durumu (hap), Son görülme, Bekleyen, En uzun bekleme, Bugün gön./alın. ("12 / 30"),
  İlk yanıt (7 g). Sayısal sütunlar sağa yaslı. Veri mevcut `useActivity`.
- **İşletme**: iki iç blok yan yana (≤900px alt alta), her biri başlık 13/600 + durum hapı
  ("Kapalı" nötr / "Açık" kritik, kalkan ikonu) + açıklama 12.5 `--text-2` + düğme. Kapatma
  anahtarı açıkken bu kartın sol kenarı 3px `--danger` ve başlık hapı kritik. Onay penceresi
  mevcut (`window.confirm`).

### 6.3 Durumlar

| Durum | Görünüm |
|---|---|
| Yükleniyor (state yok) | `PageSkeleton` yeni ölçülerle: 4 KPI iskeleti (88px), 2 tablo kartı (başlık 52px + 5 satır × 48px). |
| Hata (state hiç gelmedi + çevrimdışı) | Sayfa ortasında hata durumu: "Takip bilgisi yüklenemedi", "Yeniden dene" (`reload`; bugün iskelet sonsuza kalır — JSX değişikliği, yeni uç yok). |
| Boş: bekleyen yok | Bekleyenler kartında boş durum: onay ikonu, "Yanıt bekleyen sohbet yok", "Yeni gelen mesajlar en uzun bekleyen önde burada listelenir." Düğme yok. |
| Boş: hat yok | Hatlar kartında "Henüz hat yok" + `secondary sm` "Hatlara git". KPI "0 / 0". |
| Kullanıcı bilgisi yok | Kullanıcılar kartında boş durum "Kullanıcı bilgisi yok" (mevcut metin); hata ayırt edilebiliyorsa hata durumu + yeniden dene (doğrulanacak §10). |
| Çevrimdışı | Genel pas bant (mevcut metin); kart içerikleri gri ton (`grayscale(.85)`, metin rengi korunur); İşletme düğmeleri devre dışı. |
| Kritik bekleme | KPI "1 saati geçen" kırmızı; satırlarda dolu kırmızı hap; rail Takip rozeti sayı. |
| Kapatma anahtarı açık | Kırmızı bant + İşletme kartı kritik görünüm (yukarıda). |
| Uzun ad | Hücrede tek satır, en çok 220px, üç nokta, tam ad `title`. |

---

## 7. Ekran 3: Hatlar

### 7.1 Yerleşim

```
┌ üst çubuk: izgi / Hatlar ────────────────────────────────────────────────────────────────┐
│ ┌ BAĞLI HAT ────────[☏]┐ ┌ YANIT BEKLEYEN ───[◷]┐ ┌ YENİ HAT AÇ ──────────────────────────┐ │ 88
│ │ 6 / 8                │ │ 12  en uzun (⚠ 2 sa) │ │ [Kullanıcı seçin        ▾] [+ Hat aç] │ │
│ └──────────────────────┘ └──────────────────────┘ └────────────────────────────────────────┘ │
│  16                                                                                    │
│ ┌ (Tümü 8)(Bağlı 6)(Dikkat 2)          [⌕ Hat veya kullanıcı ara      ] [≣|▦] ┐  araç çubuğu 60
│ └─────────────────────────────────────────────────────────────────────────────┘          │
│  16                                                                                    │
│ ┌ HAT              DURUM          BEKLEYEN     BUGÜN GÖN./ALIN.   SON GÖRÜLME     EYLEM ┐ │
│ │ [Hat A]          (✓ Bağlı)      4 (⚠ 1 sa)        12 / 30        3 dk önce   [İzle][Kes]│ │
│ │ Uydurma Danışman                                                                     │ │
│ │ [Hat C]          (▦ QR bekl.)   2 (⏱ 20 dk)        0 / 4         1 sa önce [İzle][QR ▴]│ │
│ │ ┌────────────── QR satırı (colspan) ────────────────────────────────────────────────┐ │ │
│ │ │ ┌────────┐ 1. Telefonda WhatsApp'ı açın.                                          │ │ │
│ │ │ │  QR    │ 2. Bağlı cihazlar → Cihaz bağla.                                       │ │ │
│ │ │ │ 200px  │ 3. Bu kodu okutun. Kod birkaç saniyede bir yenilenir.                  │ │ │
│ │ │ └────────┘                                                                        │ │ │
│ │ └───────────────────────────────────────────────────────────────────────────────────┘ │ │
│ └──────────────────────────────────────────────────────────────────────────────────────┘ │
│  20                                                                                    │
│ ┌ Entegrasyon: Zoho bağlantısı (mevcut ZohoCard, dilim 6'da Ayarlar'a taşınır) ───────────┐ │
```

### 7.2 Üst kartlar

- 3 sütun (aralık 16; ≤1100px: ilk ikisi yan yana, "Yeni hat aç" alt satırda tam genişlik;
  ≤560px tek sütun).
- Bağlı hat: KPI kartı ("6 / 8"; hepsi bağlı değilse uyarı tonu).
- Yanıt bekleyen: KPI; değerin sağında en uzun bekleme hapı (yoksa yok).
- **Yeni hat aç** (mevcut form): etiket "YENİ HAT AÇ" (KPI etiketi biçimi), altında seçici
  "Hattı olmayan kullanıcı" (`--border-input`, 36px, esnek) + `primary md` "+ Hat aç". Uygun
  kullanıcı yoksa seçici yerine "Tüm kullanıcıların hattı var." 12.5 `--muted` + "Kullanıcılar"
  bağlantısı. Kullanıcı listesi alınamazsa "Kullanıcı listesi alınamadı." `--warn` + "Yeniden dene".

### 7.3 Araç çubuğu ve liste

- Araç çubuğu kartı: iç 12, aralık 12, `flex-wrap`. Sol: durum süzgeci (sekme hapı, `aria-pressed`):
  Tümü / Bağlı (`WORKING`) / Dikkat (diğer hepsi), sayılı. Sağ: arama (en çok 320px; hat adı ve
  kullanıcı adında arar, istemci tarafı) + görünüm segmenti (Tablo `list` / Kart `grid`; ikon +
  `sr-only` ad; tercih `localStorage` `izgi.lines.view`, varsayılan Tablo).
- **Tablo sütunları** (yalnız var olan veri):

| Sütun | Kaynak | Biçim |
|---|---|---|
| Hat | `LineView.name`, kullanıcı adı `users` (`userId`) | çip + altında 12.5 `--muted` kullanıcı adı ("Kullanıcı yok") |
| Durum | `LineView.status` | durum hapı §3.7 |
| Bekleyen | `waitingChats` + `lineSummaries` | sayı (sağa yaslı) + en uzun hap |
| Bugün gön./alın. | `useActivity` (`lineId` eşleşmesi; `sentToday`/`receivedToday`) | "12 / 30" tabular; eşleşme yoksa "—" |
| Günlük gönderim | **yalnız dilim 4a ucu gelirse** | 120px çubuk + "62 / 100"; uç yokken sütun **gösterilmez** |
| Son görülme | `useActivity.lastSeenAt` | "3 dk önce" |
| Eylem | mevcut uçlar | `secondary sm` "İzle" (gelen kutusu ikonu; hattı süzer); etkin değilse `primary sm` "Bağla"; etkinse `danger sm` "Kes" (onaylı); QR bekliyorsa "QR" aç/kapa (`aria-expanded`) |

- **QR satırı:** `SCAN_QR_CODE` olan hatta kendiliğinden açık; tablo genişliğinde, zemin `--bg`, iç
  16; solda 200×200 beyaz karo (1px `--border`, yarıçap 12, iç 8) içinde mevcut QR görseli (5 sn
  yenileme mevcut, `alt` mevcut); sağda numaralı üç adım 13 `--text-2`. Görsel yüklenemezse
  karoda uyarı ikonu + "QR alınamadı" + `secondary sm` "Yeniden dene" (mevcut `connectLine`).
- **Kart görünümü:** ızgara `repeat(auto-fill, minmax(280px, 1fr))`, aralık 16. Kart iç 16, aralık
  12: üstte çip + sağda durum hapı; kullanıcı adı 14/600; meta 12.5 `--text-2` ("4 bekleyen · en
  uzun" + hap; "Bugün 12 gön. / 30 alın."); QR bekliyorsa kart içinde QR (200px) + adımlar; altta
  tam genişlik `secondary` "Sohbetleri izle" + yanında bağla/kes. Üst kenardaki 4px hat rengi
  şeridi **kalkar** (çip kimliği taşır; referans kartlarında şerit yok).
- **Günlük gönderim çubuğu** (4a sonrası): iz `--hover` 8px yarıçap pill, dolgu `--accent-mid`;
  %80 ve üstü `--caution-strong` + saat ikonu; %100 `--danger` + uyarı ikonu + "Sınırda". Genişlik
  CSP gereği `style=` ile değil: SVG `width` özniteliği ya da `.bar--w-0…100` (5'erli) sınıfları
  (plan riski; dilim 4'te prototip). Sayı metni her zaman yanında; "kota" sözcüğü yok.

### 7.4 Durumlar

| Durum | Görünüm |
|---|---|
| Yükleniyor | 3 KPI iskeleti + araç çubuğu iskeleti (60px) + 6 tablo satırı iskeleti (56px). |
| Boş: hat yok | Tablo kartında boş durum: ikon telefon, "Henüz hat yok", "Her danışmana bir hat açılır; bağlantı QR ile kurulur.", düğme "Hat aç" (yukarıdaki seçiciye odak taşır). |
| Boş: süzgeç/arama | "Bu süzgeçle hat yok" + "Süzgeci temizle". |
| İşlem hatası | Araç çubuğunun altında pas uyarı satırı (`role=alert`): "İşlem yapılamadı." + kapat düğmesi (mevcut not, yeni yer). |
| Çevrimdışı | Genel bant; eylem düğmeleri devre dışı (`title="Bağlantı yok"`); satırlar gri ton. |
| Hat kopuk / başarısız | Pas durum hapı; rail Hatlar rozeti; üst çubuk hat hapı uyarı tonu. |
| QR bekleniyor | Amber hap + açık QR satırı. |
| QR süresi doldu | QR görseli yenilemeyle değişir; sunucunun süre dolunca hangi durumu döndürdüğü **doğrulanacak** (STOPPED/FAILED?). O durumda pas hap + "Bağla" yeniden görünür. |
| Zoho bağlı değil | Entegrasyon kartı pas sol kenar (3px) + mevcut metin ve "Zoho'ya bağlan". |
| Kritik bekleme | Bekleyen hücresinde dolu kırmızı hap. |

---

## 8. Duyarlı davranış

| Genişlik | Kabuk | Gelen kutusu | Takip / Hatlar |
|---|---|---|---|
| ≥1360 | rail tercih (68/224) | liste + tuval + çekmece yan yana | 4 / 3 sütun KPI |
| 1200–1359 | aynı | çekmece varsayılan kapalı; açılırsa yan yana | aynı |
| 761–1199 | aynı; arama 240px | çekmece örtü | KPI 2 sütun; Takip iki kart alt alta |
| ≤760 | rail 56 daralmış, genişlet gizli; üst çubukta konum kökü, arama metni ve hap metinleri gizli (ekran okuyucuda kalır) | tek sütun: liste **ya da** sohbet; geri düğmesi; çekmece tam ekran; composer kutusu tam genişlik, düğmeler altta | iç 12; KPI tek sütun; Hatlar zorunlu kart görünümü (segment gizli); tablolar kart içinde yatay kayar |
| ≤420 | — | "Bana" kısaltması; hat çipi yalnız renk noktasına iner (mevcut) | — |

Yakınlaştırma %200: 1440px'te etkin genişlik 720 → ≤760 kuralları devreye girer; tek sütun akış.

---

## 9. Kontrast (WCAG 2.x göreli parlaklık, hesaplandı)

Eşik: metin ≥ 4.5, bileşen/grafik/odak ≥ 3. Saydam renkler zemine karıştırılmış değerle.

| Çift | Ön | Zemin | Oran | Eşik |
|---|---|---|---|---|
| Rail metni / rail | `#c9d3cd` | `#0e1512` | 12.06 | 4.5 ✓ |
| Rail soluk (rol) / rail | `#8fa39a` | `#0e1512` | 6.94 | 4.5 ✓ |
| Etkin hap metni (beyaz) / etkin hap | `#ffffff` | `#2b7a50` | 5.25 | 4.5 ✓ |
| Etkin hap / rail (durum göstergesi) | `#2b7a50` | `#0e1512` | 3.53 | 3 ✓ |
| (eski) etkin zemin / rail | `#1f3a2d` | `#0e1512` | 1.50 | 3 ✗ (değişim gerekçesi) |
| Odak halkası mint / rail | `#95d5b2` | `#0e1512` | 10.96 | 3 ✓ |
| Odak halkası mint / etkin hap | `#95d5b2` | `#2b7a50` | 3.11 | 3 ✓ |
| Marka karosu / rail | `#95d5b2` | `#0e1512` | 10.96 | 3 ✓ |
| İşaret / marka karosu | `#0e1512` | `#95d5b2` | 10.96 | 3 ✓ |
| Rail nötr rozet metni / rozet | `#c9d3cd` | `#262c2a` | 9.27 | 4.5 ✓ |
| Etkin hapta rozet metni / rozet | `#ffffff` | `#226240` | 7.27 | 4.5 ✓ |
| Bekleyen rozeti / amber | `#0e1512` | `#f2c46d` | 11.36 | 4.5 ✓ |
| Hat uyarı rozeti / pas açık | `#0e1512` | `#f4c7b8` | 12.08 | 4.5 ✓ |
| `--muted` (yeni) / beyaz | `#5b6270` | `#ffffff` | 6.13 | 4.5 ✓ |
| `--muted` (yeni) / kum | `#5b6270` | `#f8f7f4` | 5.72 | 4.5 ✓ |
| `--muted` (yeni) / hover | `#5b6270` | `#efece6` | 5.20 | 4.5 ✓ (eski 4.10 ✗) |
| `--muted` (yeni) / seçili satır | `#5b6270` | `#e6f0ec` | 5.27 | 4.5 ✓ (eski 4.15 ✗) |
| `--muted` (yeni) / not zemini | `#5b6270` | `#fdf4dc` | 5.59 | 4.5 ✓ |
| `--muted` (yeni) / bilgi zemini | `#5b6270` | `#e8f0f9` | 5.33 | 4.5 ✓ |
| `--text` / beyaz | `#111827` | `#ffffff` | 17.74 | 4.5 ✓ |
| `--text-2` / beyaz | `#374151` | `#ffffff` | 10.31 | 4.5 ✓ |
| Etkin sekme hapı metni / `--accent` | `#ffffff` | `#1b4332` | 11.08 | 4.5 ✓ |
| Etkin sekmede sayı | `#d1d9d6` | `#1b4332` | 7.71 | 4.5 ✓ |
| Etkin sekme / beyaz (durum) | `#1b4332` | `#ffffff` | 11.08 | 3 ✓ |
| Giden balon metni | `#ffffff` | `#1b4332` | 11.08 | 4.5 ✓ |
| Giden balon meta | `#b7d4c7` | `#1b4332` | 6.99 | 4.5 ✓ |
| "Okundu" işareti | `#95d5b2` | `#1b4332` | 6.56 | 4.5 ✓ |
| "Gönderilemedi" / kum | `#b91c1c` | `#f8f7f4` | 6.04 | 4.5 ✓ |
| İç not başlığı / not zemini | `#7a4b00` | `#fdf4dc` | 6.76 | 4.5 ✓ |
| İç not metni / not zemini | `#111827` | `#fdf4dc` | 16.18 | 4.5 ✓ |
| Not kutusu kenarı / not zemini | `#b7791f` | `#fdf4dc` | 3.32 | 3 ✓ |
| Not kutusu kenarı / beyaz | `#b7791f` | `#ffffff` | 3.64 | 3 ✓ |
| "Notu kaydet" (beyaz) / dolu amber | `#ffffff` | `#7a4b00` | 7.41 | 4.5 ✓ |
| Yanıt kutusu kenarı / beyaz | `#2d6a4f` | `#ffffff` | 6.39 | 3 ✓ |
| Girdi kenarı `--border-input` / beyaz | `#8f8b80` | `#ffffff` | 3.40 | 3 ✓ |
| Girdi kenarı / kum | `#8f8b80` | `#f8f7f4` | 3.18 | 3 ✓ |
| (bilgi) `--border` / beyaz | `#e4e1d8` | `#ffffff` | 1.31 | süs |
| Bilgi çipi | `#1d4e89` | `#e8f0f9` | 7.30 | 4.5 ✓ |
| Dikkat hapı | `#7a4b00` | `#fdf4dc` | 6.76 | 4.5 ✓ |
| Kritik hap (beyaz) / kırmızı | `#ffffff` | `#b91c1c` | 6.47 | 4.5 ✓ |
| Uyarı hapı / pas zemin | `#9a3412` | `#fdf0ec` | 6.56 | 4.5 ✓ |
| Bağlı hapı / açık yeşil | `#1b4332` | `#e6f0ec` | 9.52 | 4.5 ✓ |
| Nötr hap / hover | `#374151` | `#efece6` | 8.74 | 4.5 ✓ |
| KPI kritik ikon / karo | `#b91c1c` | `#fef2f2` | 5.91 | 3 ✓ |
| Hat çipi en düşük (`tone-5`) | `#0f6674` | `#e3f2f4` | 5.76 | 4.5 ✓ |
| Hat çipleri diğerleri (`tone-0…7`) | — | — | 5.91–9.52 | 4.5 ✓ |
| Kare avatar baş harf / koyu | `#ffffff` | `#111827` | 17.74 | 4.5 ✓ |
| Çubuk dolgu / iz | `#2d6a4f` | `#efece6` | 5.42 | 3 ✓ |
| Çubuk dikkat / iz | `#b7791f` | `#efece6` | 3.09 | 3 ✓ (sınırda; ikon + sayı da var) |
| Çubuk kritik / iz | `#b91c1c` | `#efece6` | 5.49 | 3 ✓ |
| Odak halkası `--focus` / kum | `#1b4332` | `#f8f7f4` | 10.34 | 3 ✓ |

---

## 10. Onay gerekenler ve doğrulanacaklar

**Ürün sahibi onayı gerekir:**
1. Etkin rail öğesinin dolu yeşil hap (`#2B7A50`) olması, mint şeridin kalkması (§2).
2. Liste satırının avatarsız ve 104px olması (ekrana sığan satır ~12'den ~7'ye iner); "Sıkı"
   (86px) seçeneğinin eklenmesi.
3. Liste başlığındaki seçicilerin "Süzgeç" penceresine taşınması.
4. Giden balonun dolu koyu yeşil olması.
5. İç notların tuvalde de gösterilmesi (planda var; çekmece listesi de kalır → iki yerde görünür).
6. Takip'te tablo sırasının değişmesi (bekleyenler en üstte).
7. Hatlar'da Zoho kartının sayfa sonuna inmesi.
8. Sayfalarda görünür başlığın kalkması (başlık üst çubuktaki konum olur).
9. **Dilim 4a** salt okunur gönderim sayacı ucu (plan): yeni uç olduğu için faz kapısı/onay; uç
   yokken "Günlük gönderim" sütunu gizli kalır.

**Doğrulanacak (uygulamadan önce, kodla):**
- `use-live-state` seçili sohbetin mesajları için ayrı yükleniyor sinyali veriyor mu (tuval
  iskeleti buna bağlı).
- `useActivity` hata ile "boş"u ayırt ediyor mu (Kullanıcılar kartı hata durumu).
- `UserActivityView.sentToday` hattın panelden gönderimini mi, telefon dahil tüm gideni mi sayıyor
  (4a çubuğuyla karıştırılmamalı; sütun adı "Bugün gön./alın." bunun için).
- QR süresi dolunca WAHA/sunucunun döndürdüğü durum (`STOPPED`? `FAILED`?).
- `-webkit-line-clamp` ve `content-visibility` hedef tarayıcılarda (Chromium tabanlı + Firefox
  güncel) sorunsuz; sabit 104px satır bu yüzden seçildi.

---

## 11. ADR-017 değişiklik önerisi (henüz yazılmadı)

Onaydan sonra ADR-017'ye "Aşama 1 revizyonu" bölümü olarak eklenmesi önerilir:

- **Karar:** (a) Etkin rail öğesi dolu hap `--rail-active-bg: #2B7A50`; `--rail-indicator` kalkar;
  rail 68/224px; marka karosu `--rail-brand-*`. (b) Yarıçap ölçeği 6/8/12/16 + pill; yazı ölçeğine
  `--fs-ui` 13px, `--fs-2xl` 24px. (c) `--muted` = `#5B6270`; yeni anlamsal belirteçler
  `--border-input`, `--info-bg`, `--caution-solid`, `--on-caution`, `--bubble-out-*`,
  `--shadow-xs/md/lg`; yerleşim belirteçleri `--pane-head-h`, `--list-w`, `--drawer-w`,
  `--thread-max`, `--page-max`. (d) Liste satırı `--chatrow-h` 104px (sıkı 86px). (e) Mono yazı
  tipi yalnız `kbd`/teknik kimlik; sayılar sistem yazı tipi + tabular rakam. (f) Kartlar gölgesiz;
  gölge yalnız yüzen katmanda. (g) Rozet/çip sistemi üç biçim (çip, durum hapı, sayaç) ve hat
  durumu → ton/ikon eşlemesi (§3.7).
- **Neden:** ürün sahibinin referans yakınlığı istemi (yerleşim, etkin öğe, kart/tablo dili);
  eski etkin zemin 1.50:1 ile WCAG 1.4.11 altındaydı; `--muted` hover/seçili zeminde AA altındaydı;
  sabit satır yüksekliği J/K ve `content-visibility` için gerekli.
- **Alternatifler:** (1) Mint şeridi koruyup zemini koyulaştırmak: referansa benzemez, şerit tek
  başına durum taşır. (2) Referansın mavi-siyah rail ve mavi vurgusu: İZGİ kimliği ve plan kararı
  (mavi yok) nedeniyle reddedildi. (3) Avatarlı 60px satırı korumak: yoğunluk iyi, referans
  benzerliği zayıf; "Sıkı" seçeneği ara yol. (4) Mono sayılar: işletim sistemine göre tutarsız.
- **Riskler:** daha az satır görünür (yönetici iş yükü); `--muted` koyulaşması hiyerarşiyi biraz
  daraltır (`--text-2` ile fark 10.31 → 6.13); yarıçap değişimi tüm bileşenlerde görsel fark yaratır
  (eşdeğerlik ölçümü artık "görsel fark 0" olamaz, ekran görüntüsüyle elle kontrol); tuvalde notlar
  ek istek/abonelik paylaşımı gerektirir; çubuk genişliğinin CSP uyumlu çizimi (dilim 4 prototipi).

---

## 12. Aşama 2'de etkilenecek dosyalar (bilgi; bu turda dokunulmadı)

`styles/tokens.css`, `styles/shell.css`, `styles/ui.css`, `styles/page.css`, `styles/base.css`
(kart/başlık), `styles/responsive.css`, `components/shell/{Rail,TopBar,overlay.css,PageBoundary}`,
`components/inbox/{inbox.css,ChatList,Conversation,thread.css,MessageItem,composer.css,Composer,
DetailsPanel,details.css,notes.css,NotesSection}`, `components/follow/{FollowPage,OpsPanel}`,
`components/lines/{LinesPage,lines.css}`, `components/ui/{Badge,EmptyState,Skeleton,Icon}`,
`App.tsx` (kapatma bandı, hata durumu). `services/api.ts` ve `domain/` iş kuralları değişmez;
yeni saf yardımcılar (ör. hat durumu → ton/ikon, süzgeç sayısı) `domain/` altında testli eklenir.
