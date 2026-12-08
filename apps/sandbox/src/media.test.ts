import { randomBytes } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { createMediaStore, downloadName, MAX_MEDIA_BYTES } from "./media.js";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "izgi-media-"));
});
afterAll(() => rm(dir, { recursive: true, force: true }));

function setup(body: () => Response, quotaBytes?: number) {
  const fetchFn = vi.fn<typeof fetch>(async () => body());
  const store = createMediaStore({
    dir,
    key: randomBytes(32),
    wahaBase: "http://waha.invalid",
    apiKey: "sahte",
    logError: vi.fn(),
    fetchFn,
    ...(quotaBytes === undefined ? {} : { quotaBytes }),
  });
  return { store, fetchFn };
}

const jpeg = (text: string) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(text)]);

const source = (extra = {}) => ({
  url: "http://kotu.example/api/files/a.jpg",
  mimetype: "image/jpeg",
  filename: null,
  ...extra,
});

describe("medya", () => {
  it("kendi WAHA adresinden indirir, şifreli yazar ve geri okur", async () => {
    const { store, fetchFn } = setup(() => new Response(jpeg("sahte resim")));
    const saved = (await store.fetch("waha:1", source()))!;
    expect(fetchFn).toHaveBeenCalledWith("http://waha.invalid/api/files/a.jpg", expect.anything());
    expect((await readFile(join(dir, `${saved.key}.bin`))).includes("sahte")).toBe(false);
    expect((await store.read(saved.key)).subarray(3).toString()).toBe("sahte resim");
  });

  it("izinsiz tür, yabancı yol, büyük dosya ve hatada null döner", async () => {
    const html = setup(() => new Response("x"));
    expect(await html.store.fetch("2", source({ mimetype: "text/html" }))).toBeNull();
    expect(await html.store.fetch("3", source({ url: "http://w/api/sessions" }))).toBeNull();
    expect(html.fetchFn).not.toHaveBeenCalled();
    const big = setup(() => new Response(new Uint8Array(MAX_MEDIA_BYTES + 1)));
    expect(await big.store.fetch("4", source())).toBeNull();
    const down = setup(() => {
      throw new TypeError("ag");
    });
    expect(await down.store.fetch("5", source())).toBeNull();
  });

  it("içeriği beyan edilen türe uymayan dosyayı almaz", async () => {
    const { store } = setup(() => new Response("<html><script>x()</script>"));
    expect(await store.fetch("taklit", source())).toBeNull();
  });

  it("indirme adının uzantısını türden zorlar", () => {
    expect(downloadName("fatura.pdf.exe", "application/pdf")).toBe("fatura.pdf.exe.pdf");
    expect(downloadName("a‮fdp.exe", "application/pdf")).toBe("afdp.exe.pdf");
    expect(downloadName("rapor.PDF", "application/pdf")).toBe("rapor.pdf");
    expect(downloadName(null, "application/pdf")).toBe("belge.pdf");
  });

  it("kota dolunca almaz, tekrar gelen olay dosyanın üzerine yazmaz", async () => {
    expect(await setup(() => new Response(jpeg("x")), 1).store.fetch("kota", source())).toBeNull();
    const { store } = setup(() => new Response(jpeg("ilk")));
    const first = (await store.fetch("tekrar", source()))!;
    const bytes = await readFile(join(dir, `${first.key}.bin`));
    await store.fetch("tekrar", source());
    expect(await readFile(join(dir, `${first.key}.bin`))).toEqual(bytes);
  });

  it("dosya adı olmayan anahtarla yol dışına çıkmaz", async () => {
    await expect(setup(() => new Response()).store.read("../x")).rejects.toThrow("bad_media_key");
  });
});
