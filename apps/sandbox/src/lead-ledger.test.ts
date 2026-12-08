import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

import { createLeadLedger } from "./lead-ledger.js";
import { createLeadSync } from "./lead-sync.js";

const file = () => ({
  path: join(mkdtempSync(join(tmpdir(), "izgi-")), "ledger.json"),
  key: randomBytes(32),
});

function sync(ledgerFile: ReturnType<typeof file>, createLead: () => Promise<never>) {
  return createLeadSync({
    store: {
      unlinkedChats: async () => [{ id: "c", ref: "1@lid", name: null }],
      linkLead: async () => {},
    },
    zoho: { searchByPhone: async () => [], createLead },
    phoneOf: async () => "+10000000001",
    logError: () => {},
    ledger: createLeadLedger(ledgerFile),
  });
}

describe("kalıcı Lead günlüğü", () => {
  it("yeniden başlatınca belirsiz açma tekrarlanmaz; numara dosyaya yazılmaz", async () => {
    const ledgerFile = file();
    const createLead = vi.fn(async (): Promise<never> => {
      throw new DOMException("zaman aşımı", "TimeoutError");
    });
    await sync(ledgerFile, createLead).run();
    const restarted = sync(ledgerFile, createLead);
    await restarted.run();
    expect(createLead).toHaveBeenCalledOnce();
    expect(restarted.note("c")).toContain("belirsiz");
    expect(readFileSync(ledgerFile.path, "utf8")).not.toContain("10000000001");
  });

  it("bozuk dosyada açılmaz", () => {
    const ledgerFile = file();
    writeFileSync(ledgerFile.path, "{bozuk");
    expect(() => createLeadLedger(ledgerFile)).toThrow();
  });
});
