import { describe, expect, it } from "vitest";

import { MAX_SEND_BYTES, outgoingFile } from "./outgoing.js";

const data = Buffer.from("sahte");

describe("gönderilecek dosya", () => {
  it("türüne göre gönderim biçimini seçer", () => {
    expect(outgoingFile("image/jpeg", "a.jpg", data)?.kind).toBe("image");
    expect(outgoingFile("video/mp4", null, data)?.kind).toBe("video");
    expect(outgoingFile("audio/webm;codecs=opus", null, data)?.kind).toBe("voice");
    expect(outgoingFile("image/png", "a.png", data)).toMatchObject({ kind: "file" });
    expect(outgoingFile("application/pdf", "rapor.exe", data)?.filename).toBe("rapor.exe.pdf");
  });

  it("izinsiz türü, boş ve büyük dosyayı reddeder", () => {
    expect(outgoingFile("text/html", "a.html", data)).toBeNull();
    expect(outgoingFile("image/svg+xml", "a.svg", data)).toBeNull();
    expect(outgoingFile("application/pdf", "a.pdf", Buffer.alloc(0))).toBeNull();
    expect(outgoingFile("application/pdf", "a.pdf", Buffer.alloc(MAX_SEND_BYTES + 1))).toBeNull();
  });
});
