# @izgi/web — izgi paneli

Sandbox sunucusunun arayüzü (ADR-012). Veriyi aynı kökteki `/api/*` uçlarından alır.

## Çalıştırma

```bash
pnpm --filter @izgi/sandbox build   # bu arayüzü de derler
pnpm --filter @izgi/sandbox start   # http://127.0.0.1:3100
```

Kurulum için `apps/sandbox/README.md`.

## Ekranlar

| Yol | Ekran | Kim |
| --- | --- | --- |
| `#/inbox/:id` | Sohbet listesi, sohbet, Zoho paneli | yönetici |
| `#/follow` | Kim ne kadardır yanıt bekliyor | yönetici |
| `#/lines` | Hatlar ve QR bağlantısı | yönetici |
| `#/users` | Kullanıcılar | yönetici |
| — | Yalnız kendi hattının durumu | danışman |

## Yapı

```
src/
  domain/     saf hesaplar + testler (süzgeç, bekleme süresi, biçimlendirme)
  services/   sunucu uçları
  state/      canlı durum (sunucu bildirimi + seyrek sorgu)
  components/ ekranlar
  lib/        hash yönlendirme
```
