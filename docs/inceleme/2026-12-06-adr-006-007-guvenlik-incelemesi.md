# ADR-006 / ADR-007 güvenlik ve KVKK incelemesi (security ajanı, 2026-12-06)

Kapsam: ADR-006, ADR-007 (taslak), ADR-002, K12–K15, `0001_core.sql`, rapor v2.1 §10.2/§13. Yazan ile denetleyen farklıdır. Bulgular özetlenmiştir; her biri ADR revizyonunda kapatılıp `security` tarafından yeniden incelenecek. "Doğrulanacak" işaretliler resmî kaynakla teyit edilmemiştir (kural 9). Durum sütunu ADR revizyonu sırasında güncellenir.

## Kritik
| # | Bulgu | Öneri (özet) | Durum |
|---|---|---|---|
| K-1 | Zoho owner senkronu, "yetkiyi yalnızca CEO/Admin verir" kuralını atlatır (Zoho'da owner değiştiren biri platformda erişim kazanır; MFA/step-up/audit'e girmez) | Sync yalnızca öneri üretsin veya yalnızca zaten yetkili kullanıcılar arasında uygulansın; erişim = izin ∩ kapsam (owner izin vermez); `source=zoho_sync` audit | AÇIK |
| K-2 | Owner atama/handover fiilen erişim devri; "devretme yok" ile çelişir (`chat_grants.granted_by` herhangi biri olabilir) | Sınır ADR'de yazılsın: yalnızca kendi kapsamında ve alıcı zaten `chat.view` sahibiyse, veya `chat_grants` yalnızca `grant.manage` ile yazılsın; DB'de zorlansın | AÇIK |
| K-3 | `izgi_app` yetki/kimlik tablolarını (`users`, `role_assignments`, `chat_grants`, `channels`…) serbestçe UPDATE edebilir; tek SQL enjeksiyonu CEO yapabilir, MFA kapatabilir | Kolon düzeyi GRANT, yetki olay tablosu (INSERT-only), dar roller, yetki tablolarına DB audit | AÇIK |
| K-4 | Break-glass: kapsamı sınırsız, iki kişi tanımsız, dondurma suistimali, 24 saat MFA sıfırlama zayıf, "son CEO" değişmezi CHECK ile olmaz (write skew) | Oturum yalnızca "CEO hesabını kurtar" işlevleri; M-of-N (N≥3), onaylayan kimlikler; dondurulanlar sayıya dahil değil; org kilidi/SERIALIZABLE | AÇIK |

## Yüksek
| # | Bulgu | Durum |
|---|---|---|
| Y-1 | CEO'nun kendine/başkasına yetki vermesi yalnızca bildirimle korunuyor (tespit edici, önleyici değil); CEO örtük yetkileri listelenmemiş | AÇIK |
| Y-2 | Admin tavanı boşlukları: alt küme kuralı yok, Admin CEO hesabına (e-posta/MFA/askı) dokunabilir mi, alarm/çapa ayarı değişimi, varsayılan tavan | AÇIK |
| Y-3 | Audit zinciri şemada yok: `organization_id`, `reason`, `actor_type`, `key_id`, `hash_version` eksik; bigserial/now() sıralama, fork önleme, reddedilen eylem kaybı, fail-closed, kanonik serileştirme | AÇIK |
| Y-4 | HMAC anahtarı uygulamada, çapa 24 saat, çapa imzası aynı anahtar, doğrulayıcı CEO'dan bağımsız değil, rotasyon, "uyum sorumlusu" tanımsız | AÇIK |
| Y-5 | Alan şifreleme: tek uygulama anahtarı, çözme çağrısı denetimi, hasta/sohbet başına DEK (crypto-shredding için), `content_hash` sözlük saldırısı, arama sızıntısı, diğer alanlar şifresiz | AÇIK |
| Y-6 | QR oturum sırları (hat klonlama), eşleştirme QR'ı taşıyıcı kimlik bilgisi (`channel.link` izni yok), worker DB yolu, telefondan yazılan mesajlar audit dışı | AÇIK |
| Y-7 | KVKK: QR'dan tüm trafik (hasta olmayan üçüncü kişiler), özel nitelikli veri işleme dayanağı (m.6), aydınlatma, çalışan izleme (yazılı onay zayıf dayanak), yurt dışı aktarım (m.9), ilgili kişi hakları, saklama. **Hukuk teyidi gerekir** | AÇIK |

## Orta / Düşük (özet)
- O-1 dışa aktarma kanalları ve giden mesajla sızdırma (yeni numaraya serbest gönderim ayrı yetki; TOCTOU), filigran sınırları. O-2 widget oturumu MFA'yı sağlamıyor, `zoho_user_id` eşlemesi. O-3 MFA kayıt/sıfırlama, WebAuthn zorunlu, oturum iptali. O-4 şema–ADR uyumsuzlukları (roller CHECK'i CEO/Admin içermiyor, izin tabloları yok, `assigned_by NULL`). O-5 küresel UNIQUE kısıtları (`wa_message_id`, `client_message_id`, `email`, `phone_e164`). O-6 webhook: geçersiz imzalı gövde saklama (DoS), TTL için DELETE yok, UPDATE ile arındırma yedek/WAL'da iz bırakır. O-7 ihlal bildirimi/olay müdahale runbook.
- D-1 oturum süreleri sayısal değil. D-2 CEO/Admin eşik muafiyeti. D-3 CI'da sahte veri doğrulaması. D-4 audit okuma özyinelemesi. D-5 hosting ve anahtar aracı seçilmeden K-4/Y-4/Y-5 uygulanamaz.

## Doğrulanacak dış bilgiler
KVKK Kurul ihlal bildirim süresi ve özel nitelikli veri tedbirleri; m.9 aktarım rejimi; şirketin m.6/3 "sağlık hizmeti sunan" sayılması ve çalışan izleme dayanağı; Meta/WAHA imza başlıkları; WhatsApp mesaj kimliği benzersizliği; bağlı cihaz listesinin programatik denetimi; KMS/HSM ve zaman damgası sağlayıcısı (Türkiye); medyada görünmez filigran etkinliği.

## Sonraki adım
ADR-006/007 revizyonu (K-1…K-4 önce, sonra Y-3/Y-4) + gerekli migration taslakları; hazır olunca `security` yeniden inceler. Yeni migration yazımı insan onayı ve faz kapısı kuralına tabidir (kural 3, 5).
