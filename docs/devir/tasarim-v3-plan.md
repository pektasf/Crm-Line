# İZGİ paneli tasarım v3 planı (nötr yüzey, indigo vurgu, beyaz rail)

Durum: PLAN (2026-12-11), kod yazılmadı. Hazırlayan: architect ajanı. Uygulama, aşağıdaki §E sorularına ürün sahibi yanıt verdikten ve §F'deki karar kaydı/ADR onaylandıktan sonra başlar.

**Kapsam yalnız görünümdür.** Sunucu (`apps/sandbox`), `services/api.ts`, SSE (`/api/events`), veritabanı/migration ve `domain/` iş kuralları değişmez. `domain/` altına yalnız saf, testli görünüm hesabı eklenebilir (sözleşme §0.2). Yeni bağımlılık yok: Tailwind ve lucide-react kullanılmaz (K39, ADR-012, ADR-017); ikonlar `components/ui/Icon.tsx` içindeki satır içi SVG'dir. Sahte veri yok.

**Referans:** `vesta_os_kurumsal_oklu_whatsapp_y_netim_platformu.tsx` (depo kökü, izlenmeyen dosya). Yalnız görsel yapı ve sınıf değerleri alınır; içindeki kişi, numara, tutar ve metinler kullanılmaz.

**Önemli uyum notu:** K37 ("sıcak zemin, koyu yeşil"), K39 ("koyu yan menü + açık içerik + yeşil vurgu") ve `docs/devir/tasarim-plani.md` ("mavi vurgu alınmaz") bu tasarımla çelişir. Bunlar ürün sahibi kararlarıdır; v3 kodu, yeni bir karar kaydı (öneri K46) ve ADR (öneri ADR-022) onaylanmadan birleştirilmez (§F, §E-S1).

Kaynaklar: ADR-012, ADR-017 (tüm revizyonlar), ADR-021, `docs/design/tasarim-dili-v2.md`, `docs/design/tasarim-sozlesmesi.md`, `docs/devir/tasarim-plani.md`, K38–K45.

---

## A. Referans eşleme tablosu

Durum: **var** (mevcut bileşen yalnız yeniden biçimlenir) · **uyarlanır** (yapı değişir, veri/uç aynı) · **yok** (gösterilmez; neden yazılı).

### A.1 Kabuk

| Referans öğesi | Mevcut karşılık | Durum | Not / neden |
| --- | --- | --- | --- |
| Sol ray 232/64px, beyaz, sağ kenar çizgisi | `components/shell/Rail.tsx`, `styles/shell.css` (koyu, 224/68) | uyarlanır | Renk ve ölçü belirteçte; ≤760px 56px kalır; `izgi.rail.open` tercihi aynen |
| Marka satırı + daralt düğmesi (52px) | `Rail` `rail__brand`, `rail__toggle` | uyarlanır | Mevcut işaret (`Mark`) kalır (sözleşme §9-8). "50+ HAT" rozeti **yok** (tasarım planı: "50+ hat metinleri alınmaz") |
| Hat seçici kartı ("Tüm hatlar (N)" / tek hat, çevrimiçi sayısı) | `components/inbox/LinePicker.tsx` (liste başında) | uyarlanır | Seçici raya taşınır; durum yukarı alınır (§D). Yalnız yönetici (ADR-021: danışmanda hat süzgeci yok) |
| Hat seçici açılır listesi, "⌘K Ara" bağlantısı | `LinePicker` paneli + `CommandPalette` | uyarlanır | Arama kutusu mevcut; "⌘K ile ara" bağlantısı paleti açar |
| "Operasyon ve yönetim" gezinme öğeleri | `components/shell/nav.ts` `NAV` | var | Bölümler aynen: Gelen kutusu, Takip, Hatlar, Kullanıcılar, Raporlar, Ayarlar (danışmanda Gelen kutusu, Hattım) |
| Öğe rozetleri (okunmamış, uyarı) | `Rail` `BADGE`, `domain/shell.ts` `railBadges` | var | Mono 11px; ton: nötr / amber (bekleyen) / uyarı (hat) |
| Öğede kısayol rakamı (1–6) | `domain/shortcuts.ts` (G + harf) | **yok** | Rakam kısayolu eklenmez; tek tuş çakışması ve WCAG 2.1.4. Mevcut G+harf korunur |
| Fırsat Panosu (Pipeline) | — | **yok** | Sunucuda aşama verisi ve uç yok (`apps/sandbox/src` içinde stage/pipeline yok); K37'de ertelendi |
| Kişiler ve CRM | — | **yok** | Kişi dizini ucu yok; e-posta/şehir/şirket alanı yok |
| Otomasyonlar | — | **yok** | Uç yok; K37'de ertelendi |
| "Ajan ve Design System" ekranı | — | **yok** | Geliştirici içeriği; ürün ekranı değil |
| Alt kullanıcı bloğu | `Rail` `rail__foot` | var | Ad, rol, çıkış düğmesi aynen |
| Üst çubuk 52px, ekmek kırıntısı | `components/shell/TopBar.tsx` `crumbs` | uyarlanır | izgi › bölüm › [hat çipi ×] › kişi adı (§D) |
| ⌘K arama düğmesi | `TopBar` `topbar__search` + `CommandPalette` | var | Yalnız yerleşim sağa alınır; palet davranışı aynı |
| "Yeni hat bağla (QR)" düğmesi | `LinesPage` "Hat aç" formu + QR satırı | uyarlanır | Modal **yok**; düğme `#/lines` sayfasına götürüp "Hat aç" alanına odaklar (§C dilim 2a). Yalnız yönetici. Sorulacak: §E-S10 |
| QR modalı (ad gir, QR okut) | `LinesPage` QR satırı | **yok** (modal olarak) | Hat açma kullanıcı seçimi ister (`createLine(userId)`, K45); QR mevcut satırda kalır |
| Toast bildirimi | `PageNotices`, `FormStatus` | **yok** | ADR-017: toast reddedildi (zaman aşımı erişilebilir değil) |
| softFade animasyonu | `view-enter`, `pop-enter`, `--ease-out` | uyarlanır | Eski `cubic-bezier(0.16,1,0.3,1)` eğrisi test ile yasak; mevcut belirteçler kullanılır |
| İnce kaydırma çubuğu (5px, zinc-200) | `styles/base.css` | uyarlanır | `scrollbar-width: thin` + `scrollbar-color` belirteçle; `.page` `scrollbar-gutter: stable` korunur |
| Canlı/kopuk göstergesi | `TopBar` `pill--live/--warn` | var | Nokta emerald/rose + metin; renk tek başına anlam taşımaz |
| Hat sağlığı "x/y bağlı" | `TopBar` `lineHealth` | uyarlanır | Yöneticide ray seçicisinin alt satırına taşınır; danışmanda ve ≤760px üst çubukta kalır |

