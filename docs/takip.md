# Takip dosyası: ertelenen işler, eksikler, riskler

Bu dosya "şimdi yapılmadı, sonra dönülecek" işlerin tek listesidir. Bir madde kapanınca
**silinmez**; durumu `KAPANDI` yapılır ve kanıt (commit/belge) yazılır. Yeni bulgu en alta,
sıradaki `T-nn` numarasıyla eklenir. Son güncelleme: 2026-12-04.

Durum: `AÇIK` (yapılmadı) · `BLOK` (dış bağımlılık bekliyor) · `KABUL` (bilinçli risk) · `KAPANDI`.
Kapı: bu iş G1'i (Faz 1 kapısı) engeller mi?

## Proje neredeyiz
Yol haritası (docs/yol-haritasi.md): Faz 0, Faz 1, Faz 2, Faz 3, Faz 4, Pilot = 6 aşama.

| Aşama | Durum |
|---|---|
| Faz 0 (kararlar, ERD, doğrulamalar) | Tamam (G0 geçildi); kalan: karar-kaydi "Faz 0 açık maddeleri" (T-14) |
| **Faz 1 (mesaj Meta → Zoho, kayıpsız)** | **Kod ve yerel test tamam; G1 kapısı açık.** G1 için kalan: gerçek sandbox kanıtı (T-01, T-02, T-03) ve OAuth (T-04) |
| Faz 2 (panel gönderim, widget) | Başlanmadı; G1 geçilmeden kod yazılmaz |
| Faz 3 (devir, erişim, audit) | Başlanmadı |
| Faz 4 (QR izleme, pentest, yedek, KVKK) | Başlanmadı |
| Pilot | Başlanmadı |

Özet: 6 aşamanın 1'i bitti (Faz 0), 2.'si (Faz 1) kod olarak bitti, kapı kanıtı bekliyor.

## Faz 1 kapısını (G1) engelleyenler
| # | Konu | Durum | Nasıl kapanır |
|---|---|---|---|
| T-01 | Meta medya indirme CDN host'u ve yönlendirme davranışı doğrulanmadı; `META_MEDIA_DOWNLOAD_HOSTS` sahte değer | BLOK (sandbox yok) | Sandbox'ta `GET /{media-id}` yanıtındaki `url` host'unu al, env'e yaz, yönlendirme var mı bak; sonucu `docs/dogrulama/` §8'e yaz. Ayrıntı: faz1-kapanis §4(a) |
| T-02 | Zoho alan `api_name`'leri ve picklist (Gelen/Giden) değerleri tenant'ta doğrulanmadı; `ZOHO_FIELD_*` sahte | BLOK (sandbox yok) | `GET /settings/fields?module=Leads\|Contacts`; workflow/cadence tetiklenmesine bak. faz1-kapanis §4(b,c) |
| T-03 | Gerçek numaralı uçtan uca kanıt (mesaj → Zoho kaydı) yok | BLOK | faz1-kapanis §4; G1'in ikinci yarısı |
| T-04 | Zoho OAuth yenileme yok; `ZOHO_ACCESS_TOKEN` elle (~1 saat geçerli) | AÇIK, sonraya bırakıldı | Refresh token ile token alan sağlayıcı: tek yenileme aynı anda, 401'de 1 kez yenile+tekrar, token loglanmaz. Zoho token uç noktası/refresh ömrü/veri merkezi resmî kaynaktan doğrulanacak (tahmin yok). Sandbox kanıtından ÖNCE yapılmalı |
| T-05 | Migration'lar 0002–0004 yalnızca geçici Docker PostgreSQL'inde uygulandı; gerçek geliştirme/üretim veritabanına uygulanmadı | AÇIK (insan) | faz1-kapanis §2 prosedürü, yedek alındıktan sonra; eski worker'ları durdurup 0004 |
| T-06 | PR açılmadı; PR öncesi kabul kriterleri (faz1-kapanis §5) işaretlenmedi | AÇIK | Sandbox sonrası; `security` ve `reviewer` ajanları + insan incelemesi |

