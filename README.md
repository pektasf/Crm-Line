# izgi

Sağlık kurumlarının WhatsApp sohbetlerini Zoho CRM ile takip etmesi için geliştirilen iletişim platformu. Monorepo; webhook, arka plan worker'ı, web paneli, yerel sandbox ve ortak veritabanı paketlerini içerir.

> **Durum:** `main`, MVP geliştirme tabanıdır. Sandbox yalnızca deneme WhatsApp/Zoho hesapları ve sahte verilerle yerel kullanım içindir; canlı hasta verisi, toplu/otomatik mesaj gönderimi veya dağıtım için değildir. Geliştirme kapsamı ve kapılar için [yol haritasına](docs/yol-haritasi.md), kararlar için [karar kaydına](docs/karar-kaydi.md) bakın.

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

- **Monorepo:** pnpm workspace, TypeScript, Node.js 22.12+
- `apps/sandbox/`: yerel deneme paneli ve sandbox sunucusu
- `apps/web/`: React tabanlı web arayüzü
- `apps/webhook/`: Fastify webhook servisi ve BullMQ kuyruğa alma
- `apps/worker/`: arka plan işleri, medya ve Zoho eşitleme işleri
- `packages/database/`: SQL migration'ları, veritabanı bağlantısı ve testler
- **Yerel servisler:** PostgreSQL 16, Redis 7, MinIO

Mimari kararlar ve ayrıntılı ürün belgeleri `docs/` altındadır. Geliştirme kuralları için [`AGENTS.md`](AGENTS.md) dosyasını okuyun.

## Yerel geliştirme

Gereksinimler: Node.js `>=22.12`, pnpm `12.25.1` ve Docker Compose.

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
```

`.env.example` yalnızca yerel geliştirme için sahte değerler içerir. Gerçek anahtarları, token'ları veya hasta verilerini depoya ya da testlere eklemeyin.

## Kontroller

```bash
pnpm typecheck
pnpm lint
pnpm test
```

## Güvenlik ve veri kuralları

- Yalnızca sahte/test verisi kullanın; gerçek hasta verisi, telefon numarası veya mesaj depoya, testlere ve loglara girmemelidir.
- `.env` ve gizli değerler yerelde kalmalıdır; depoya yalnızca sahte değerli `.env.example` eklenir.
- Veritabanı şemasının kaynağı `packages/database/migrations/` altındaki SQL dosyalarıdır. Var olan migration'ları değiştirmeyin; yeni migration ekleyin.
- Migration'ları otomatik çalıştırmayın. Canlı/pilot ortam ve dağıtım için ürün sahibi onayı ve ilgili faz kapıları gerekir.
- `main` korumalıdır; değişiklikler pull request ile gönderilir.
