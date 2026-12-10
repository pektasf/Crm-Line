// Sandbox yedeği (K38, Faz D yerel): DB dökümü + media klasörü + data klasörü, tek ve şifreli dosya.
// Şifreleme: scrypt ile paroladan türetilen anahtarla AES-256-GCM (dosya sonunda doğrulama etiketi).
// Sırlar ekrana basılmaz: parola gizli girilir veya IZGI_YEDEK_PAROLA ortam değişkeninden gelir.
//
//   node apps/sandbox/scripts/yedek.mjs yedekle [hedef.izgibak] [--anahtarsiz] [--db-yok]
//   node apps/sandbox/scripts/yedek.mjs geri-yukle <dosya.izgibak> --evet [--db-yok]
//
// Yalnız yerel, atılabilir sandbox içindir. Geri yükleme DB'nin üzerine yazar; önce paneli durdurun.
import { spawn } from "node:child_process";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { once } from "node:events";
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync } from "node:fs";
import { copyFile, mkdtemp, open, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const MAGIC = Buffer.from("IZGIYEDEK1\n");
const SALT = 16;
const IV = 12;
const TAG = 16;
const CHUNK = 1 << 20;
const MIN_PASSPHRASE = 12;
const NAME = /^(db\.sql|anahtar\.env|media\/[0-9a-f]{64}\.bin|data\/[A-Za-z0-9_.-]+\.json)$/;

// O3: bu durum dosyaları geri yüklenmez. Kapatma anahtarı yedek anındaki (genelde kapalı) değere
// dönmemeli; gönderim sayaçları eski değere dönüp saatlik/günlük sınırı sıfırlamamalı.
export const RESTORE_SKIP = new Set(["data/kill-switch.json", "data/send-counts.json"]);
export const shouldRestore = (name) => !RESTORE_SKIP.has(name);

const deriveKey = (passphrase, salt) =>
  new Promise((resolve, reject) =>
    scrypt(passphrase, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }, (e, k) =>
      e ? reject(e) : resolve(k),
    ),
  );

const uint16 = (n) => {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
};
const uint32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
};

/**
 * Şifreli arşiv yazar. entries: { name, stream } akışı; stream Buffer parçaları üreten
 * eşzamansız yinelenebilir olmalı. Çıktı dosyası varsa üzerine yazılmaz.
 */
export async function writeArchive(outPath, passphrase, entries) {
  mkdirSync(dirname(outPath), { recursive: true });
  const salt = randomBytes(SALT);
  const iv = randomBytes(IV);
  const cipher = createCipheriv("aes-256-gcm", await deriveKey(passphrase, salt), iv);
  // "wx": var olan dosya üzerine yazılmaz; hata burada, akış başlamadan fırlar.
  const handle = await open(outPath, "wx", 0o600);
  const out = handle.createWriteStream();
  // Tek hata dinleyicisi: yazma hatası bir sonraki yazmada fırlatılır.
  let failure = null;
  out.on("error", (e) => (failure = e));
  const write = async (buf) => {
    if (failure) throw failure;
    if (!out.write(buf)) await once(out, "drain");
  };
  const put = (plain) => write(cipher.update(plain));
  await write(Buffer.concat([MAGIC, salt, iv]));
  for await (const { name, stream } of entries) {
    const nameBytes = Buffer.from(name, "utf8");
    await put(Buffer.concat([uint16(nameBytes.length), nameBytes]));
    for await (const piece of stream) {
      const buf = Buffer.from(piece);
      for (let at = 0; at < buf.length; at += CHUNK) {
        const part = buf.subarray(at, at + CHUNK);
        await put(Buffer.concat([uint32(part.length), part]));
      }
    }
    await put(uint32(0));
  }
  await put(uint16(0));
  await write(cipher.final());
  await write(cipher.getAuthTag());
  await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
}

