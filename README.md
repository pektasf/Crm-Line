# izgi

Sağlık kurumlarının WhatsApp sohbetlerini Zoho CRM ile takip etmesi için geliştirilen iletişim platformu. Monorepo; webhook, arka plan worker'ı, web paneli, yerel sandbox ve ortak veritabanı paketlerini içerir.

> **Durum (2026-12-11):** Sandbox MVP hattı (`apps/sandbox` + `apps/web`; QR izleme, deneme Zoho Lead bağı, elle yanıt, kullanıcı/hat, danışman erişimi, raporlar, tasarım dili v2) `main`'de tamamdır. Bu hat yalnızca deneme WhatsApp/Zoho hesapları ve sahte verilerle **yerel** kullanım içindir; canlı hasta verisi, toplu/otomatik gönderim veya dağıtım için değildir. Üretim hattı (`apps/webhook`, `apps/worker`) Faz 1 kodunda kalır; faz kapıları ve pilot kapıları açıktır. Ayrıntı: [takip](docs/takip.md) ("Proje neredeyiz"), [pilot kapıları](docs/devir/pilot-kapilari.md), [yol haritası](docs/yol-haritasi.md), [karar kaydı](docs/karar-kaydi.md).

## Depoyu ve tüm branch'leri alma

Yeni bir kopya oluşturmak için:

```bash
git clone https://github.com/pektasf/Crm-Line.git
cd Crm-Line
git branch -a
```

Mevcut kopyayı güncellemek ve GitHub'daki branch listesini eşitlemek için:

```bash
git fetch --all --prune
git switch main
git pull --ff-only origin main
git branch -r
```

Bir remote branch üzerinde çalışmaya başlamak için `BRANCH_ADI` yerine `git branch -r` çıktısındaki adı yazın:

```bash
git switch --track origin/BRANCH_ADI
```

Branch'leri fetch etmek onları `main` ile birleştirmez. Bir branch'teki değişiklikleri `main`'e almak için pull request açılmalıdır.

## Teknoloji ve bileşenler

- **Monorepo:** pnpm `12.25.1` workspace, TypeScript, Node.js `>=22.12`
- `apps/sandbox/`: yerel deneme sunucusu (Fastify, `127.0.0.1:3100`), WAHA ile QR hat bağlantısı, deneme Zoho bağlantısı ([README](apps/sandbox/README.md))
- `apps/web/`: React + Vite panel; sandbox sunucusunun arayüzü ([README](apps/web/README.md))
- `apps/webhook/`: üretim hattı Fastify webhook servisi ve BullMQ kuyruğa alma
- `apps/worker/`: üretim hattı arka plan işleri, medya ve Zoho eşitleme
- `packages/database/`: elle yazılmış SQL migration'ları (`0001`–`0007`), bağlantı ve testler
- **Yerel servisler:** kök `docker-compose.yml` (PostgreSQL 16, Redis 7, MinIO; üretim hattı geliştirmesi için); sandbox kendi `apps/sandbox/docker-compose.yml` dosyasını kullanır

## Yerel çalıştırma

Gereksinimler: Node.js `>=22.12`, Docker (Compose). pnpm kurulu değilse her komutta `npx --yes pnpm@12.25.1 ...` kullanın (aşağıdaki biçim); `corepack enable` sonrası doğrudan `pnpm ...` da olur.

**Sandbox paneli** (depo kökünden, Docker açık; ayrıntı ve Zoho/WAHA ayarları [apps/sandbox/README.md](apps/sandbox/README.md)):

```bash
npx --yes pnpm@12.25.1 install
node apps/sandbox/scripts/setup.mjs                  # sırları üretir, kapları başlatır, boş sandbox DB'sine migration uygular
npx --yes pnpm@12.25.1 --filter @izgi/sandbox build  # apps/web arayüzünü de derler
npx --yes pnpm@12.25.1 --filter @izgi/sandbox start  # http://127.0.0.1:3100
```

`setup.mjs`, `apps/sandbox/.env.local` dosyasını üretir; bu dosya paylaşılmaz ve commit edilmez. `0006`/`0007` migration'ları insan onayıyla uygulanır (sandbox README "Zoho").

