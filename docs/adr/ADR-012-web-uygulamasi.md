# ADR-012: Ürün arayüzü `apps/web` (Vite + React SPA)

Durum: KABUL (K37, `docs/mvp-plan.md` Faz C). İlk sürüm sahte veriliydi; Faz C ile gerçek
sandbox API'sine bağlandı. Canlı/pilot veri ve dağıtım Faz D kararına bağlıdır.

> **Not (2026-12-11, K46/K47):** Görsel kararlar kısmen ADR-022 ile yerine geçti: aşağıdaki
> "Tasarım dilimi 1" kabuğunun renk ve ölçüleri (koyu obsidiyen yan menü, 216px genişlik, 48px üst
> çubuk) artık geçerli değildir; güncel değerler `docs/design/tasarim-dili-v3.md`'dedir (beyaz ray
> 232/64/56, üst çubuk 52). Mimari kurallar (SPA, CSP, tür-yalnız sözleşme, hash yönlendirme,
> `domain/` saf hesap, Müdahale et kapısı) yürürlüktedir.

## Karar

- Arayüz `apps/web` altında **Vite + React + TypeScript SPA**'dır; `apps/sandbox/web` paneli
  kaldırılmıştır.
- Sandbox derlemesi `apps/web`'i `apps/sandbox/dist/web` içine yazar; sunucu yalnızca
  `index.html`, `app.js` ve `app.css` sunar. CSP gereği satır içi stil, dış yazı tipi ve
  `data:` kaynağı kullanılmaz.
- JSON sözleşmesi `apps/sandbox/src/api-types.ts`'tedir. Arayüz bu dosyadan **yalnızca tür**
  içe aktarır; çalışma zamanında uygulamalar birbirine bağlanmaz.
- Yönlendirme bağımlılıksız ve hash tabanlıdır: `#/inbox/:id`, `#/follow`, `#/lines`, `#/users`.
- Stil `src/styles/index.css` giriş noktasından `@import` sırasıyla yüklenir: `styles/{tokens,base,ui,shell,page,forms,responsive}.css`
  ve bileşen CSS'i (`components/inbox/*.css`, `lines/`, `auth/`, `users/`). Belirteçler üç katmanlıdır
  (ham → anlamsal → bileşen, ADR-017). Tailwind ve UI kütüphanesi yoktur.
- Hesaplar `src/domain/` altında saf TypeScript'tir ve Vitest ile test edilir.
- Yönetici varsayılan olarak izler; yazma kutusu "Müdahale et" ile açılır. Sunucudaki gönderim
  kapısı müdahaleyle açılır, "İzlemeye dön" veya sohbetten çıkışla kapanır.

## Tasarım dilimi 1 (K39, 2026-12-11)

- `styles.css` mekanik olarak bölündü; derleme çıktısı bölme öncesiyle bayt bayt aynıdır
  (kanıt: `docs/devir/tasarim-dilim1-notlar.md`).
- Kabuk: koyu obsidiyen yan menü (daralmış 64px / genişlemiş 216px, tercih `localStorage`
  `izgi.rail.open`; 760px altında hep 56px) ve 48px üst çubuk (konum, "x/y hat çevrimiçi", canlı/kopuk).
  Uyarı bandı üst çubuğun altında korunur. _(Renk ve ölçüler ADR-022 ile değişti, yukarıdaki not.)_
- İZGİ işareti `components/ui/Mark.tsx` (tek renk satır içi SVG); giriş ve danışman kartı aynı işareti kullanır.
- **Rotalar değişmedi.** `#/reports` ve `#/settings` ile ⌘K ve `?` düğmeleri sonraki dilimlerde eklenir.

## Neden

- Vite depoda zaten kullanılıyordu; ek sunucu veya çalışma zamanı gerektirmiyor.
- Tek klinik ve yerel kullanım için SPA yeterli.
- Sözleşmenin tek yerde olması, sunucu ile arayüzün ayrışmasını tip denetiminde yakalar.

## Riskler

- Gönderim kapısı panel genelinde tektir: iki yönetici aynı anda müdahale ederse biri çıkınca
  ötekinin kutusu "Gönderim kapalı" der ve yeniden açılması gerekir.
- Sekme kapatılır veya yenilenirse kapı açık kalabilir (eski paneldeki düğmeyle aynı davranış);
  sunucu yeniden başlayınca kapalıdır.
- Bileşenler için otomatik arayüz testi depoda yoktur.

## Sonuçlar ve alternatifler

Next.js (ADR-001) bu arayüz için ertelenmiştir; sunucu tarafı render ihtiyacı doğarsa yeniden
değerlendirilir. Eski paneli genişletmek, tasarım dilini ve yapıyı taşımadığı için seçilmedi.