async function* decrypted(path, passphrase) {
  const { size } = await stat(path);
  const head = MAGIC.length + SALT + IV;
  if (size < head + TAG) throw new Error("Yedek dosyası bozuk veya kısa.");
  const fd = await open(path, "r");
  let tag;
  let header;
  try {
    header = Buffer.alloc(head);
    await fd.read(header, 0, head, 0);
    tag = Buffer.alloc(TAG);
    await fd.read(tag, 0, TAG, size - TAG);
  } finally {
    await fd.close();
  }
  if (!timingSafeEqual(header.subarray(0, MAGIC.length), MAGIC)) {
    throw new Error("Bu bir izgi yedeği değil.");
  }
  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT);
  const iv = header.subarray(MAGIC.length + SALT);
  const decipher = createDecipheriv("aes-256-gcm", await deriveKey(passphrase, salt), iv);
  decipher.setAuthTag(tag);
  if (size - TAG > head) {
    for await (const piece of createReadStream(path, {
      start: head,
      end: size - TAG - 1,
      highWaterMark: CHUNK,
    })) {
      yield decipher.update(piece);
    }
  }
  // Parola yanlışsa veya dosya değişmişse burada hata verir.
  yield decipher.final();
}

/**
 * Arşivi okur: her kayıt için { name, chunks } verir; chunks tüketilmeden sonraki kayda geçilmez.
 * Etiket doğrulaması dosyanın sonunda yapılır: veriye güvenmeden önce verifyArchive çalıştırın.
 */
export async function* readArchive(path, passphrase) {
  const it = decrypted(path, passphrase)[Symbol.asyncIterator]();
  let buf = Buffer.alloc(0);
  const need = async (n) => {
    while (buf.length < n) {
      const { value, done } = await it.next();
      if (done) throw new Error("Yedek dosyası eksik.");
      buf = Buffer.concat([buf, value]);
    }
  };
  const take = async (n) => {
    await need(n);
    const out = buf.subarray(0, n);
    buf = buf.subarray(n);
    return out;
  };
  for (;;) {
    const nameLength = (await take(2)).readUInt16BE();
    if (nameLength === 0) break;
    const name = (await take(nameLength)).toString("utf8");
    yield {
      name,
      chunks: (async function* () {
        for (;;) {
          const length = (await take(4)).readUInt32BE();
          if (length === 0) return;
          if (length > CHUNK) throw new Error("Yedek dosyası bozuk.");
          yield Buffer.from(await take(length));
        }
      })(),
    };
  }
  // Kalan veriyi tüket: son doğrulama etiketi burada denetlenir.
  for (;;) {
    const { done } = await it.next();
    if (done) break;
  }
}

const drain = async (chunks) => {
  for await (const piece of chunks) void piece;
};

/**
 * D6: db.sql psql'e verilmeden önce satır başında psql meta komutu (\! gibi) aranır. COPY veri
 * satırları (FROM stdin ... \.) atlanır; pg_dump'ın \restrict/\unrestrict satırları serbesttir.
 * SINIR: SQL ifadesinin ortasındaki meta komut ayrıştırılmaz; asıl güvence dosyanın AES-GCM ile
 * yalnız parola sahibince üretilebilmesidir (ADR-016).
 */
async function scanDump(chunks) {
  let inCopy = false;
  let rest = "";
  const check = (line) => {
    if (inCopy) {
      if (line === "\\.") inCopy = false;
      return;
    }
    if (line.startsWith("\\") && !/^\\(un)?restrict [A-Za-z0-9]+$/.test(line)) {
      throw new Error("Yedekteki db.sql psql meta komutu içeriyor; geri yüklenmez.");
    }
    if (/^COPY\s.+\sFROM\s+stdin\b/i.test(line)) inCopy = true;
  };
  for await (const piece of chunks) {
    rest += piece.toString("latin1");
    let at;
    while ((at = rest.indexOf("\n")) >= 0) {
      check(rest.slice(0, at).replace(/\r$/, ""));
      rest = rest.slice(at + 1);
    }
  }
  if (rest) check(rest);
}

