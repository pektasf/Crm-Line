import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

/* scripts/yedek.mjs derlenmez; dinamik içe aktarma tür denetimine girmez. */
interface Yedek {
  writeArchive(
    path: string,
    pass: string,
    entries: AsyncIterable<{ name: string; stream: Iterable<Buffer> }>,
  ): Promise<void>;
  verifyArchive(path: string, pass: string): Promise<string[]>;
  readArchive(
    path: string,
    pass: string,
  ): AsyncGenerator<{ name: string; chunks: AsyncIterable<Buffer> }>;
}

const PASS = "sahte-yedek-parolasi";
const SECRET = "SAHTE-ICERIK-ANAHTARI-123";
const media = "a".repeat(64);
let dir: string;
let yedek: Yedek;

async function* sample() {
  yield { name: "anahtar.env", stream: [Buffer.from(`SANDBOX_CONTENT_KEY=${SECRET}\n`)] };
  // 2,5 MiB: birden çok parçaya bölünür.
  yield { name: `media/${media}.bin`, stream: [Buffer.alloc(2_500_000, 7)] };
  yield { name: "data/kill-switch.json", stream: [Buffer.from('{"on":false}')] };
}

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "izgi-yedek-"));
  const path = fileURLToPath(new URL("../scripts/yedek.mjs", import.meta.url));
  yedek = (await import(/* @vite-ignore */ `file://${path.replace(/\\/g, "/")}`)) as Yedek;
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("yedek.mjs", { timeout: 30_000 }, () => {
  it("şifreli yazar, düz metin sızdırmaz, geri okur ve doğrular", async () => {
    const file = join(dir, "a.izgibak");
    await yedek.writeArchive(file, PASS, sample());
    expect(readFileSync(file).includes(SECRET)).toBe(false);
    expect(await yedek.verifyArchive(file, PASS)).toEqual([
      "anahtar.env",
      `media/${media}.bin`,
      "data/kill-switch.json",
    ]);
    const sizes: Record<string, number> = {};
    for await (const { name, chunks } of yedek.readArchive(file, PASS)) {
      let n = 0;
      for await (const c of chunks) n += c.length;
      sizes[name] = n;
    }
    expect(sizes[`media/${media}.bin`]).toBe(2_500_000);
    expect(sizes["data/kill-switch.json"]).toBe(12);
  });

  it("yanlış parolada ve değiştirilmiş dosyada hata verir", async () => {
    const file = join(dir, "b.izgibak");
    await yedek.writeArchive(file, PASS, sample());
    await expect(yedek.verifyArchive(file, "baska-parola-12345")).rejects.toThrow();
    const bytes = readFileSync(file);
    const at = bytes.length - 40;
    bytes[at] = (bytes[at] ?? 0) ^ 1;
    writeFileSync(join(dir, "c.izgibak"), bytes);
    await expect(yedek.verifyArchive(join(dir, "c.izgibak"), PASS)).rejects.toThrow();
  });

  it("var olan dosyanın üzerine yazmaz ve yabancı kayıt adını reddeder", async () => {
    const file = join(dir, "d.izgibak");
    await yedek.writeArchive(file, PASS, sample());
    await expect(yedek.writeArchive(file, PASS, sample())).rejects.toThrow();
    const bad = join(dir, "e.izgibak");
    await yedek.writeArchive(
      bad,
      PASS,
      (async function* () {
        yield { name: "../../etc/kotu", stream: [Buffer.from("x")] };
      })(),
    );
    await expect(yedek.verifyArchive(bad, PASS)).rejects.toThrow(/beklenmeyen/);
  });
});
