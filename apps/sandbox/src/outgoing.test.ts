import { describe, expect, it } from "vitest";

import { MAX_SEND_BYTES, outgoingFile } from "./outgoing.js";

const data = Buffer.from("sahte");
const bytes = (...parts: (string | number[])[]) =>
  Buffer.concat(parts.map((p) => (typeof p === "string" ? Buffer.from(p) : Buffer.from(p))));
const jpeg = bytes([0xff, 0xd8, 0xff]);
const mp4 = bytes([0, 0, 0, 24], "ftypisom");
const webm = bytes([0x1a, 0x45, 0xdf, 0xa3]);
const png = bytes([0x89], "PNG");
const pdf = bytes("%PDF-1.7");

describe("gönderilecek dosya", () => {
  it("türüne göre gönderim biçimini seçer", () => {
    expect(outgoingFile("image/jpeg", "a.jpg", jpeg)?.kind).toBe("image");
    expect(outgoingFile("video/mp4", null, mp4)?.kind).toBe("video");
    expect(outgoingFile("audio/webm;codecs=opus", null, webm)?.kind).toBe("voice");
    expect(outgoingFile("image/png", "a.png", png)).toMatchObject({ kind: "file" });
    expect(outgoingFile("application/pdf", "rapor.exe", pdf)?.filename).toBe("rapor.exe.pdf");
  });

  it("içeriği türüne uymayan dosyayı reddeder", () => {
    expect(outgoingFile("application/pdf", "a.pdf", data)).toBeNull();
    expect(outgoingFile("image/jpeg", "a.jpg", pdf)).toBeNull();
  });

  it("izinsiz türü, boş ve büyük dosyayı reddeder", () => {
    expect(outgoingFile("text/html", "a.html", data)).toBeNull();
    expect(outgoingFile("image/svg+xml", "a.svg", data)).toBeNull();
    expect(outgoingFile("application/pdf", "a.pdf", Buffer.alloc(0))).toBeNull();
    expect(outgoingFile("application/pdf", "a.pdf", Buffer.alloc(MAX_SEND_BYTES + 1))).toBeNull();
  });
});
