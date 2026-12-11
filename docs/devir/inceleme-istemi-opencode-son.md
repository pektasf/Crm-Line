# İnceleme istemi: opencode (son, entegre sürüm: `release/mvp-son` (PR #62) + dilim 9 (PR #63))

Aşağıdaki bloğu opencode'a yapıştır. Doldurulacak alan yok.

---

Rol: ikinci göz; test ve inceleme (K36). **Ürün kodunu değiştirme.** Kural kaynağı `AGENTS.md`; `.env*` okuma; gerçek veri yok. Codex komutları koşar; sen **okuyarak ve yeniden hesaplayarak** incele.

Kapsam: `git fetch`, sonra `git diff origin/main...origin/feat/tasarim-9-tasarim-dili` (PR #51–#54, #56–#61 ve #63 birleşimi; #62 bunların main'e taşınan hâli). Bağlam: `docs/design/tasarim-sozlesmesi.md` (tasarım kaynağı), ADR-017, ADR-019, ADR-020, ADR-021, `docs/karar-kaydi.md` K36–K43, `docs/devir/tasarim-dilim*-notlar.md`, `docs/devir/tasarim-istemi-opus-son.md`.

Önce bak:
0. **Yetki mantığı (ADR-021, KRİTİK; Codex test koşar, sen mantığı oku):** `chat-access.ts` ve onu çağıran her uç. `none/read/send` hesabı doğru mu: mevcut sahip (`chat_owners`, `valid_to IS NULL`) esas, sahip yoksa/ekip sahipliyse hat sahibi; hattı olmayan sohbet danışmana `none`. Kapıdan önce içerik/medya/WAHA erişimi var mı (zamanlama ve içerik sızıntısı); 404 ile 403 ayrımı; `no_target` ile "yok/erişim yok" ayırt edilebiliyor mu; `ADMIN` listesinden çıkan her yolun sohbet denetimi var mı (media, reply, reply-file, avatar, info, history, state `tagIds`/`ownerHistory`); devir yarışı; `chat.open`/`access.denied` audit hız sınırı ve zincir; danışman yanıtlarında sızmaması gerekenler (ADR-021 §6). Eski sahibin açık oturumu ve SSE.
1. **Sözleşmeyle sapma:** belirteç değerleri, sınıf eşlemesi, kapsam dışı ekranların kodlanması, veride olmayan öğelerin (AI özet, pipeline, çeviri, SLA yüzdesi) çizilmesi; Hatlar "Son 24 sa. gönderim" metni ve §9 kararları (10 satırlık tablo) uygulanmış mı.
2. **Referansa yakınlık:** `Zoho-referans/vesta_os_*.tsx` ve ekran görüntülerine göre yerleşim sapmaları (kod kopyası aranmaz).
3. **Kontrast:** notlardaki en az 5 oranı WCAG formülüyle yeniden hesapla; sınırdaki çiftleri işaretle; tabloda olmayan yeni renk çiftlerini bul (BarRow dolguları, rozet tonları, danışman MyLine).
4. **Renk tek başına anlam:** bekleme, hat durumu, gönderim çubuğu ("Sınırda"), iç not / WhatsApp yanıtı ayrımı ikon + metin içeriyor mu.
5. **Hareket:** yalnız transform/opacity; `prefers-reduced-motion` tüm geçiş, animasyon ve iskelet nabzını kapatıyor mu.
6. **Erişilebilirlik:** odak halkası her zeminde, 760px altında gizlenen metnin ekran okuyucuya kalması, 44/24px hedef boyutu, danışman rail'inde gizlenen sayfalara doğrudan adresle gidişte güvenli düşüş.
7. **İşlevsel eşdeğerlik:** #60 çakışma çözümlerinde kaybolan davranış, etiket/ipucu, mobilde ulaşılamayan eylem; yönetici-yalnız eylemlerin (Müdahale et, admin notu, genel gönderim anahtarı) danışmanda çizilmemesi.
8. **Yoklama ve performans:** `use-poll` gizli sekmede duruyor, görünür olunca çalışıyor; gereksiz yeniden çizim; Raporlar sayfasında yoklama yok.
9. **Kural 1:** sahte veri dışında içerik.

Çıktı: her bulgu için `BLOCK | ORTA | DÜŞÜK`, `dosya:satır`, somut senaryo, öneri. Bulgu yoksa neyi denetlediğini yaz. Sonucu **PR #62'ye yorum** olarak bırak.