## Kod / test eksikleri
| # | Konu | Durum | Not |
|---|---|---|---|
| T-07 | Gerçek eşzamanlı (iki oturumlu) claim yarışı testi yok; SQL fencing testi sıralı, smoke S12 farklı işleri dağıtır | AÇIK | İki bağlantıdan aynı anda claim sorgusu; her iş yalnızca birine gitmeli. Docker ile yapılabilir (kod değişikliği gerekmez). Codex 2 kez işaret etti |
| T-08 | Medya indirmede tepe bellek ~2×maxBytes (chunk birleştirme); eşzamanlı indirmelerde toplam concurrency×maxBytes×2 | AÇIK | Kısa yama: `Content-Length` varsa tek seferde ayır/doldur. Kalıcı: akışla S3'e yükleme (`media.ts`, `s3-storage.ts`). Faz 2 öncesi |
| T-09 | `sql.ts` sorguları ile `packages/database/tests/0003_zoho_lease_fencing.constraints.sql` içindeki kopya sorgular elle senkron | AÇIK | Sapma riski; başlıktaki uyarı var. İdeal: testin sorguyu `sql.ts`'ten üretmesi veya CI'da fark kontrolü |
| T-10 | `scripts/smoke/` dosyaları repoya taşındıktan sonra uçtan uca yeniden çalıştırılmadı (yalnızca sözdizimi/lint) | AÇIK | README adımlarıyla bir kez çalıştır; tutarsızlık varsa README/yolları düzelt. CI'a bağlanmadı |
| T-11 | `minio/minio` imajı çekilemedi; S3 yolu `adobe/s3mock` ile denendi, gerçek MinIO ile denenmedi | AÇIK | `docker-compose.yml` imaj adını/erişimi kontrol et; S3 SSE ve path-style gerçek MinIO'da dene |
| T-12 | Modül başına (Leads vs Contacts) ayrı alan eşlemesi gerekir mi? Şu an tek eşleme | AÇIK (karar) | T-02 sonucuna bağlı; gerekirse `config.ts` ve `zoho-field-sync.ts` |
| T-13 | CRLF/LF uyarısı: Windows çalışma kopyası CRLF, git LF'ye çevirir | AÇIK (küçük) | `.gitattributes`/editor ayarını gözden geçir |

## Bilinçli kabul edilen riskler
| # | Konu | Durum | Not |
|---|---|---|---|
| R-01 | Lease kaybından önce Zoho'ya gitmiş gecikmiş PUT, yeni değeri eski değerle ezebilir | KABUL | Zoho koşullu güncelleme/ETag sunmuyor; yerelde kapatılamaz. ADR-005 "Kalan risk". Sandbox'ta gerçek gecikme ölçülüp lease süresi ayarlanabilir; ZOHO_LEASE ≥ 4× timeout zaten zorunlu |
| R-02 | Zoho OAuth olmadan statik token ile çalışma | KABUL (geçici) | T-04 ile kapanır |

## Faz 1 sonrası / diğer
| # | Konu | Durum | Not |
|---|---|---|---|
| T-14 | karar-kaydi "Faz 0 açık maddeleri": başlangıç tarihi (H0), build-vs-buy sonucu, saklama süreleri, geçmiş mesaj göçü, Direkt Cloud API / BSP | AÇIK (karar) | Karar sahibi |
| T-15 | Varsayım olarak duran kararlar onay bekliyor: K2 (eski owner erişimi), K3 (yeni cloud sohbeti), K6 (çok kiracılık), K11 (ekip) | AÇIK (karar) | Faz 3 öncesi kapanmalı (K2, K3) |
| T-16 | Saklanan mesaj gövdesi yok kararı (ADR-004) ile Faz 2 panel gönderim/görüntüleme ihtiyacı birlikte ele alınmadı | AÇIK | Faz 2 tasarımında ADR ile |

## Doğrulananlar (kapanmış, kanıtlı)
- Medya sertleştirme (akış sınırı, host allowlist, redirect engeli, 401 geçici): birim testleri + smoke S4–S7.
- `storage_key` yarışı: 0002 + `ON CONFLICT`; gerçek PG'de rol yetkisiyle doğrulandı.
- K5 `write_fields`, içerik sızmaması, bayat iş koruması: birim testleri + smoke S9–S11.
- Lease çitleme (0003), `upsert_note` geçişi (0004, tablo kilidi dahil): gerçek PostgreSQL 16'da SQL testleri.
- `ioredis` eksikliği: smoke testte bulundu, düzeltildi.
