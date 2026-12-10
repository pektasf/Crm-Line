// Yerel kurtarma: unutulan yönetici/kullanıcı parolasını sıfırlar (ADR-013).
// YALNIZ bu bilgisayardaki sandbox veritabanında, Docker kabı üzerinden çalışır; ağ ucu açmaz.
// Kullanım (depo kökünden):
//   node apps/sandbox/scripts/parola-sifirla.mjs --liste          # hesapları listeler (parola yok)
//   node apps/sandbox/scripts/parola-sifirla.mjs <e-posta>        # geçici parola üretir ve yazdırır
// Geçici parola yalnız bu çıktıda görünür; girişten sonra "Parolamı değiştir" ile değiştirin.
// Not: bu yol uygulama audit'ine yazmaz (veritabanı sahibi olarak çalışır). Sıfırlanan hesabın
// tüm oturumları kapanır. Giriş kilidi bellektedir: sunucuyu yeniden başlatınca açılır.
import { execFileSync } from "node:child_process";
import { randomBytes, scrypt } from "node:crypto";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const envFile = `${root}.env.local`;
if (!existsSync(envFile)) {
  process.stderr.write("apps/sandbox/.env.local yok; önce setup.mjs çalıştırın.\n");
  process.exit(1);
}
process.loadEnvFile(envFile);

const psql = (sqlText) =>
  execFileSync(
    "docker",
    [
      "compose",
      "--env-file",
      envFile,
      "-f",
      `${root}docker-compose.yml`,
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      "izgi",
      "-d",
      "izgi_sandbox",
      "-v",
      "ON_ERROR_STOP=1",
      "-qtA",
      "-F",
      " | ",
    ],
    { input: sqlText, stdio: ["pipe", "pipe", "inherit"], encoding: "utf8" },
  ).trim();

const arg = process.argv[2];
if (!arg) {
  process.stderr.write("Kullanım: parola-sifirla.mjs --liste | <e-posta>\n");
  process.exit(1);
}

if (arg === "--liste") {
  process.stdout.write(
    `${psql(`SELECT u.email, u.full_name, u.status,
      CASE WHEN EXISTS (SELECT 1 FROM role_assignments a JOIN roles r ON r.id = a.role_id
        WHERE a.user_id = u.id AND a.valid_to IS NULL AND r.code = 'super_admin')
        THEN 'yönetici' ELSE 'danışman' END
      FROM users u JOIN user_credentials c ON c.user_id = u.id ORDER BY u.email;`)}\n`,
  );
  process.exit(0);
}

const email = arg.trim().toLowerCase();
// E-posta SQL'e girer: yalnız güvenli karakterler kabul edilir.
if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email) || email.length > 200) {
  process.stderr.write("Geçersiz e-posta biçimi.\n");
  process.exit(1);
}

// Uygulamadaki biçimle aynı: base64(salt):base64(scrypt(parola, salt, 32)).
const salt = randomBytes(16);
const password = randomBytes(12).toString("base64url"); // 16 karakter
const key = await new Promise((resolve, reject) =>
  scrypt(password, salt, 32, (e, k) => (e ? reject(e) : resolve(k))),
);
const hash = `${salt.toString("base64")}:${key.toString("base64")}`;

const done = psql(`WITH t AS (
    SELECT u.id FROM users u JOIN user_credentials c ON c.user_id = u.id
    WHERE lower(u.email) = '${email}' AND u.status = 'active'
  ), p AS (
    UPDATE user_credentials SET password_hash = '${hash}', updated_at = now()
    WHERE user_id IN (SELECT id FROM t) RETURNING user_id
  ), s AS (
    UPDATE user_sessions SET revoked_at = now()
    WHERE user_id IN (SELECT user_id FROM p) AND revoked_at IS NULL RETURNING 1
  )
  SELECT count(*) FROM p;`);

if (done !== "1") {
  process.stderr.write("Etkin hesap bulunamadı (e-postayı --liste ile kontrol edin).\n");
  process.exit(1);
}
process.stdout.write(
  `Parola sıfırlandı: ${email}\nGeçici parola: ${password}\n` +
    "Tüm oturumları kapandı. Giriş kilidi varsa sunucuyu yeniden başlatın; girişten sonra parolayı değiştirin.\n",
);