/** Tüm arşivi çözüp etiketi doğrular; hiçbir şey yazmaz. Kayıt adları ve sayısı döner. */
export async function verifyArchive(path, passphrase) {
  const names = [];
  for await (const { name, chunks } of readArchive(path, passphrase)) {
    if (!NAME.test(name)) throw new Error("Yedekte beklenmeyen kayıt var; geri yüklenmez.");
    names.push(name);
    if (name === "db.sql") await scanDump(chunks);
    else await drain(chunks);
  }
  return names;
}

/**
 * D6 (TOCTOU): doğrulama ile geri yükleme aynı dosyayı iki kez okumasın diye arşiv, yalnız
 * kullanıcıya açık (0700) geçici dizine kopyalanır; doğrulama ve yükleme bu kopyadan yapılır.
 */
export async function stageArchive(file) {
  const dir = await mkdtemp(join(tmpdir(), "izgi-geri-yukle-"));
  const path = join(dir, "yedek.izgibak");
  try {
    await copyFile(file, path);
  } catch (error) {
    await rm(dir, { recursive: true, force: true });
    throw error;
  }
  return { path, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

// ---------------------------------------------------------------- komut satırı

const root = fileURLToPath(new URL("..", import.meta.url));

async function askHidden(prompt) {
  if (!process.stdin.isTTY) throw new Error("Parola için IZGI_YEDEK_PAROLA tanımlayın.");
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  let value = "";
  return new Promise((resolve) => {
    const onData = (chunk) => {
      for (const ch of chunk.toString("utf8")) {
        if (ch === "\r" || ch === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        if (ch === "\u0003") process.exit(130);
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    process.stdin.on("data", onData);
  });
}

async function passphrase(confirm) {
  const given = process.env.IZGI_YEDEK_PAROLA;
  const first = given ?? (await askHidden("Yedek parolası: "));
  if (first.length < MIN_PASSPHRASE) {
    throw new Error(`Yedek parolası en az ${MIN_PASSPHRASE} karakter olmalı.`);
  }
  if (confirm && given === undefined && (await askHidden("Yedek parolası (tekrar): ")) !== first) {
    throw new Error("Parolalar aynı değil.");
  }
  return first;
}

function compose() {
  const envFile = `${root}.env.local`;
  if (!existsSync(envFile))
    throw new Error("apps/sandbox/.env.local yok: önce setup.mjs çalıştırın.");
  process.loadEnvFile(envFile);
  return ["compose", "--env-file", envFile, "-f", `${root}docker-compose.yml`];
}

/** DB dökümü: pg_dump çıktısı akıtılır; ekrana yalnız docker'ın hata iletisi düşer. */
async function* dump() {
  const child = spawn(
    "docker",
    [
      ...compose(),
      "exec",
      "-T",
      "db",
      "pg_dump",
      "-U",
      "izgi",
      "-d",
      "izgi_sandbox",
      "--no-owner",
      "--clean",
      "--if-exists",
    ],
    { stdio: ["ignore", "pipe", "inherit"] },
  );
  const exit = new Promise((resolve) => child.once("close", resolve));
  yield* child.stdout;
  if ((await exit) !== 0) throw new Error("pg_dump başarısız (kaplar çalışıyor mu?).");
}

async function* files(dir, prefix, pattern) {
  const names = existsSync(dir) ? (await readdir(dir)).filter((f) => pattern.test(f)) : [];
  for (const name of names.sort()) {
    yield {
      name: `${prefix}/${name}`,
      stream: createReadStream(join(dir, name), { highWaterMark: CHUNK }),
    };
  }
}

async function* entries({ withDb, withKey }) {
  if (withDb) yield { name: "db.sql", stream: dump() };
  if (withKey) {
    // Yalnız içerik anahtarı: yedek bu anahtar olmadan çözülemez. Dosya parolayla şifrelidir.
    const line = readFileSync(`${root}.env.local`, "utf8")
      .split(/\r?\n/)
      .find((l) => l.startsWith("SANDBOX_CONTENT_KEY="));
    if (line) yield { name: "anahtar.env", stream: [Buffer.from(`${line}\n`)] };
  }
  yield* files(`${root}media`, "media", /^[0-9a-f]{64}\.bin$/);
  yield* files(`${root}data`, "data", /^[A-Za-z0-9_.-]+\.json$/);
}

const stamp = () =>
  new Date().toISOString().replace(/[-:]/g, "").replace(/\..*/, "").replace("T", "-");

async function backup(args) {
  const out = args.find((a) => !a.startsWith("--")) ?? `${root}yedek/izgi-${stamp()}.izgibak`;
  const pass = await passphrase(true);
  await writeArchive(
    out,
    pass,
    entries({ withDb: !args.includes("--db-yok"), withKey: !args.includes("--anahtarsiz") }),
  );
  process.stdout.write(`Yedek yazıldı: ${out}\n`);
  process.stdout.write(
    "Parolayı ve dosyayı ayrı yerlerde saklayın; parola kaybolursa dosya açılamaz.\n",
  );
}

async function restore(args) {
  const file = args.find((a) => !a.startsWith("--"));
  if (!file || !existsSync(file)) throw new Error("Yedek dosyası bulunamadı.");
  if (!args.includes("--evet")) {
    throw new Error(
      "Geri yükleme veritabanının ve media/data klasörlerinin üzerine yazar. Paneli durdurup --evet ile yeniden çalıştırın.",
    );
  }
  const pass = await passphrase(false);
  const staged = await stageArchive(file);
  try {
    await restoreFrom(staged.path, pass, args);
  } finally {
    await staged.cleanup();
  }
}

async function restoreFrom(file, pass, args) {
  const names = await verifyArchive(file, pass).catch((e) => {
    if (/authenticate/i.test(e.message)) throw new Error("Parola yanlış veya dosya bozuk.");
    throw e;
  });
  process.stdout.write(`Doğrulandı: ${names.length} kayıt.\n`);
  const useDb = !args.includes("--db-yok");
  for await (const { name, chunks } of readArchive(file, pass)) {
    if (!NAME.test(name)) throw new Error("Beklenmeyen kayıt.");
    if (!shouldRestore(name)) {
      await drain(chunks);
      process.stdout.write(`Atlandı (durum dosyası, geri yüklenmez): ${name}\n`);
      continue;
    }
    if (name === "db.sql") {
      if (!useDb) {
        await drain(chunks);
        continue;
      }
      const psql = spawn(
        "docker",
        [
          ...compose(),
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
          "-q",
        ],
        { stdio: ["pipe", "ignore", "inherit"] },
      );
      const exit = new Promise((resolve) => psql.once("close", resolve));
      await pipeline(chunks, psql.stdin);
      if ((await exit) !== 0) throw new Error("DB geri yükleme başarısız.");
      process.stdout.write("Veritabanı geri yüklendi.\n");
    } else if (name === "anahtar.env") {
      // Çalışan .env.local'a dokunulmaz; anahtar ayrı dosyaya yazılır, elle birleştirilir.
      const parts = [];
      for await (const c of chunks) parts.push(c);
      await writeFile(`${root}.env.anahtar-yedek`, Buffer.concat(parts), { mode: 0o600 });
      process.stdout.write(
        "İçerik anahtarı apps/sandbox/.env.anahtar-yedek dosyasına yazıldı; SANDBOX_CONTENT_KEY satırını .env.local'a elle taşıyın.\n",
      );
    } else {
      const target = join(root, name);
      mkdirSync(dirname(target), { recursive: true });
      await pipeline(chunks, createWriteStream(target, { mode: 0o600 }));
    }
  }
  process.stdout.write("Geri yükleme bitti.\n");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [command, ...args] = process.argv.slice(2);
  try {
    if (command === "yedekle") await backup(args);
    else if (command === "geri-yukle") await restore(args);
    else process.stdout.write("Kullanım: yedek.mjs yedekle [hedef] | geri-yukle <dosya> --evet\n");
  } catch (error) {
    process.stderr.write(`Hata: ${error.message}\n`);
    process.exitCode = 1;
  }
}