### A.2 Gelen kutusu

| Referans öğesi | Mevcut karşılık | Durum | Not / neden |
| --- | --- | --- | --- |
| Sol liste 330px, #FAFAFA | `ChatList.tsx`, `inbox.css` (`--list-w` 360) | uyarlanır | `--list-w` 330, zemin `--surface-2` |
| Arama kutusu | `ChatList` `.search` | var | Yer tutucu mevcut metin kalır ("Ad, numara, Lead veya mesaj ara"); şirket verisi yok |
| [Tümü \| Okunmamış \| SLA Uyarısı] hapları | `domain/inbox.ts` `TABS` (Tümü, Bana atanan, Atanmamış, Okunmamış) + durum süzgeci "Yanıt bekliyor" | uyarlanır | "SLA uyarısı" = bekleme ≥15 dk (`wait-levels.ts` `WARN_MINUTES`, K38); referanstaki 30 dk yeni iş kuralı olur, **alınmaz**. Sekme seti değişimi soru: §E-S3 |
| "N sohbet" sayacı (mono) | `visible.length` (aria-label'da) | uyarlanır | Görünür sayaç eklenir |
| Seçili satırda sol 3px indigo şerit, beyaz zemin | `.chatrow--selected` (`--chatrow-selected`) | uyarlanır | `::before` şerit; `aria-selected` aynen |
| Okunmamış noktası + kalın ad | `.chatrow--unread` + `Badge accent` sayaç | var | Sayaç verisi korunur (renk + sayı) |
| Satırda hat kodu + temsilci adı | `linepill` (hat adı, `line-tone-*`) | uyarlanır | Hat "kodu" verisi yok (`LineView`: id, name, userId, status); hat adı yazılır, ton noktası korunur (§E-S14) |
| "N dk bekliyor" rozeti | `<Wait compact />` | var | Eşikler 15/60 dk (K38), amber/kırmızı; referansın ≥30 dk rose kuralı alınmaz |
| Satırda iki satır önizleme | Sıkı (1 satır) / Rahat (2 satır), `izgi.list.density` | var | Yoğunluk tercihi korunur |
| Orta sütun üst bilgi 56px: avatar, ad, şirket, telefon | `Conversation` `thread__head` (64px) | uyarlanır | 56px; ad + hat çipi; ikinci satır "Sahip · Lead" (mevcut). Şirket verisi **yok**. Telefon: §E-S7 |
| "Hattı başka temsilciye devret" seçimi | — | **yok** | Sahiplik yazma ucu yok; sahip Zoho'dan gelir (K20, K36-5) |
| Çekmece aç/kapa düğmesi | `Conversation` "Ayrıntılar" (`aria-pressed`) | var | İkonlu düğme biçimine geçer; `aria-label` korunur |
| Mesaj akışı max-w-2xl (672px) ortalı | `thread__column` (`--thread-max` 768) | uyarlanır | `--thread-max` 672 |
| AI bağlam özeti | — | **yok** | Uç yok; K37'de ertelendi; mesaj metni dış servise gitmez (K40) |
| Giden balon zinc-900/beyaz, rounded-2xl + sağ alt 2px | `MessageItem`, `--bubble-out-*` | uyarlanır | Yalnız belirteç ve yarıçap |
| Gelen balon zinc-100, sol alt 2px | `MessageItem` gelen balon | uyarlanır | Yeni `--bubble-in-bg` |
| Balon üstünde yazar adı + saat | `MessageItem` (saat balon içinde) | uyarlanır | Giden mesajın yazarı (panel/telefon, kim) verisi **yok**; yalnız saat (mono 11px) |
| Ekip notu amber-50/80 kart, kilit, "Sadece ekip görür" | `NoteCard` (`notecard`) | var | Görünürlük metni "Yalnız ekip / Yalnız yönetici" korunur |
| Gün çipi, kopukluk işareti, medya görüntüleyici | `daychip`, `gapmark`, `MediaViewer` | var | Referansta yok; korunur (veri var) |
| Composer iki sekme | `Composer.tsx` mod çubuğu (İç Not / WhatsApp Yanıtı) | uyarlanır | §C dilim 4, §E-S4/S5 |
| Composer "AI taslak oluştur" | — | **yok** | Uç yok |
| "/" şablon açılır listesi | `CannedPicker` (`/` ile) | var | Yalnız Yanıt modunda (mevcut kural) |
| Composer alt satırı "Müşteriye iletilmez" / "Hat: telefon" | `modebar__scope` | uyarlanır | Hat telefonu verisi yok; hat adı yazılır |
| Gönder / Not bırak düğmesi | `btn--primary` / `btn--note` | uyarlanır | Not düğmesi amber; renk §B |
| (Referansta yok) "Müdahale et", "İzlemeye dön", gönderim kapalı uyarısı, görünürlük seçimi, dosya/ses, sayaç | `Composer` | var | **Korunur** (K37, ADR-012, ADR-021) |
| Sağ CRM çekmecesi 300px, #FAFAFA | `DetailsPanel.tsx` (360px, iki sekme) | uyarlanır | §C dilim 5, §E-S6 |
| Fırsat ve aşama, tutar | — | **yok** | Aşama/tutar verisi yok |
| Kişi bilgileri: telefon | `api.info` → `DetailsPanel` | var | Mevcut çağrı; audit `chat.info` (K44) |
| Kişi bilgileri: e-posta, şehir | — | **yok** | Veri yok |
| Etiketler: ekle/çıkar | `TagsSection` (`addChatTag`, `removeChatTag`, yöneticide `createTag`) | var | Serbest metinle etiket açma yönetici yetkisiyle mevcut formda kalır |
| (Referansta yok) Zoho Lead kartı, iç notlar, sahiplik geçmişi | `DetailsPanel` | var | **Korunur**; aşama bölümünün yerini Zoho Lead alır |

### A.3 Ekip ve Hat Radarı

| Referans öğesi | Mevcut karşılık | Durum | Not / neden |
| --- | --- | --- | --- |
| Sayfa başlığı + alt başlık | Gizli `h1` (aşama 2 karar 2) | uyarlanır | Görünür başlık: §E-S9 |
| Özet şeridi: Bağlı hatlar x/y | `FollowPage` KPI "Bağlı hat" | var | Kutusuz şerit biçimi |
| Özet şeridi: SLA gecikmesi | KPI "1 saati geçen" / "Yanıt bekleyen" | var | Etiket "Bekleme uyarısı"; sayı `waited()` düzeylerinden |
| "Yeni hat bağla" düğmesi | Hatlar "Hat aç" | uyarlanır | `#/lines/yeni` bağlantısı (dilim 2a) |
| Departman hapları | — | **yok** | Takım/departman verisi ve ucu yok |
| Arama "temsilci veya hat kodu" | `domain/shell.ts` `filterLines` (hat veya kullanıcı adı) | var | Mevcut saf fonksiyon |
| Tablo: Temsilci ve hat | `LineView.name` + kullanıcı adı (`useActivity` satırı `lineId` ile) | uyarlanır | Kullanıcısız hat "Ortak hat"; hat telefonu verisi **yok** |
| Tablo: Departman | — | **yok** | Sütun çizilmez |
| Tablo: QR bağlantı durumu | `<LineStatus>` (`lineStatusTone`) | var | Nokta emerald (bağlı) / rose (kopuk) + metin; ara durumlar (QR bekleniyor, Başlıyor) mevcut tonlarıyla |
| Tablo: Ort. yanıt | `UserActivityView.avgFirstResponseSec` (`/api/users/activity`, 7 gün, kullanıcı bazlı) | uyarlanır | Başlık "İlk yanıt ort. (7 g)"; hat sahibinin değeri; ortak hatta "—". Hat bazlı ilk yanıt ucu yok; `/api/reports/first-response` yalnız kuruluş geneli (özet şeridinde medyan olarak kullanılabilir) |
| Tablo: SLA / bekleyen | `lineSummaries` + `waited()` (`waitingSince`) | uyarlanır | "N bekleyen · M ≥60 dk" + en uzun `Wait`; yeni saf `domain/radar.ts` |
| Tablo: Aktif pipeline tutarı | — | **yok** | Veri yok |
| "QR yenile" düğmesi | Hatlar "Bağla" | **yok** (radarda) | Takip panosu eylem içermez (sözleşme §5.1-1); hat adı Hatlar'a bağlantıdır |
| "Hattı izle" düğmesi | `FollowPage` `openLine` (`sessionStorage izgi-hat` + `#/inbox`) | uyarlanır | Yukarı alınmış hat süzgecini kullanır (§D); sohbet otomatik açılmaz |

### A.4 Komut paleti

| Referans öğesi | Mevcut karşılık | Durum | Not |
| --- | --- | --- | --- |
| Temsilci/hat arama, satırda kod + durum noktası | `CommandPalette` + `domain/palette.ts` (sayfa, eylem, sohbet, hat, kullanıcı) | var | Görsel uyum; arka plan `zinc-950/30` + 2px bulanıklık |
| "Tüm hatları göster" | — | uyarlanır | Palete "Tüm hatlar" eylemi eklenebilir (dilim 2b) |
| Hat seçince gelen kutusu o hatta süzülür | Hat öğesi şimdi `#/lines`'a gider | soru | §E-S11 (`domain/palette.ts` hedefi değişir, test güncellenir) |

---

## B. Belirteç eşlemesi

Yapı korunur: ham (`--p-*`, yalnız `tokens.css`) → anlamsal → bileşen (ADR-017). Bileşen CSS'inde ham renk yazılmaz (`styles.test.ts`). `.line-tone-*` ve `.tag--*` paletleri ayrı kalır.

### B.1 Yeni ham renkler (Tailwind karşılıkları)

| Ham belirteç (öneri) | Hex | Tailwind |
| --- | --- | --- |
| `--p-gray-50` | `#f9fafb` | gray-50 (ana çerçeve) |
| `--p-zinc-50` | `#fafafa` | zinc-50 (ikincil panel) |
| `--p-zinc-100` | `#f4f4f5` | zinc-100 |
| `--p-zinc-200` | `#e4e4e7` | zinc-200 |
| `--p-zinc-300` | `#d4d4d8` | zinc-300 |
| `--p-zinc-400` | `#a1a1aa` | zinc-400 (yalnız koyu zeminde metin) |
| `--p-zinc-450` | `#8b8b94` | ara ton (girdi kenarı; Tailwind'de yok) |
| `--p-zinc-500` | `#71717a` | zinc-500 |
| `--p-zinc-550` | `#6b6b73` | ara ton (soluk metin; Tailwind'de yok) |
| `--p-zinc-600` | `#52525b` | zinc-600 |
| `--p-zinc-700` | `#3f3f46` | zinc-700 |
| `--p-zinc-800` | `#27272a` | zinc-800 |
| `--p-zinc-900` | `#18181b` | zinc-900 |
| `--p-zinc-950` | `#09090b` | zinc-950 |
| `--p-indigo-50/100/200` | `#eef2ff` / `#e0e7ff` / `#c7d2fe` | indigo-50/100/200 |
| `--p-indigo-300` | `#a5b4fc` | indigo-300 (koyu balonda okundu işareti) |
| `--p-indigo-600` | `#4f46e5` | indigo-600 (= mevcut `--p-brand-indigo`; ona bağlanır) |
| `--p-indigo-700` | `#4338ca` | indigo-700 |
| `--p-amber-t50/t200` | `#fffbeb` / `#fde68a` | amber-50/200 (mevcut `--p-amber-*` adlarıyla çakışmasın diye `t` öneki; mevcutlar kaldırılınca sadeleşir) |
| `--p-amber-t600/t700/t800/t950` | `#d97706` / `#b45309` / `#92400e` / `#451a03` | amber-600/700/800/950 |
| `--p-emerald-500/600` | `#10b981` / `#059669` | emerald-500/600 |
| `--p-rose-50/500/700` | `#fff1f2` / `#f43f5e` / `#be123c` | rose-50/500/700 |

Kum/yeşil/pas ham renkleri ilk dilimde silinmez (kullanılmayanlar dilim 8'de temizlenir; `--p-green-950` `styles.test.ts` çiftinde geçtiği için test güncellenmeden silinmez).

### B.2 Anlamsal katman (değişen ve yeni)

Kontrast değerleri WCAG 2.x göreli parlaklıkla elle hesaplandı (yaklaşık); kesin değer `styles.test.ts` `CONTRAST_PAIRS` ile doğrulanır.

| Anlamsal | Önce | v3 | Kontrast (yaklaşık) / not |
| --- | --- | --- | --- |
| `--bg` (ana çerçeve, sayfa) | `#f8f7f4` kum | gray-50 `#f9fafb` | |
| `--surface-2` **(yeni)** | — | zinc-50 `#fafafa` | Sohbet listesi, çekmece, tablo başlık satırı |
| `--surface` | beyaz | beyaz | Ray, üst çubuk, tuval, tablolar |
| `--hover` | `#efece6` | zinc-100 `#f4f4f5` | Nötr rozet, segment zemini |
| `--row-hover` | `var(--bg)` | `var(--surface-2)` | |
| `--border` | `#e4e1d8` | zinc-200 %80 (`rgb(228 228 231 / 80%)`) | Süs ayırıcı; anlam taşımaz |
| `--border-soft` **(yeni)** | — | zinc-100 | Ray içi ayırıcı (referans `border-zinc-100`) |
| `--border-strong` | `#d4d1c8` | zinc-300 | İkincil düğme kenarı |
| `--border-input` | `#8f8b80` | `--p-zinc-450` `#8b8b94` | Beyazda ~3.38, gray-50'de ~3.23 (≥3 bileşen). Referanstaki zinc-200/80 girdi kenarı 1.4.11'i karşılamaz, **alınmaz** |
| `--text` | `#111827` | zinc-900 `#18181b` | Beyazda ~17.7 |
| `--text-2` | `#374151` | zinc-600 `#52525b` | Gövde metni; beyazda ~7.7 |
| `--muted` | `#5b6270` | `--p-zinc-550` `#6b6b73` | Beyaz ~5.4, zinc-50 ~5.1, zinc-100 ~4.8. zinc-500 zinc-100'de 4.40 kalır (AA altı), zinc-400 her yerde AA altı: referansın soluk saat/telefon renkleri bu belirteçle verilir |
| `--accent` (vurgu: bağlantı, etkin gösterge, seçim şeridi, okunmamış) | `#1b4332` yeşil | indigo-600 `#4f46e5` | Beyazda ~6.3; beyaz metin ~6.3 |
| `--accent-hover` | `#143326` | indigo-700 | |
| `--accent-weak` | `#e6f0ec` | indigo-50 | indigo-600 metin ~5.6 |
| `--accent-line` | `#b7d4c7` | indigo-200 | |
| `--primary` **(yeni)** | (`--accent` ile ortaktı) | zinc-900 | Birincil düğme, dolu haplar, giden balon |
| `--primary-hover` **(yeni)** | — | zinc-800 | Durum katmanıyla (renk geçişi yok) |
| `--on-primary` / `--on-primary-soft` **(yeni)** | — | beyaz / beyaz %70 | ~17.7 / >7 |
| `--focus` | `var(--accent)` | indigo-600 | Beyaz ve gray-50 üzerinde ≥3 |
| `--caution` (dikkat metni, not başlığı) | `#7a4b00` | amber-800 `#92400e` | amber-50 üzerinde ~6.8 |
| `--caution-bg` | `#fdf4dc` | amber-50 `#fffbeb` | |
| `--caution-line` | `#ecd193` | amber-200 `#fde68a` | Süs; not kartı ikon + metinle ayrılır |
| `--caution-strong` (not modu çerçevesi, ≥3) | `#b7791f` | amber-600 `#d97706` | Beyazda ~3.18 (bileşen eşiği) |
| `--caution-solid` (dolu not düğmesi) | `#7a4b00` | **amber-700 `#b45309`** | Beyaz metin ~5.0. Brief'teki amber-600 beyaz metinle ~3.18 (AA altı): §E-S12 |
| `--note-text` **(yeni)** | — | amber-950 | Not kartı gövdesi |
| `--status-ok` (çevrimiçi noktası) | `#2f855a` | emerald-500 `#10b981` | Beyazda ~2.5: nokta **her zaman metinle** birlikte (yalnız noktalı daralmış ray seçicide `title` + `sr-only` metin). Tek başına kalacaksa emerald-600 (~3.8) önerilir |
| `--status-off` (kopuk noktası) | `#c86d51` | rose-500 `#f43f5e` | Beyazda ~3.7 |
| `--danger` | `#b91c1c` | değişmez (red-700) | Yalnız noktada rose kullanılır; kritik metin/rozet kırmızı kalır (rose-600 rose-50'de ~4.3, AA altı) |
| `--warn` ailesi (pas) | pas | değişmez | Hat/bağlantı sorunu; v3'te rose'a çekilmesi ayrı karar |
| `--info` ailesi | mavi | değişmez | |
| `--bubble-out-bg/-fg` | yeşil/beyaz | `var(--primary)` / beyaz | |
| `--bubble-out-meta` | `#b7d4c7` | zinc-400 | zinc-900 üzerinde ~6.9 |
| `--bubble-out-read` | `#95d5b2` | indigo-300 | zinc-900 üzerinde ~8.8 |
| `--bubble-in-bg` / `--bubble-in-fg` **(yeni)** | (`--hover`) | zinc-100 / zinc-900 | |
| `--skeleton` | kum | zinc-100 | |
| `--scrim-soft` **(yeni)** | — | `rgb(9 9 11 / 30%)` | Palet örtüsü (+ `backdrop-filter: blur(2px)`) |
| `--shadow-card` | çok hafif gölge | `none` | Kutusuz ilke; kart yalnız ince kenarla ayrılır |
| `--shadow-md` / `--shadow-lg` | mevcut | mevcut | Açılır pencere ve palet (referans shadow-xl/2xl'e yakın) |
| `--selection-bg/-fg` **(yeni)** | — | indigo-600 / beyaz | `::selection` |

### B.3 Ölçek ve tipografi

| İstek | Mevcut | v3 |
| --- | --- | --- |
| Gövde text-xs 12px, leading-relaxed | `--fs-sm` 12.5, `line-height` 1.45 | `--fs-sm` → 12px; yeni `--lh-relaxed` 1.625 (gövde/önizleme/balon). Kök `font-size` 14 kalır (Kılavuz gibi uzun metin sayfaları); 12px gövde yalnız yeni biçimlenen bölgelerde. §E-S15 |
| Başlık text-sm / text-lg, semibold, tracking-tight | `--fs-md` 14, `--fs-lg` 16 | `--fs-md` 14 (text-sm); yeni `--fs-title` 18 (text-lg); yeni `--tracking-tight` -0.025em |
| Telefon, saat, hat kodu: mono 11px | `--font-mono`, `--fs-xs` 11 | Aynı; yeni yardımcı sınıf `.mono` (11px, tabular). Referanstaki 10px'ler 11px'e yükselir |
| Düğme text-xs font-medium, rounded-lg | `.btn` 13/600, `--radius-control` 8 | 12/500, yarıçap 8 (= rounded-lg). Yükseklik 32px (`--btn-h` yeni; `--sm` 28 kalır) |
| rounded-md / -lg / -xl / -2xl / -sm | 6 / 8 / 12 / 16 / — | Aynı; yeni `--radius-xs` 2px (balon kuyruğu) |
| Boşluk p-2.5 / py-3.5 (10/14px) | — | `styles.test.ts` 10/14px dolguyu yasaklar: 8/12 veya 12/16'ya yuvarlanır |
| Ray 232/64, üst çubuk 52 | `--rail-w-open` 224, `--rail-w` 68, `--topbar-h` 52 | 232 / 64; 52 aynı; `--rail-w-narrow` 56 aynı |
| Liste 330, çekmece 300, tuval 672, başlık 56 | `--list-w` 360, `--drawer-w` 360, `--thread-max` 768, `--pane-head-h` 64 | 330 / 300 / 672 / 56 |
| Ray öğesi | `--rail-item-h` 40, yarıçap 10, ikon 18 | 32 / 8 / 16 (≤760px'te dokunma için 40) |
| Liste satırı | `--chatrow-h` 86 / 104 | Yeni dolgu ve 12px gövdeyle yeniden ölçülür (dilim 3); iskelet aynı belirteci kullanır |

### B.4 Bileşen katmanı (ray)

| Bileşen belirteci | v3 değeri | Test çifti (güncellenecek) |
| --- | --- | --- |
| `--rail-bg` | `var(--surface)` | |
| `--rail-fg` | `var(--text-2)` (zinc-600) | `--rail-fg` / `--rail-bg` ≥4.5 (~7.7) |
| `--rail-fg-strong` | `var(--text)` | |
| `--rail-fg-muted` | `var(--muted)` | ≥4.5 (~5.4) |
| `--rail-line` | `var(--border-soft)` | |
| `--rail-hover-bg` | `var(--hover)` | |
| `--rail-active-bg` / `--rail-active-fg` | `var(--primary)` / `var(--on-primary)` (referans); seçenek indigo: §E-S2 | `--rail-active-fg` / `--rail-active-bg` ≥4.5; `--rail-active-bg` / `--rail-bg` ≥3 |
| `--rail-active-shadow` | `none` | (belirteç adı testte aranır, kalır) |
| `--rail-badge-bg/-fg` | `var(--hover)` / `var(--text-2)` | yeni çift ≥4.5 |
| `--rail-badge-wait-bg/-fg` | `var(--caution-bg)` / `var(--caution)` | ≥4.5 |
| `--rail-badge-warn-bg/-fg` | `var(--p-rose-50)` / `var(--p-rose-700)` | ≥4.5 (~5.8) |
| `--focus-on-dark` | kalır (medya görüntüleyici, koyu balon) | `--p-green-950` çifti yerine `--primary` zemini |

---

## C. Dilimler (her biri ayrı dal ve PR)

Ortak kurallar (her dilim): `services/api.ts`, `apps/sandbox/**`, `packages/**`, migration ve `domain/` iş kuralı fonksiyonları **değişmez**. Her PR'da sözleşme §10 kontrol listesi (typecheck, eslint, prettier, vitest, build boyutu, kontrast tablosu, `style={` yok, 10/14px yok, eski → yeni sınıf tablosu) ve 390/760/1024/1440 px, iki rol, klavye, reduced-motion elle kontrolü. Görsel gerileme testi yok (ADR-017 riski); ekran görüntüleri yalnız sahte veriyle, depo dışı düzenekle.

**Dilim 0 — karar ve ADR (kod yok).** Karar kaydına K46 (öneri) ve ADR-022 taslağı (§F). Onay olmadan dilim 1 birleştirilmez.

### Dilim 1 — Belirteçler v3

- **Değişir:** `styles/tokens.css` (B.1–B.4), `styles/ui.css` (`.btn--primary`, `.seg__btn[aria-pressed]`, `.segmented` etkin düğme, `Badge accent` → `--primary`/`--accent` ayrımı; `.card` gölgesiz), `styles/base.css` (`::selection`, ince kaydırma çubuğu, `.mono`), `styles/page.css` (sayfa zemini), `styles/styles.test.ts` (kontrast çiftleri ve belirteç varlığı).
- **Asıl iş:** `var(--accent)` geçen 56 kullanımın (14 dosya) tek tek sınıflandırılması: dolu düğme/hap/giden balon → `--primary`; bağlantı, odak, seçim, okunmamış → `--accent`. Tablo PR'a yazılır.
- **Değişmez:** tüm `.tsx` dosyaları, `domain/`.
- **Etkilenen testler:** `styles.test.ts` kontrast çiftleri (ray çiftleri, `--focus-on-dark`/`--p-green-950`), "hareket, ikon, yüzey ve rail değerleri belirteçte" listesi.
- **Eklenecek test:** yeni çiftler (`--on-primary`/`--primary`, `--muted`/`--surface-2`, `--muted`/`--hover`, `--accent`/`--surface-2`, `--caution-solid` beyaz, `--status-off`/`--surface` ≥3, `--border-input`/`--surface-2` ≥3, `--bubble-out-read`/`--bubble-out-bg`); `--surface-2`, `--primary` varlığı.
- **Risk:** yeşilden nötre toplu renk kayması (her ekran etkilenir); `--accent` anlam bölünmesinde atlanan bir kural düğmeyi indigo bırakır. Ray dilim 2'ye kadar eski görünür olabilir → dilim 1 ve 2a aynı sürümde birleştirilir.
- **Kabul:** tüm kontrast testleri geçer; birincil düğmeler zinc-900, bağlantı/odak indigo; düğmede renk geçişi yok (durum katmanı); ekran görüntüleri 1440/760.

### Dilim 2a — Kabuk: beyaz ray ve üst çubuk

- **Değişir:** `components/shell/Rail.tsx` (marka satırı 52px + alt çizgi, bölüm etiketi, seçici yuvası), `styles/shell.css`, `components/shell/TopBar.tsx` (kırıntı solda; sağda ⌘K düğmesi + yönetici için "Yeni hat bağla (QR)"; canlı/kopuk noktası; `?`), `lib/route.ts` (`#/lines/yeni` alt yolu, saf ayrıştırıcı) + `lib/route.test.ts`, `components/lines/LinesPage.tsx` (alt yol gelince `#newline-user` alanına bir kez odak), `components/ui/Icon.tsx` (gerekirse "kenar çubuğu aç/kapa" ve "göz" ikonları; yeni bağımlılık yok).
- **Değişmez:** `nav.ts` bölümleri, `domain/shell.ts` `readRailOpen`, kısayollar.
- **Etkilenen testler:** `styles.test.ts` ".rail genişliği geçişle" (korunur), ray kontrast çiftleri, `nav.test.ts` (etiket değişmezse etkilenmez).
- **Eklenecek test:** `route.test.ts` `#/lines/yeni` → `{view: "lines"}` + bölüm okuyucu.
- **Risk:** `.rail { overflow: hidden auto }` açılır seçiciyi kırpar; ray kaydırması iç listeye alınıp rayın taşması görünür yapılmalı (satır içi stil kullanılamaz, konum CSS ile). Daralmış rayda açılır panel sağa açılır.
- **Kabul:** 232/64/56px; `aria-expanded`, `aria-current` aynen; Esc ve odak dönüşü; ≤760 seçici rayda gizli, listede kalır.

### Dilim 2b — Hat seçici durumu yukarı alınır

- **Değişir:** `App.tsx` (Panel'de hat süzgeci durumu), yeni `state/use-line-filter.ts` (`sessionStorage` `izgi-hat`, mevcut anahtar), yeni `domain/line-filter.ts` (saf: geçersiz/arşivlenmiş hat kimliğini "" sayar; danışmanda hep "") + test, `components/inbox/Inbox.tsx` (`lineId` artık prop), `components/inbox/LinePicker.tsx` (ray varyantı, bekleyen sayıları tek geçişte `Map` ile), `components/shell/TopBar.tsx` (hat çipi ×), `components/follow/FollowPage.tsx` (`openLine` → kurucu prop), `components/shell/pages.ts` (prop geçişi), isteğe bağlı `domain/palette.ts` "Tüm hatlar" eylemi (+ test, §E-S11).
- **Değişmez:** `domain/inbox.ts` `filterChats`/`tabCounts` imzaları.
- **Etkilenen testler:** `inbox.test.ts` (değişmez), `palette.test.ts` (yalnız S11 onaylanırsa).
- **Eklenecek test:** `line-filter.test.ts` (geçersiz kimlik, danışman, boş liste).
- **Risk:** liste ve ray aynı durumu okur; eski `Inbox` içi `useState` kaldırılmazsa çift kaynak oluşur. 50+ hatta `waitingChats` × hat sayısı döngüsü yavaşlar (tek geçiş sayımı).
- **Kabul:** raydan, listeden (≤760), kırıntı çipinden ve "Hattı izle"den yapılan seçim aynı listeyi verir; sekme yenilenince seçim korunur (sessionStorage); sohbet otomatik açılmaz.

### Dilim 3 — Gelen kutusu sütunları

- **Değişir:** `components/inbox/inbox.css`, `thread.css`, `notes.css`, `gaps.css`, `ChatList.tsx` (haplar, görünür "N sohbet", satır yapısı: üstte ad + saat mono, önizleme, altta hat + bekleme), `Conversation.tsx` (56px başlık, 672px sütun), `MessageItem.tsx` yalnız sınıf, `styles/responsive.css`.
- **Değişmez:** `domain/inbox.ts` (S3 onaylanmadıkça), `domain/thread.ts`, `domain/shortcuts.ts`, `ChatRow` bellekleme ve listbox klavye düzeni, `BannerArea` (`list__staleslot`), `role="alert"` kopukluk metni.
- **Etkilenen testler:** `styles.test.ts` CLS güvenceleri (dizgiler korunmalı), `inbox.test.ts` (S3'te `TABS` değişirse güncellenir).
- **Eklenecek test:** S3 onaylanırsa saf `inWaitAlert` (bekleme ≥ `WARN_MINUTES`) süzgeci + sayaç testi.
- **Risk:** satır yüksekliği değişince `--chatrow-h`, iskelet ve `contain-intrinsic-size` birlikte güncellenmezse kaydırma zıplar; 1024px'te ray açık + liste 330 → tuval ~462px.
- **Kabul:** seçili satırda 3px indigo şerit + `aria-selected`; J/K, ok tuşları, Enter aynı; 760px'te tek bölme; giden/gelen/not ayrımı renk + konum + ikon/metinle.

### Dilim 4 — Composer sekmeleri

- **Değişir:** `components/inbox/Composer.tsx` (yerleşim: tonlu kap içinde üstte iki sekme, altta kitle metni + hat adı + düğme), `composer.css`; S4 onaylanırsa yalnız metinler için `domain/composer-mode.ts` `modeCopy`/`modeAnnouncement` + `composer-mode.test.ts`.
- **Değişmez:** `DEFAULT_MODE`, `canSubmit`, `isSubmitKey`, `replyGate`, taslak deposu, "Müdahale et"/"İzlemeye dön", görünürlük seçimi, `CannedPicker`, dosya/ses, `COMPOSER_EVENT`.
- **Etkilenen testler:** `composer-mode.test.ts` (yalnız metin değişirse).
- **Eklenecek test:** rol bazlı etiket kabul edilirse `modeCopy(mode, visibility, role)` testi.
- **Risk:** `.btn--note` amber-600 + beyaz metin AA altı (B.2); sekme `role=group` + `aria-pressed` kalmalı (mod anahtarı, sözleşme §3.8), `tablist`'e çevrilmez.
- **Kabul:** sohbet değişince Not'a döner; N/R ve palet istekleri çalışır; mod değişimi `aria-live` ile duyurulur.

### Dilim 5 — CRM çekmecesi

- **Değişir:** `components/inbox/DetailsPanel.tsx`, `details.css`, `TagsSection.tsx`/`NotesSection.tsx` yalnız sınıf, `Inbox.tsx` (isteğe bağlı açık/kapalı tercihi `localStorage` `izgi.details.open` + saf okuyucu `domain/shell.ts`'e, testli), `styles/responsive.css` (<1200px örtü korunur).
- **Değişmez:** `api.info`, `api.history`, etiket uçları, not yetkisi.
- **Etkilenen testler:** yok (S6'da sekmeler kalkarsa yalnız elle kontrol).
- **Eklenecek test:** tercih okuyucusu (bilinmeyen değer → genişliğe göre varsayılan).
- **Risk:** çekmece açılışı `api.info` çağırır ve audit `chat.info` yazar (K44); başlığa telefon eklenirse (S7) her sohbet açılışında çağrı olur.
- **Kabul:** 300px, #FAFAFA, kutu içinde kutu yok (bölümler ince çizgi + 11px büyük harf etiket); Esc/kapat düğmesi odağı tetikleyiciye döndürür.

### Dilim 6 — Ekip ve Hat Radarı

- **Değişir:** `components/follow/FollowPage.tsx` (S8'e göre: "Hatlar" kartı tam genişlik radar tablosuna dönüşür; özet şeridi), yeni `domain/radar.ts` (saf: hat + kullanıcı + bekleyen/≥15/≥60 sayısı + ilk yanıt ort.) + `radar.test.ts`, `styles/page.css`.
- **Veri:** `state.lines`, `state.chats` (`waitingSince`), `useActivity` (`/api/users/activity`), isteğe bağlı `api.reportFirstResponse()` (yalnız şeritte kuruluş medyanı). Yeni uç yok.
- **Değişmez:** `domain/follow.ts`, `useActivity`, wait-levels.
- **Etkilenen testler:** `follow.test.ts` (değişmez).
- **Eklenecek test:** `radar.test.ts` (ortak hat, kullanıcısı askıda hat, etkinlik alınamadı → "—", sıralama: kopuk ve ≥60 dk önde).
- **Risk:** "Ort. yanıt" kullanıcı bazlıdır, hat bazlı değildir (sahip değişiminde yanıltabilir) → başlık ve `title` bunu söyler. Etkinlik alınamazsa tablo yine çizilir, sütun "—" (sözleşme §5.2).
- **Kabul:** "Hattı izle" gelen kutusunu o hatta süzerek açar; departman ve pipeline sütunu yok; durum = nokta + metin.

### Dilim 7 — Diğer sayfaların uyumu

- **Değişir (yalnız CSS ve sınıf):** `lines/*`, `users/*`, `reports/*`, `settings/*`, `guide/guide.css`, `auth/login.css`, `MyLine.tsx`, `styles/forms.css`, `styles/page.css`, `ui/help.css`.
- **Değişmez:** sayfa davranışları, `PageNotices`, `FormStatus`, `ConfirmDialog`.
- **Etkilenen testler:** `styles.test.ts` CLS ve form güvenceleri (seçiciler korunur).
- **Risk:** giriş ekranı koyu panel kullanıyorsa nötre geçerken kontrast; Kılavuz yazdırma.
- **Kabul:** kartlar gölgesiz, tek ince kenar; tablolar beyaz, başlık satırı `--surface-2`.

### Dilim 8 — Cila, temizlik, belge

- axe 0 ihlal, Lighthouse a11y ≥95, tam klavye akışı, `prefers-reduced-motion`, %200 yakınlaştırma; kullanılmayan kum/yeşil ham renklerin ve eski sınıfların silinmesi (eski → yeni tablo); `docs/design/tasarim-sozlesmesi.md` v3 güncellemesi, `docs/design/tasarim-dili-v3.md`, ADR-012 "Tasarım dilimi 1" notuna "yerine geçti" satırı; build boyutu tablosu.

---

## D. Hat seçici ve ekmek kırıntısı: hangi durum kullanılır

**Mevcut durum:** Hat süzgeci `Inbox.tsx` içinde yerel `useState`, başlangıcı ve yazımı `sessionStorage` `izgi-hat`. `FollowPage.openLine` aynı anahtarı yazıp `#/inbox`'a gider (Inbox yeniden kurulduğu için okur). `ChatList`, kimliği `state.lines` içinde yoksa "" sayar. Hat listesi ve durumları `useLiveState` → `state.lines` (SSE + yoklama); bekleyen sayıları `state.chats[].waitingSince`.

**Plan:**

1. **Tek kaynak `Panel` (App.tsx)**: `const [lineId, setLineId] = useLineFilter(isAdmin)`. Yeni hook yalnız saf UI durumudur: `sessionStorage` `izgi-hat` (mevcut anahtar; yeni anahtar yok, eski sekmeler bozulmaz). Gerekçe: ray seçicisi, üst çubuk çipi, liste ve radar aynı değeri okumalı; `Inbox` yerel durumu raydan görünmez. Pencere olayı (`COMPOSER_EVENT` gibi) alternatifi, tembel yüklenen sayfalarda yarış doğurur; reddedilir.
2. **Doğrulama saf fonksiyonda:** `domain/line-filter.ts` `effectiveLine(id, lines, isAdmin)`: danışmanda "" (ADR-021), `state.lines`'ta yoksa "" (arşivlenen hat dahil).
3. **Tüketiciler:** `Rail` (seçici: "Tüm hatlar (N)" + "x/y bağlı" ya da hat adı + `LineStatus`), `ChatList` (≤760px'te mevcut ikonlu seçici; >760px'te gizli), `TopBar` (çip + ×), `FollowPage`/radar ("Hattı izle" = `setLineId(id)` + diğer süzgeçleri temizleme + `navigate("#/inbox")`), palet (S11).
4. **"Hattı izle" sohbet açmaz:** referans o hattın ilk sohbetini seçer; bizde sohbet açmak okundu işareti (`markRead`) ve audit `chat.open` (K44) üretir. Bu yüzden yalnız liste süzülür.
5. **Ekmek kırıntısı:** `izgi` › `viewLabel(view)` (mevcut) › yöneticide ve gelen kutusundaysa hat çipi (`state.lines`'tan ad, × ile `setLineId("")`) › `route.chatId` varsa `chatTitle(state.chats.find(...))`. Yeni veri yok; ≤760px'te yalnız bölüm adı.
6. **Kalıcı tercih yalnız ray genişliği** (`izgi.rail.open`, mevcut) ve isteğe bağlı çekmece (`izgi.details.open`, dilim 5). Tarayıcı deposuna hasta adı/metni yazılmaz.
7. **50+ hat:** açılır listede arama (Türkçe küçük harf, mevcut), en çok ~224px kaydırma, satır başına bekleyen sayısı tek geçişte; ↑/↓ ile gezinme ve Esc ile odak dönüşü eklenir (FilterMenu deseni). Sıralama sunucu sırası (`lineTone` sıraya bağlıdır; görüntü sıralaması tonu değiştirmez). "Dikkat gerektirenler önce" gruplaması istenirse ayrı soru.

---

## E. Riskler ve açık sorular

### E.1 Riskler

- **Karar çelişkisi:** K37/K39 ve tasarım planı yeşil/koyu rail/mavi yok diyor; resmi karar olmadan v3 birleştirilemez.
- **Kontrast:** referanstaki zinc-400 metin, zinc-200 girdi kenarı, amber-500/600 üstünde beyaz yazı, rose-600/rose-50 rozet AA altında kalır; plan bunları B.2'deki eşdeğerlerle değiştirir (görünüm referanstan biraz koyu olur).
- **Hareket:** referans her yerde `transition-colors` kullanır; bizde yalnız transform/opacity (test). Üzerine gelme durum katmanıyla verilir.
- **Ölçü yasağı:** 10/14px dolgu testle yasak; referansın p-2.5/py-3.5 değerleri yuvarlanır.
- **Ray taşması ve CSP:** açılır seçici koordinatı satır içi stille verilemez; CSS konumu ve ray taşmasının yeniden düzenlenmesi gerekir.
- **Audit gürültüsü:** başlıkta telefon (`api.info`) veya "Hattı izle"de otomatik sohbet açma, audit kaydı üretir (K44).
- **Görsel doğrulama:** otomatik ekran görüntüsü testi yok; tüm uygulama renk değiştirdiği için elle kontrol yükü yüksek.
- **Yoğunluk:** 12px gövde ve 32px düğme bilgi yoğunluğunu artırır, okunurluğu düşürebilir (klinik kullanım).
- **Paralel dal çakışması:** `tokens.css` ve `shell.css`'e dokunan açık dallar varsa çakışır; dilim 1 diğer tasarım dallarından sonra açılmalı.

### E.2 Ürün sahibine sorular

- **S1 (önkoşul):** v3 görsel yönü (beyaz ray, nötr yüzey, zinc-900 birincil, indigo vurgu) K37/K39'daki "koyu rail + yeşil vurgu" kararının yerine geçsin mi? Onaylanırsa karar kaydına K46 yazılır.
- **S2:** Raydaki etkin öğe referanstaki gibi zinc-900 dolu mu, yoksa brief'teki "aktif gösterge indigo-600" gereği indigo mu (dolu hap ya da sol şerit)?
- **S3:** Liste hapları [Tümü | Okunmamış | Bekleme uyarısı] olacaksa mevcut "Bana atanan" ve "Atanmamış" sekmeleri ne olur: süzgeç penceresine mi taşınsın, dört hap mı kalsın, kaldırılsın mı? Etiket "SLA uyarısı" mı "Bekleme uyarısı" mı? Eşik K38'deki 15 dk kalsın mı? (Referanstaki 30 dk yeni bir iş kuralı olur, önerilmez.)
- **S4:** Composer sekme adları: "Temsilciye fısıltı (iç not)" / "Müşteriye yaz" mı, mevcut "İç not" / "WhatsApp yanıtı" mı? Danışman kendi sohbetinde "Temsilciye fısıltı" anlamsız; etiket role göre mi değişsin? Kitle metninde "Hastaya gider" mi "Müşteriye gider" mi? (Metinler `domain/composer-mode.ts`'tedir; değişirse testler güncellenir.)
- **S5:** "Yönetici başkasının hattına bakınca varsayılan Fısıltı" kuralı bugün zaten sağlanıyor: `DEFAULT_MODE = "note"` herkes için geçerli, sohbet değişince Not'a dönülür, yönetici ayrıca "Müdahale et" demeden yanıt yazamaz (K37). Bu davranış aynen kalsın mı? Danışman kendi sohbetinde varsayılan Yanıt olsun mu, olmasın mı? (Öneri: değişmesin.)
- **S6:** Çekmece referanstaki gibi tek sütun bölümlere mi geçsin (Zoho Lead, kişi, etiketler, notlar, sahiplik geçmişi alt alta), yoksa mevcut iki sekme (Özet / Kişi ve geçmiş) mi kalsın? (Tek sütun ADR-017 aşama 2 karar 5'i değiştirir.)
- **S7:** Sohbet başlığında telefon numarası (mono) gösterilsin mi? Her sohbet açılışında `GET /api/chats/:id/info` çağrılır ve audit `chat.info` yazılır (K44). Öneri: yalnız çekmecede kalsın.
- **S8:** "Ekip ve Hat Radarı" Takip sayfası mı olsun (gezinme adı "Takip" mi kalsın, "Ekip ve hat radarı" mı olsun), yoksa Hatlar sayfasında mı dursun? Takip'teki "Yanıt bekleyenler" ve "Kullanıcılar" kartları kalsın mı?
- **S9:** Sayfalarda görünür başlık (18px + alt başlık) geri gelsin mi? Aşama 2'de gizli `h1` + kırıntı kararı verilmişti.
- **S10:** Üst çubuktaki "Yeni hat bağla (QR)" düğmesi Hatlar'daki "Hat aç" alanına götürsün mü? Hat sınırına ulaşıldığında da görünsün mü (form neden metniyle `disabled`, K45)? Metin "Hat aç" ile aynı olsun mu?
- **S11:** Komut paletinde bir hat seçilince bugünkü gibi Hatlar sayfası mı açılsın, referanstaki gibi gelen kutusu o hatta mı süzülsün?
- **S12:** Not düğmesi için amber-600 yerine amber-700 (`#b45309`) kabul mü? amber-600 beyaz yazıyla ~3.18 (AA altı). Referanstaki 10px mono metinler 11px'e yükseltilsin mi?
- **S13:** Marka karosu mevcut mavi → indigo geçiş mi kalsın, referanstaki zinc-900 mü olsun?
- **S14:** Hat renk tonları (8 renk) korunsun mu (nokta olarak), yoksa hat adı nötr mü gösterilsin?
- **S15:** Gövde metni 12px (brief) mi, 13px mi? Klinik ekranlarında okunurluk riski var.

---

## F. ADR önerisi

- **Yeni ADR gerekir: öneri ADR-022 "Tasarım dili v3: nötr yüzey, indigo vurgu, beyaz ray".** Gerekçe: K37/K39'un görsel yönü ve ADR-017'nin görsel kararları (karar 6, aşama 2 karar 1 ve 4'ün renk kısmı, dilim 9 karar 4'ün ray renkleri, S6 onaylanırsa aşama 2 karar 5) değişiyor; bunlar mevcut ADR'ye bir revizyon daha eklemek yerine yeni kararla kayda geçmeli. İçerik: karar (B tablosu, `--accent`/`--primary` ayrımı, hat süzgeci durumunun yukarı alınması), neden (ürün sahibi brief'i, kutusuz düzen), alternatifler (Tailwind, yalnız renk değişimi, ADR-017 revizyonu), riskler (E.1).
- **ADR-017 yürürlükte kalır** (üç katmanlı belirteç mimarisi, ölçekler, kaskad, hareket ve CSP kuralları); başına "Görsel kararlar kısmen ADR-022 ile yerine geçti" notu eklenir. ADR-012'nin "Tasarım dilimi 1" kabuk tanımı (koyu, 216/64) için aynı not.
- **Karar kaydı:** öneri K46 (S1 yanıtıyla). Migration, uç ve `openapi.yaml` etkisi yok (uçlar `apps/sandbox`'tadır, değişmez).
- ADR'yi `architect` yazar; bu belge yalnız öneridir.
