# İZGİ paneli yeniden tasarım planı (Vesta OS referanslı)

## Context
`feat/mvp-tam-donanim` (PR #40) ile panel işlevsel olarak tamamlandı; şimdi görsel/etkileşim katmanı yenilenecek. Referans: `vesta_os_kurumsal_whatsapp_komuta_merkezi.tsx` (yalnız yerleşim ve his; kopyalanmaz). Dört uzman bakışı (UX, UI, grafik, ön yüz) birleştirildi. Tasarımı uygulayacak kişi/model ayrı olabilir; bu plan brief niteliğindedir. Mevcut brief `docs/devir/tasarim-brief.md` bu planla güncellenir.

## Kullanıcı kararları (kesin)
- Alınacak Vesta öğeleri: ⌘K hızlı geçiş + J/K; hat filosu tablo/kart + günlük hacim çubuğu; kalıcı Not/Yanıt mod çubuğu; Kanban ve analitik **yalnız taslak** (kodlanmaz).
- İstenen ekranlar: kullanıcı sayfası, navigasyon, animasyon ve hız, chat sayfası, ayarlar sayfası, gelişmiş raporlama + KPI sayfaları.
- Görsel yön: **koyu yan menü + açık içerik, yeşil vurgu** (İZGİ markası). Açık tema, sistem yazı tipi (CSP'ye dokunulmaz).
- Alınmayanlar: Tailwind, mavi vurgu, sahte SOC2/ISO, HubSpot, "50+ hat" metinleri, uydurma numaralar (kural 1).

## Mevcut durum (kısa)
`apps/web`: tek `styles.css` (1399 satır), :root belirteçleri var, boşluk belirteci yok, 8 hat tonu + 6 etiket rengi, 33 satır içi SVG ikon, 2 medya sorgusu (1200/760), DOM testi yok (vitest kökte, yalnız `apps/*/src/**/*.test.ts`), bundle 278 kB (85 kB gzip), hash rotaları. Veri: bkz. `apps/sandbox/src/api-types.ts`. **Veri yok:** pipeline aşaması, AI özet, çeviri, otomasyon, departman, müşteri e-posta/konum, kota alanı, sohbet atama yazma ucu, geçmiş zaman serisi.

## Tasarım dili
| Belirteç | Değer |
|---|---|
| Rail | `--rail-bg #0E1512`, metin `#C9D3CD`, aktif `#1F3A2D` + sol 3px yeşil |
| Vurgu | `#1B4332` (700), `#2D6A4F` (500 hover/grafik), `#E6F0EC` (100) |
| Nötr | mevcut krem/beyaz/kenarlık/metin korunur; anlam: warn `#9A3412`, danger `#B91C1C`, info `#1D4E89` |
| Boşluk | 4px ölçeği (4…48); yarıçap 6/10/14; z-index ölçeği |
| Hareket | 120/200/240 ms, `cubic-bezier(0.16,1,0.3,1)`, yalnız transform+opacity |
| Tipografi | sistem yazı tipi, `tabular-nums`, ölçek 11/12.5/14/16/20/28, mono yalnız ID/hat kodu |
| İkon | mevcut `Icon.tsx` kuralı (stroke 1.7); yeni: klavye, grafik, saat, QR vb. |
| Mark | satır içi tek renk SVG (öneri: "İ"den türeyen mesaj balonu); final çizim insana sorulur |
| Veri görselleştirme | CSS/SVG, bağımlılıksız; doğrudan etiket + "Tablo olarak göster"; `dataviz` doğrulayıcısı |

Rozet sistemi: ikon + metin + renk birlikte (bekleme ≥15 dk amber/saat, ≥60 dk kırmızı/uyarı; hat durumları WORKING/SCAN_QR_CODE/STARTING/STOPPED/FAILED ayrı ikon+metin). Eşikler tek yerde (`wait-levels.ts` kaynaklı).

## Bilgi mimarisi ve navigasyon
- Yönetici rail: Gelen kutusu, Takip, Hatlar, Kullanıcılar, Raporlar, Ayarlar. Danışman: Hattım, Ayarlar.
- Rotalar: `#/inbox/:id`, `#/follow`, `#/lines`, `#/users`, `#/reports`, `#/settings`.
- Üst çubuk 48px: breadcrumb, ⌘K düğmesi, "x/y hat çevrimiçi", canlı/kopuk rozeti, `?`.
- ⌘K paleti: sohbet/hat/kullanıcı/sayfa/eylem (state üzerinden istemci araması, yeni uç yok; Türkçe `İ/ı`). J/K, Enter, `N` not, `R` yanıt, `/` hazır yanıt, `G`+harf sayfa geçişi, `?` yardım; tek tuş kısayolları kapatılabilir (WCAG 2.1.4).
- Her liste/ekran için yükleniyor (iskelet, sabit yükseklik) / boş (neden+sonraki adım) / hata (`role=alert`, yeniden dene) / bağlantı kopuk durumları.

## Ekranlar (özet)
- **Giriş:** bölünmüş yerleşim, koyu sol panel + mark + tek cümle; sahte iddia yok.
- **Gelen kutusu/Sohbet:** liste (arama, sekmeler, rozetler, hat pili, listbox klavye, `aria-selected` gerçek), tuval (başlık, gün çipleri, kopukluk işareti, ekip notu amber kart "Yalnız ekip/Yalnız yönetici"), çekmece (Zoho kartı, sahip geçmişi, etiket, notlar; AI/pipeline/e-posta **çizilmez**). "Bana atanan/Atanmamış" `owner`'dan türetilir; atama salt okunur.
- **Composer:** kalıcı mod çubuğu: **İç Not (varsayılan)** — kilit + "Yalnız ekip görür" + amber + "Notu kaydet"; **WhatsApp Yanıtı** — "Hastaya gider" + yeşil çerçeve + "WhatsApp'ta gönder". Sohbet değişince Not'a döner; modun kendi taslağı (öneri); `aria-live` duyuru; mevcut "Müdahale et" adımı korunur. Hazır yanıt/ses/dosya yalnız Yanıt modunda; kalan gönderim sınırı görünür.
- **Takip:** 4 stat kartı, hat/kullanıcı/bekleyen tabloları, kapatma anahtarı onaylı.
- **Hatlar:** tablo/kart geçişi (tercih localStorage), durum çipleri, 3 KPI, **günlük gönderim çubuğu** ("Bugün 62 / 100 gönderim"; "kota" kelimesi yok). Kaynak: yeni salt okunur uç (`sender.ts` `LIMITS`+sayaçlar) — tek doğruluk kaynağı.
- **Kullanıcılar:** zengin tablo (son giriş/görülme, açık/bekleyen, en uzun bekleme, bugün gönderilen/alınan, ort. ilk yanıt), eylemler mevcut uçlarla.
- **Ayarlar:** parola, Zoho bağlantısı, hazır yanıtlar CRUD, etiketler CRUD, kapatma anahtarı, **salt okunur** bilgiler (sahip eşitleme, 15/60 dk eşikleri, gönderim sınırları), kısayol yardımı. Eşikleri düzenlenebilir yapmak kapsam dışı.
- **Raporlar/KPI:** mevcut veriyle: bekleme dağılımı (<15/15–60/60+), hat başına bekleyen/okunmamış, kullanıcı kıyası (bugün), ort. ilk yanıt (7 gün). Yeni uçla (yalnız sayım, mesaj metni okunmaz): günlük mesaj hacmi 7/30 gün (`/api/reports/volume`), ilk yanıt dağılımı (`/api/reports/first-response`). `COUNT … GROUP BY` ile hesaplanır; **migration beklenmiyor** (gerekirse insan onayı). Yönetici dışına 403. SLA uyum yüzdesi ve haftalık trend: geçmiş veri olmadığı için **kapsam dışı**.
- **Danışman MyLine:** A1 gereği içerik ucu açılmaz; hat durumu + bekleme özeti + notlar; ne gösterileceği `MyLine.tsx` ve uçlara göre doğrulanır.
- **Gelecek taslakları** (`docs/design/`, kodlanmaz): Kanban (klavye alternatifi, WCAG 2.5.7), gelişmiş analitik; sahte sayı yok ("—").

## Hareket ve hız
Geçişler 200–240 ms transform/opacity; `prefers-reduced-motion` tüm animasyon ve iskelet nabzını kapatır. İskelet: liste/tablo/rapor. Optimistik güncelleme yalnız etiket/hazır yanıt; WhatsApp gönderimi **optimistik değil** (`delivery` durumu). SSE sonrası: satır `memo`, gizli sekmede yoklama yavaşlatma. Sanallaştırma gereksiz; ChatList 500 sohbeti aşarsa ölçüp ayrı dilim (öncesi `content-visibility:auto`). Rota başına `React.lazy` (Inbox+Login ana pakette); hedef: ana paket gzip ≤ bugünkü 85 kB, ek chunk'lar toplamı ≤ 15 kB gzip. Ölçüm: Chrome Performance (J/K ile 50 satır, çekmece), Lighthouse, build boyut tablosu PR'da.

## CSS ve kod yapısı
`styles.css` mekanik bölünür (sınıf adları değişmez): `styles/{tokens,base,shell,ui}.css`; bileşen CSS'i `inbox/{inbox,composer,details}.css`, `follow/`, `lines/`, `users/`, `reports/`, `settings/`. Yeni bileşenler: `shell/{TopBar,CommandPalette,ShortcutHelp,Toast}`, `ui/{Badge,Skeleton,Tabs,Segmented,BarRow,Sparkline}`, `reports/*`, `settings/*`. Mantık saf `domain/` fonksiyonları + `.test.ts` (DOM testi eklenmez): `shortcuts`, `palette`, `composer-mode`, `reports`, `quota`. **CSP riski:** dinamik çubuk genişliği için `style=` yok → SVG `width` özniteliği veya sınıf ölçeği (`.bar--w-0…100`); dilim 4'te prototiplenir.

## Uygulama dilimleri (her biri ayrı PR; inceleme Codex+opencode PR'a yazılmadan birleşmez)
| # | Dilim | Backend |
|---|---|---|
| 1 | Belirteçler + koyu rail + TopBar + mark + styles.css bölme (görsel fark 0, davranış aynı) | — |
| 2 | Gelen kutusu listesi, rozetler, listbox klavye, J/K, durum üçlüleri — **uygulandı** (`feat/tasarim-2-liste`, inceleme bekliyor; notlar `docs/devir/tasarim-dilim2-notlar.md`) | — |
| 3 | Composer mod çubuğu + ⌘K paleti + kısayol yardımı | — |
| 4 | Hatlar tablo/kart + günlük gönderim çubuğu | **4a:** salt okunur kota ucu (önce) |
| 5 | Takip + Kullanıcılar sayfası | — |
| 6 | Ayarlar | — (mevcut uçlar) |
| 7 | Raporlar + grafikler | **7a:** `/api/reports/*` (önce) |
| 8 | Cila: a11y, reduced-motion, performans, MyLine, kısayol ayarı | — |

Dilim 1 diğerlerinin önkoşulu. Bu ortamda kod yazmak yerine uygulama yapılacaksa: dilim 1'den başlanır, her dilim sonunda typecheck/eslint/prettier/vitest/build + elle kontrol.

## Kural ve belge uyumu
Kural 1 (sahte veri), CSP (`default-src 'none'`, satır içi stil/betik/data:/dış font yok), K36 (çift inceleme), kapsam: rapor uçları kullanıcı isteğiyle eklendi (K39 olarak karar kaydına). ADR-012 güncellenir; **ADR-017** tasarım sistemi + rapor uçları/veri saklama (ADR-018 gerekebilir). Mevcut brief güncellenir: `docs/devir/tasarim-brief.md` (kopya sayılmaz).

## Riskler / açık noktalar
Çubuk genişliği ve CSP; danışman MyLine içeriği (A1); "Bana atanan" Zoho sahibi eşleşmesine bağlı; tek tuşlu kısayol–ekran okuyucu çakışması; styles bölme görsel gerileme riski; ⌘/Ctrl etiketi; mark/logo çizimi kime ait; mod taslağı (iki ayrı taslak önerilir).

## Doğrulama (her PR)
`npx --yes pnpm@12.25.1 typecheck`, `exec eslint apps packages`, `exec prettier --check apps docs`, `test`, `--filter @izgi/web build`; build boyut tablosu; tarayıcıda elle: giriş, iki rol, boş/hata/yükleniyor, SSE kopması, 1200/760px, tam klavye akışı (Tab, J/K, ⌘K, Esc), Not→Yanıt geçişi, reduced-motion, %200 yakınlaştırma; Lighthouse a11y ≥ 95 + axe; kontrast tablosu (metin ≥4.5, bileşen/grafik ≥3); konsolda CSP ihlali 0.
