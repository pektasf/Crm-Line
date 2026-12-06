# Migration yürütme çizelgesi (taslak, yazılmadı)

Kaynak: ADR-006, 006a, 007, 008, 009, 010 taslak listeleri. **Kod ve migration henüz yazılmadı;** Faz 2 kodu K1–K3 kapanana kadar yazılmaz (kural 5). Kural 3: şema tek kaynağı elle SQL migration; mevcut tablo adları `0001_core.sql` ile yazım anında doğrulanacak. Son güncelleme: 2026-12-06.

## 1. Neden bu dosya
ADR'lerdeki numaralar (0005–0031) ADR'ye göre ayrılmış aralıklardı; **yürütme sırasını göstermez.** Bir migration, numarası küçük olan bir migration'ın nesnesine bağlıysa dosya numarası sırayı belirler. Aşağıdaki "Yürütme no" yazım sırasıdır; ADR'lerdeki "taslak kimlik" atıfları değişmez.

## 2. Yürütme sırası
| Yürütme no | Taslak kimlik | İçerik (özet) | Bağlı olduğu |
|---|---|---|---|
| 0005 | ADR-007 `0021` | Roller (`izgi_app` daraltma, `izgi_authz`, `izgi_lookup`), kolon GRANT, `FORCE RLS`, `authz_events`, SECURITY DEFINER iskeleti | `0001–0004` |
| 0006 | ADR-006 `0017` | 5 sabit rol CHECK, izin tabloları, `admin_ceilings`, `teams/team_members/team_scopes`, `role_assignments.approver_eligible_from`, `assigned_by` kuralı | 0005 |
| 0007 | ADR-006 `0018` | `mfa_factors`, `sessions`, `users.status=frozen`, `users.recovery_restricted_until` | 0005 |
| 0008 | ADR-006 `0020` | `invitations`, tenant tekilliği, slug (küresel UNIQUE), `platform_operators`, `support_grants`, `employee_notice_acks`, kısıtlı sohbet işareti | 0005, 0006 |
| 0009 | ADR-007 `0022` | `audit_logs` zincir alanları, `audit_chain_heads`, `audit_denied_logs`, `audit_anchors` | 0005 |
| 0010 | ADR-006a `0019` | `approval_requests`, `identity_verifications`, `custodians`, `custodian_identities`, `notification_recipients`, `erasure_cancel_requests`, CEO sayısı trigger | 0006, 0007, 0009 |
| 0011 | ADR-008 `0005` | Küresel UNIQUE'lerin tenant kapsamına çekilmesi (mesaj UNIQUE'i hariç), `webhook_events.organization_id` NULL kuralı | 0005 |
| 0012 | ADR-010 `0026` | `channel_adapter_refs`, `adapter_kind`, `channels.owner_user_id`, `webhook_events.source` CHECK | 0011 |
| 0013 | ADR-010 `0027` | `messages.channel_id`, `channel_message_id`, `UNIQUE(channel_id, channel_message_id)`, `gecmis`, `sender_ref`, `contact_identities` | 0012 |
| 0014 | ADR-008 `0006` | `chat_owner_history` (INSERT-only), `chat_owners.reason` genişlemesi | 0006 |
| 0015 | ADR-008 `0007` | `patients.zoho_*` alanları, `chat_patient_links` alanları | 0001 |
| 0016 | ADR-008 `0009` | `zoho_connections` (`secret_ref`), `widget_installs` | 0005 |
| 0017 | ADR-008 `0008` | `owner_sync_settings`, `owner_sync_limits` (tek günlük atama sayacı), `zoho_owner_events`, `owner_sync_pending`, `owner_sync_alerts` | 0014, 0016 |
| 0018 | ADR-008 `0010` | Zoho profil/rol → platform rol etiketi | 0016 |
| 0019 | ADR-008 `0011` | `chats.chat_kind`, `messages.origin` + CHECK, `zoho_record_requests`, `record_open_counters` | 0013 |
| 0020 | ADR-010 `0028` | `chats.external_chat_ref`, grup için `contact_id` NULL + CHECK, `chat_group_participants` | 0019 |
| 0021 | ADR-009 `0012` | `messages.scope_ref`, `content_alg`, `kek_version` | 0013 |
| 0022 | ADR-009 `0013` | `message_revisions` şifreli alanlar, `legal_erase` CHECK | 0021 |
| 0023 | ADR-009 `0015` | `tenant_keks`, `data_keys`, `legal_holds`, `retention_policies`, `erasure_requests`, `tenant_ingest_quotas` | 0005 |
| 0024 | ADR-009 `0014` | `webhook_events.payload_enc/epoch/scrubbed_at`, `zoho_owner_events` aynı kolonlar, `payload_epochs` | 0017, 0023 |
| 0025 | ADR-010 `0029` | `channel_sessions`, `channel_session_events`, `channel_devices`, `channel_gaps`, `channel_health`, `channel_hosts` | 0012 |
| 0026 | ADR-007 `0023` | `channel_secrets` (`secret_ref`), `channel_link_sessions`, `device_ingest_events` (dar INSERT kimliği) | 0012, 0025 |
| 0027 | ADR-010 `0030` | `channel_commands`, `channel_events`, gönderim defteri, hız sınırı, kill switch, `internal_numbers` | 0025, 0026 |
| 0028 | ADR-010 `0031` | ingest belirteç kaydı (`jti`), `gecmis_eslesme` durumları | 0026 |
| 0029 | ADR-007 `0024` | `breakglass_codes`, `breakglass_permissions`, `operator_events` | 0008, 0009 |
| 0030 | ADR-007 `0025` | 5 `lookup_*` fonksiyonu + `izgi_lookup`, KMS bütçesi ve depolama uyarı sayaçları | 0008, 0023, 0028 |
| 0031 | ADR-009 `0016` | PII kolonları şifreli + `*_bidx`, `chats.peer_cc/peer_prefix/visibility_state`, `chat_filter_rules` | 0013, 0020, 0023, 0028 (şifrelenecek tabloların hepsi var olmalı) |