**Web paneli (`apps/web`)** ayrı sunulmaz; sandbox `build` adımıyla derlenip `127.0.0.1:3100`'den sunulur. Yalnız arayüzü derlemek için `npx --yes pnpm@12.25.1 --filter @izgi/web build`. `--filter @izgi/web dev` (Vite) betiği vardır ama `/api` vekili tanımlı değildir; geliştirme sunucusuyla canlı veri akışı **doğrulanacak**.

**Üretim hattı (`apps/webhook`, `apps/worker`)** için kök servisler:

```bash
cp .env.example .env     # yalnız sahte değerler
docker compose up -d
```

Bu hattın uçtan uca yerel çalıştırma adımları bu README'de **doğrulanmadı** (doğrulanacak); migration'lar otomatik uygulanmaz.

## Kontroller

```bash
npx --yes pnpm@12.25.1 typecheck
npx --yes pnpm@12.25.1 lint
npx --yes pnpm@12.25.1 format:check
npx --yes pnpm@12.25.1 test
npx --yes pnpm@12.25.1 --filter @izgi/web build
```

CI (`.github/workflows/ci.yml`) her PR'da gizli bilgi taraması, typecheck, lint, format ve test koşar. Veritabanı testleri yalnız atılabilir yerel DB adresi verilince koşar: sandbox için `IZGI_SANDBOX_TEST_DATABASE_URL` (yerel `izgi_sandbox_test`), worker için `IZGI_TEST_DATABASE_URL`. Gerçek veritabanına bağlanmayın.

## Dizin haritası

```
apps/        sandbox, web (MVP hattı); webhook, worker (üretim hattı)
packages/    database (migrations/, bağlantı, testler)
scripts/     smoke/
docs/
  adr/                     mimari kararlar (ADR-001 … ADR-021)
  karar-kaydi.md           ürün kararları (K1 … K43)
  takip.md                 ertelenen işler, riskler, aşama durumu
  yol-haritasi.md          fazlar ve kapılar
  mvp-plan.md              sandbox MVP planı
  design/                  tasarım sözleşmesi, tasarım dili v2
  devir/                   devir notları, pilot kapıları, inceleme ve tasarım istemleri
  dogrulama/               dış bilgi (Meta, Zoho) doğrulamaları
  inceleme/                inceleme raporları
  rapor/                   uçtan uca rapor v2.1
```

Başlıca bağlantılar: [ADR'ler](docs/adr/), [karar kaydı](docs/karar-kaydi.md), [tasarım sözleşmesi](docs/design/tasarim-sozlesmesi.md), [pilot kapıları](docs/devir/pilot-kapilari.md), [takip](docs/takip.md).

## Güvenlik ve veri

Kurallar [`AGENTS.md`](AGENTS.md)'de; burada tekrarlanmaz. Kısaca: depoda, testlerde ve loglarda **gerçek veri yoktur** (yalnız sahte veri); `.env`, `.env.local` ve gizli dosyalar **commit edilmez**, depoya yalnız sahte değerli `.env.example` girer; migration'lar otomatik çalıştırılmaz.

## Katkı akışı

1. `origin/main`'den yeni dal açın; `main`'e doğrudan push yoktur.
2. Değişiklikten sonra yukarıdaki kontrolleri koşun; PR'ı `main` tabanlı açın (şablon: `.github/pull_request_template.md`), özet ve test sonucunu yazın.
3. İnceleme (K36): Codex ve opencode test/inceleme yapar, bulgular PR'a yazılmadan birleştirilmez. İstemler: [`docs/devir/inceleme-istemi-codex-son.md`](docs/devir/inceleme-istemi-codex-son.md), [`docs/devir/inceleme-istemi-opencode-son.md`](docs/devir/inceleme-istemi-opencode-son.md).
4. Kritik alanlar (yetki, audit, Zoho, WhatsApp, şema) insan gözden geçirmesi olmadan birleştirilmez. Görev disiplini ve ajan rolleri: [`AGENTS.md`](AGENTS.md).
