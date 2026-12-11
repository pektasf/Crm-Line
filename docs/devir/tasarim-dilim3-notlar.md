# Tasarım dilimi 3 notları (composer, ⌘K, kısayol yardımı)

## Yapılanlar
- Rota başına tembel sayfa altyapısı, iskelet ve hata sınırı (`shell/PageBoundary`, `pages.ts`).
- Saf alan mantığı + testler: `domain/composer-mode`, `domain/palette`, `domain/shortcuts`.
- Composer: kalıcı mod çubuğu; İç Not varsayılan, WhatsApp Yanıtı "Müdahale et" ile; mod başına bellek içi taslak; `aria-live` duyuru.
- `shell/CommandPalette` (⌘/Ctrl+K, combobox + listbox, istemci araması, yeni uç yok), `shell/ShortcutHelp` (tek tuş kısayolları anahtarı, WCAG 2.1.4), `shell/use-app-keys` (`?`, `/`, N, R, G+harf).
- Ortak yardımcılar: `lib/key-target.ts`.

## Ölçüm
Toplam paket: 93,9 kB gzip (hedef: ana 85 + ek ≤15).

## Yapılmadı / PR öncesi elle kontrol
Tarayıcıda: palet ve yardım açılışı, tam klavye akışı, 1200/760 px, reduced-motion, %200 yakınlaştırma, konsolda CSP ihlali 0, Lighthouse/axe. Bu notun yazıldığı anda yapılmadı.
