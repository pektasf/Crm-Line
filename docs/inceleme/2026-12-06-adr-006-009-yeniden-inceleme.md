# ADR-006..009 bağımsız güvenlik yeniden incelemesi (security, 2026-12-06)

Kapsam: ADR-006/007/008/009 (K17–K21 revizyonu), çapraz kontrol ADR-010 ve `0001_core.sql`. Kod/migration yok; kapanışlar tasarım düzeyindedir. Dış bilgi doğrulanmış sayılmadı.

## Önceki bulgular (özet)
- KAPANDI (tasarım): Y-2, Y-3, O-3, D-1, D-2.
- KISMEN: K-1, K-2, K-3 (tasarım var, migration yok; `0001_core.sql:576-583` hâlâ geniş UPDATE), K-4, Y-1, Y-4, Y-5, Y-6, O-1, O-2, O-4, O-5, O-6, O-7, D-4.
- AÇIK: Y-7 (K18 kapsamı, hukuk), D-3, D-5 (hosting/KMS/TSA seçilmedi).
- ADR-008 revizyon notundaki "Kapandı" ifadeleri abartılı.

## Yeni bulgular
**Kritik**
- K-1: İkinci CEO ve kurtarma kişisinin kimliği doğrulanmıyor; tek CEO'lu tenantta sahte ikinci hesapla onay atlatılır (ADR-006 4c, 7d-f, 11). Öneri: tenant dışı doğrulama, kişi başına tek onay, yeni onaylayıcı için 7 gün yaşlandırma, ilk dönemde `content.view_restricted`/`chat.send_new` kapalı.
- K-2: Kurtarma dolaylı içerik erişimidir; custodian kimlik havuzu tanımsız (ADR-006 3e, 11c; ADR-007 K10). Öneri: kurtarma sonrası 72 saat içerik/dışa aktarma/gönderim kapalı, custodian için ayrı WebAuthn kimliği, bildirim bağımsız kanala.
**Yüksek**
- Y-1: İki CEO'lu tenantta şüpheli CEO dondurulamaz/çıkarılamaz (11a değişmezi).
- Y-2: `auto` owner + "yalnızca sahibi olduklarım" kapsamı Zoho'dan kayar; test 4 totolojik (ADR-006 1c-d, ADR-008 C-3, Açık 2).
- Y-3: Davet alt küme kuralı yeni devretme yolu; ilk WebAuthn kaydı davet bağıyla yapılır; ikinci kanal kodu yalnızca CEO/Admin için.
- Y-4: Crypto-shredding çelişkili: sarılı DEK konumu (ADR-009 A-2 vs A-9/C-5), DEK kapsamı bağ sonrası değişiyor, imha defteri DB'de, telefon/ad düz, Zoho kopyası kapsam dışı.
- Y-5: Kişisel/üçüncü kişi verisi Zoho'ya akar; merge + `auto` ile başka danışmanın görüşüne girer; ad üzerinden yanlış eşleşme olasılığı; CRM'e kaçışsız metin (ADR-008 A-3, ADR-010 5).
- Y-6: Widget kimliği kanıtı tanımsız (`zoho_proof` [doğrulanacak]); kanıt yoksa widget içerik göstermemeli.
**Orta:** O-1 onay kaydının WebAuthn kanıtı saklanmalı; O-2 küresel UNIQUE (`users.email`, `channels.phone_e164`, `wa_message_id`) tenant/kanal kapsamına; O-3 bağlam öncesi aramalar için dar SECURITY DEFINER; O-4 gelen trafik/depolama/KMS kotası; O-5 break-glass (b) kapsamı geniş; O-6 audit "tenant doğrulayabilir" iddiası HMAC ile tutarsız; O-7 `audit.view` redakte içeriği okumamalı; O-8 imha/legal hold izinleri ve tenant kapatma; O-9 geçmiş senkron Lead üretmemeli (ADR-008/010 çelişkisi); O-10 Zoho bildirim ucu amplifikasyon/oran sınırı; O-11 tenant kaydı/davet e-postası kötüye kullanımı.
**Düşük/tutarlılık:** migration numaraları çakışıyor (0012–0016, 0018, 0019); `messages.origin` değerleri ve Lead sınırları ADR'ler arasında farklı; `lead.triage`/`link.review` adı (K19 sadeleştirmesiyle iptal); bayat atıflar; ADR-010 8 "ADR-008 suggest" (artık `auto`); karar-kaydi K8/K15 son cümleleri bayat.

## Durum
Bu bulgular ADR revizyon turuna girdi (T-30). Düzeltmeden sonra `security` yeniden inceleyecek.
