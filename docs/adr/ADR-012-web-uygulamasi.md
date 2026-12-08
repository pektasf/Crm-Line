# ADR-012: Ürün arayüzü `apps/web` (Vite + React SPA)

Durum: KABUL (K37, `docs/mvp-plan.md` Faz C). İlk sürüm sahte veriliydi; Faz C ile gerçek
sandbox API'sine bağlandı. Canlı/pilot veri ve dağıtım Faz D kararına bağlıdır.

## Karar

- Arayüz `apps/web` altında **Vite + React + TypeScript SPA**'dır; `apps/sandbox/web` paneli
  kaldırılmıştır.
- Sandbox derlemesi `apps/web`'i `apps/sandbox/dist/web` içine yazar; sunucu yalnızca
  `index.html`, `app.js` ve `app.css` sunar. CSP gereği satır içi stil, dış yazı tipi ve
  `data:` kaynağı kullanılmaz.
- JSON sözleşmesi `apps/sandbox/src/api-types.ts`'tedir. Arayüz bu dosyadan **yalnızca tür**
  içe aktarır; çalışma zamanında uygulamalar birbirine bağlanmaz.
- Yönlendirme bağımlılıksız ve hash tabanlıdır: `#/inbox/:id`, `#/follow`, `#/lines`, `#/users`.
- Stil tek `src/styles.css`'tedir (sıcak zemin, koyu yeşil). Tailwind ve UI kütüphanesi yoktur.
- Hesaplar `src/domain/` altında saf TypeScript'tir ve Vitest ile test edilir.
- Yönetici varsayılan olarak izler; yazma kutusu "Müdahale et" ile açılır. Sunucudaki gönderim
  kapısı müdahaleyle açılır, "İzlemeye dön" veya sohbetten çıkışla kapanır.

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
