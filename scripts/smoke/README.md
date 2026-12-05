# Yerel smoke test (sahte veri)

Docker'da geçici Postgres/Redis/S3 taklidi ve sahte Meta/Zoho sunucuları ile
31 kontrol çalıştırır (docs/faz1-kapanis.md §3). Gerçek token/veri yoktur.
Mevcut `pgdata` hacmine dokunmaz; farklı portlar kullanır.

Önkoşul: Docker açık, `pnpm install`, `npx tsc -p apps/worker/tsconfig.json`
ve `npx tsc -p apps/webhook/tsconfig.json` (dist üretir), 443/8443/8444/3101
portları boş.

```sh
export MSYS_NO_PATHCONV=1          # Git Bash
export SMOKE_DIR=$TEMP/izgi-smoke  # geçici dosyalar (sertifika, log)
mkdir -p $SMOKE_DIR && cp scripts/smoke/*.mjs $SMOKE_DIR/
openssl req -x509 -newkey rsa:2048 -nodes -keyout $SMOKE_DIR/key.pem \
  -out $SMOKE_DIR/cert.pem -days 2 -subj "/CN=127.0.0.1" \
  -addext "subjectAltName=IP:127.0.0.1"

docker run -d --name izgi-smoke-pg -e POSTGRES_USER=izgi -e POSTGRES_PASSWORD=smoke-local-only \
  -e POSTGRES_DB=izgi_smoke -p 127.0.0.1:55432:5432 postgres:16
docker run -d --name izgi-smoke-redis -p 127.0.0.1:56379:6379 redis:7
docker run -d --name izgi-smoke-s3 -p 127.0.0.1:19000:9090 adobe/s3mock   # minio/minio çekilemedi; Windows 58863-59262 aralığını ayırabilir, 19000 kullanılır
curl -X PUT http://127.0.0.1:19000/izgi-media                              # kova

docker cp packages/database izgi-smoke-pg:/work
docker exec izgi-smoke-pg psql -U izgi -d izgi_smoke -c "CREATE ROLE izgi_app NOLOGIN"
for f in 0001_core 0002_media_objects_storage_key_uq 0003_zoho_sync_jobs_lease_version \
  0004_zoho_upsert_note_to_write_fields; do
  docker exec -w /work/migrations izgi-smoke-pg psql -U izgi -d izgi_smoke -v ON_ERROR_STOP=1 -f $f.sql
done

(cd $SMOKE_DIR && node stubs.mjs &) ; sleep 2
NODE_EXTRA_CA_CERTS=$SMOKE_DIR/cert.pem node $SMOKE_DIR/driver.mjs   # repo kökünden
docker rm -f izgi-smoke-pg izgi-smoke-redis izgi-smoke-s3             # temizlik; stubs.mjs'i de durdur
```

Her çalıştırma temiz veritabanı ister (Redis'i `FLUSHALL`, DB'yi yeniden oluştur).
