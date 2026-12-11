# Tasarım dilimi 9: tasarım dili v2, notlar

Dal: `feat/tasarim-9-tasarim-dili` (taban `origin/feat/tasarim-8-cila` + `origin/fix/kabuk-kaydirma-menu` (#61) birleştirildi). Plan ve katalog: `docs/design/tasarim-dili-v2.md`; karar: ADR-017 "Dilim 9 revizyonu"; sözleşme §0.6, §1.2, §3 güncellendi.

**Kapsam yalnız görünüm.** Uç, migration, `services/api.ts`, sunucu metni ve davranış değişmedi. `domain/zoho.ts`'e iki saf görünüm fonksiyonu eklendi (`zohoNotice`, `zohoWriteGate`), testli.

## Görsel doğrulama

**Elle bakılmadı.** Bu ortamda tarayıcı yok; ekran görüntüsü alınmadı. Değerler kod, hesap ve referans dosyasından (`vesta_os_*.tsx` sınıf ölçüleri) seçildi. Ürün sahibi canlı panelde bakmalı (1440 / 1199 / 760 / 390 px; yönetici ve danışman; reduced-motion açık/kapalı). Özellikle bakılacaklar listesi aşağıda "Açık noktalar"da.

## Ne değişti (özet)

| Alan | Değişiklik |
| --- | --- |
| Hareket | `--ease` → `--ease-out` `cubic-bezier(0.22,0.61,0.36,1)`; `--ease-in-out` `cubic-bezier(0.4,0,0.2,1)` (rail genişliği, ok dönüşü, açılır satır); süreler 140/200/280 ms |
| Üzerine gelme | Düğme, ikon düğmesi, rail öğesi, Ayarlar bölüm bağlantısı: zemin `::before/::after` katmanında, yalnız `opacity` (140 ms); basınca `scale(.98)` |
| Rail | Ölçüler belirteçte; etkin hap yumuşak gölge + iç ışık; rozet hap; etiket/kullanıcı bloğu opaklık + 4px kaymayla gelir |
| İkon | `stroke-width` CSS'ten (`--icon-stroke` 1.6, ≤14px'te 1.85); gelen kutusu, not, dişli, ızgara, QR köşeleri yuvarlatıldı |
| Açılır pencere | Palet ve kısayol yardımı yumuşak belirir (opaklık + 6px + %98 ölçek); `::backdrop` hareket azaltma kuralına eklendi |
| Kart / başlık | `--shadow-card`; `cardhead` 56px, başlık 15/600, isteğe bağlı ikon karosu; tablo ilk/son hücre 20px; satır üzerine gelme zemini |
| Form | `Field`/`Check` bileşenleri, `formgrid`, `formactions`, `:user-invalid` satır içi hata; onay kutusu genel `width: 100%` kuralından çıkarıldı (kök neden) |
| Düğme | `--ghost`, `--lg`, `--block`; `--danger` kenarlı; sm ikon sırası düzeltildi (önceden 16px'e eziliyordu) |
| Boş durum | Sayfalarda `compact` yatay/sol hizalı, 36px kare karo (gelen kutusu listesi değişmedi) |
| Bant | Bildirimler ayrı satır; Zoho notu başlıklı |
| Kullanıcılar | Askıdaki satır saydamlık yerine soluk metin (kontrast korunur) |

## Ekran başına

- **Ayarlar:** bölüm listesi kart içinde ikonlu, son gidilen bölüm vurgulu (`aria-current="location"`); her kartta ikonlu başlık. Hazır yanıtlar: "Yeni hazır yanıt" bölümü, Başlık/Metin tam satır + sayaç + yardım, "Ekibe açık" açıklamasıyla eylem satırının solunda, "Ekle" sağda. Etiketler: ad · renk · Ekle tek satır (düğme alan hizasında) + canlı önizleme çipi. Kısayollar: onay kutusu + açıklama solda, düğme sağda. Bilgi: değerler kalın, tabular.
- **Zoho kartı:** iki satır. "Bağlantı (OAuth)" → Bağlı / Bağlı değil / Yapılandırılmadı + veri merkezi. "Zoho'ya yazma" → kapatma anahtarı açıksa "Durduruldu"; sunucu deneme hesabı notu varsa "Kapalı" + neden; bağlı değilse "Bağlantı bekleniyor"; not yoksa "Engel bildirilmedi" (açık olduğu iddia edilmez). Bağlıyken "Yeniden bağlan" ikincil, "Bağlantıyı kes" tehlikeli ikincil, tam genişlik yok.
- **Bant:** "Zoho'ya yazma kapalı: Deneme hesabı doğrulanamadı (deneme Lead'i okunamadı). Zoho bağlantısı (OAuth) bundan ayrıdır." + yöneticide "Zoho ayarları" bağlantısı. Sunucunun eski "Hatlar sayfasından bağlanın" metni arayüzde "Ayarlar › Zoho bağlantısı bölümünden bağlanın." olarak gösterilir (sunucu metni değişmedi).
- **Kullanıcılar:** ekle/düzenle formu başlıklı, ızgara, sağa yaslı Vazgeç (hayalet) + Ekle/Kaydet; kendi rolünde yardım metni.
- **Hatlar:** kart görünümünde ilk düğmenin tam genişliği kalktı; geri kalan ortak CSS.
- **Takip, Raporlar:** JSX değişmedi; ortak kart/tablo/boş durum CSS'i.
- **Hattım (danışman):** boş durum kart içinde; "Hesap" kartı (Gelen kutusuna git birincil, Çıkış hayalet) + açılır parola formu. Yönetici-yalnız eylem eklenmedi.

## Eski → yeni sınıf

| Eski | Yeni |
| --- | --- |
| `.zohocard` + `header` + rozet, `.linecard__actions` | `.card.tablecard.zohocard` + `.cardhead` + `.statuslist` + `.cardsection.formactions` |
| `.settings__pad`, `.settings__check`, `.settings__hint` | `.cardbody`, `Check` (`.check`, `.check__hint`) |
| `.settings__form`, `.settings__wide` | `.cardsection` + `.formgrid` + `Field full` (`.field--full`) |
| `.inlineform` (flex, `label { flex: 1 1 180px }`) | `.inlineform` (grid) + `.inlineform__head` + `.formgrid` + `.formactions` |
| `.pwchange summary` | `details.disclosure` + `.pwchange__summary` |
| `.ops__block` (kenarlı) | `.ops__block` (gömük zemin `--surface-sunken`) |
| `.linecard__actions .btn:first-child { flex: 1 }` | kaldırıldı |
| `.row--off { opacity }` | `.row--off td { color: var(--muted) }` |
| `.banner` (birleşik metin) | `.banner.banner--list` > `.banner__list` > `.banner__item` (+ `.banner__title`) |
| (yok) | `.cardbody`, `.cardsection(__title)`, `.cardhead__title/__icon/__actions`, `.statuslist`, `.disclosure`, `.formgrid(--inline)`, `.field(__label/__count/__hint/__error)`, `.check`, `.formactions(__start, --start)`, `.btn--ghost/--lg/--block`, `.inlinealert--ok`, `.settings__navtitle` |

## Build boyutu (`@izgi/web build`, tek paket)

| Dosya | Önce (dilim 8 + #61) | Sonra (dilim 9) | gzip önce | gzip sonra |
| --- | --- | --- | --- | --- |
| `app.css` | 51 766 B | 60 118 B | 10 450 B | 11 930 B |
| `app.js` | 358 019 B | 365 174 B | 105 346 B | 107 112 B |

(gzip: .NET `GZipStream` Optimal; Vite raporu: app.css 10.46 → 11.93 kB, app.js 106.27 → 108.05 kB.) Ana paket hedefi (≤ 85 kB) dilim 8'de olduğu gibi bölme olmadan tutmuyor; yeni bağımlılık yok. Artışın çoğu yeni ortak bileşen CSS'i (form, kart, durum listesi) ve Zoho kartı/form JSX'i.

## Kontrast (WCAG 2.x; `styles/styles.test.ts` ile otomatik)

Yeni renk çifti yok; yeni ham renk yalnız `--p-red-200` (`--danger-line`, düğme kenarı süsü; anlam metinde). Dilim 8 tablosunun tamamı geçerli; aşağıdakiler ilk kez ölçüldü/teste girdi:

| Ön | Zemin | Oran | Eşik |
| --- | --- | --- | --- |
| `--rail-fg` `#c9d3cd` | `--rail-bg` `#0e1512` | 12.06 | 4.5 |
| `--rail-fg-muted` `#8fa39a` | `--rail-bg` | 6.94 | 4.5 |
| `--rail-fg-strong` beyaz | `--rail-active-bg` `#2b7a50` | 5.25 | 4.5 |
| `--rail-active-bg` | `--rail-bg` | 3.53 | 3 |
| `--rail-badge-wait-fg` | `--rail-badge-wait-bg` | 11.36 | 4.5 |
| `--rail-badge-warn-fg` | `--rail-badge-warn-bg` | 12.08 | 4.5 |
| beyaz | rail + %7 beyaz (üzerine gelme) `#1f2523` | 15.59 | 4.5 |
| `--text-2` (alan etiketi) | `--surface` | 10.31 | 4.5 |
| `--text-2` | `--surface-sunken` | 9.62 | 4.5 |
| `--danger` (alan hatası) | `--surface-sunken` | 6.04 | 4.5 |
| `--muted` | `--row-hover` | 5.72 | 4.5 |
| `--accent` (Ayarlar etkin bölüm) | `--accent-weak` | 9.52 | 4.5 |
| beyaz | not düğmesi üzerine gelme (`#7a4b00` + %12 siyah) | 8.73 | 4.5 |
| beyaz | birincil üzerine gelme `--accent-hover` | 13.71 | 4.5 |

Renk tek başına anlam taşımaz: Zoho satırları, Ortak/Kişisel rozeti (yeni ikon: `users`/`lock`) ve durumlar ikon + metin taşır.

## Doğrulama komutları

| Komut | Sonuç |
| --- | --- |
| `npx --yes pnpm@12.25.1 typecheck` | geçti |
| `npx --yes pnpm@12.25.1 exec eslint apps packages` | geçti (0) |
| `npx --yes pnpm@12.25.1 exec prettier --check apps docs` | geçti |
| `npx --yes pnpm@12.25.1 test` | 72 dosya geçti, 9 atlandı; 985 test geçti, 56 atlandı |
| `npx --yes pnpm@12.25.1 --filter @izgi/web build` | geçti |

Yeni statik testler (`styles.test.ts`, "tasarım dili v2"): belirteç varlığı ve eski eğrinin kalkması; tüm `transition` bildirimlerinde yalnız `transform`/`opacity` (tek istisna `.rail` `width`); rail geçişi `--ease-in-out`; `.icon` `stroke-width` belirteçten; `.btn` tam genişlik yalnız `.btn--block`; `:user-invalid` hata metni kuralı; Zoho kartında iki ayrı satır. Kontrast tablosuna 9 çift eklendi. `domain/zoho.test.ts`: `zohoNotice`, `zohoWriteGate`.

CSP: `style={` yok (test), satır içi betik yok, `data:` ve dış yazı tipi yok (app.css'te `url(`/`data:` yok). Sahte veri dışında örnek yok. `.env` okunmadı.

## Açık noktalar

1. **Elle görsel kontrol** (tarayıcı yok): rail etkin gölgesi ve üzerine gelme yumuşaklığı; kart gölgesinin krem zeminde fazla/az olup olmadığı; Ayarlar formlarının 880px ve dar ekranda hizası; yatay boş durumun dar kartlarda (Takip Hatlar sütunu) görünümü; Zoho kartının üç durumu (bağlı + kapı kapalı, bağlı değil, yapılandırılmadı).
2. **"Engel bildirilmedi"**: sunucu notu yoksa yazılır. Sunucu yazma kapısını not üretmeden kapatabiliyorsa (ör. koruma nesnesi yoksa `guard?.note()` null) kart bunu bilemez; koordinatörün backend incelemesine bırakıldı.
3. **Hareket süreleri** sözleşmede 120–240'tan 140–280 ms'ye genişledi; ürün sahibi hâlâ sert/yavaş bulursa yalnız `tokens.css`'te `--dur-*`/`--ease-*` değişir.
4. **İkon çizgi kalınlığı** 1.7 → 1.6 (18px'te ~1.2px). Referans (lucide, 2 @ 18px ≈ 1.5px) daha kalın; "sert" geri bildirimi köşe/geçiş kaynaklı varsayıldı. Daha yumuşak/kalın istenirse `--icon-stroke` tek değer.
5. **Gelen kutusu** kapsam dışı bırakıldı (listede değildi); ortak düğme/ikon/eğri değişiklikleri oraya da yansır, liste boş durumları eski ortalı biçimde kaldı.
6. Paket boyutu hedefi (dilim 8 açık noktası) değişmedi.