Not: Taslak kimlik ADR'lerin içindeki numaradır; yazım sırasında dosya adı Yürütme no ile açılır, taslak kimlik dosyanın başlık yorumuna yazılır.

## 3. Nesne başına tek sahip
| Nesne | Sahip migration | Not |
|---|---|---|
| `messages.origin`, `chats.chat_kind` | ADR-008 `0011` | ADR-010 atıf yapar |
| `UNIQUE(channel_id, channel_message_id)` | ADR-010 `0027` | ADR-008 `0005` bu UNIQUE'i tanımlamaz |
| Günlük atama sayacı | ADR-008 `0008` `owner_sync_limits` | ADR-006 `0017`'de tanımlanmaz |
| Lead sayaç / idempotency | ADR-008 `0011` | `lead_creation_log` yok |
| `tenant_keks`, `data_keys`, `tenant_ingest_quotas` | ADR-009 `0015` | ADR-007 `0024/0025` tanımlamaz |
| KMS okuma/yazma bütçesi, depolama uyarı sayaçları | ADR-007 `0025` | **tablo adı belirlenecek** |
| `channel_secrets`, `device_ingest_events` | ADR-007 `0023` | `jti` kaydı ADR-010 `0031` |
| `zoho_connections.secret_ref` | ADR-008 `0009` | |
| `channels.owner_user_id` | ADR-010 `0026` | |
| `users.recovery_restricted_until` | ADR-006 `0018` | yalnızca SECURITY DEFINER yazar |
| `approver_eligible_from` | CEO: ADR-006 `0017` (`role_assignments`); kurtarma kişisi: ADR-006a `0019` (`custodians`) | |
| `zoho_owner_events` TTL kolonları | ADR-009 `0014` | tablo ADR-008 `0008`'de |
| Slug (küresel UNIQUE) | ADR-006 `0020` | bilinçli küresel istisna |
| PII şifreleme (ADR-010 tabloları dahil) | ADR-009 `0016` | en son |

## 4. Açık noktalar
1. KMS bütçesi/depolama sayaç tablosu adı (ADR-007 `0025`).
2. ADR-007 `0023` (`device_ingest_events`) ile ADR-010 `0031` (`jti`) sınırı yazılarak teyit edilmeli.
3. ADR-006 `0017`: `agent`/`team_lead` rol CHECK'i beş sabit ad; `roles` mevcut kolonu `0001_core.sql` ile doğrulanacak.
4. Eski `messages` satırlarında `origin` yok ve UPDATE yasak: `NOT VALID` benzeri çözüm ADR-008 [ÖNERİ]; yazımda netleşir.
5. Bu çizelge ADR değişince güncellenir; ADR'ler kanıt, burası sıradır.
