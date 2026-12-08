import { describe, expect, it } from "vitest";

import { createWahaClient } from "./waha-client.js";

function client(status: number, body: unknown = {}) {
  const calls: string[] = [];
  const fetchFn: typeof fetch = async (url, init) => {
    calls.push(`${init?.method} ${new URL(String(url)).pathname}`);
    return calls.length === 1
      ? new Response(JSON.stringify(body), { status })
      : new Response("{}", { status: 201 });
  };
  return { calls, waha: createWahaClient("http://waha.invalid", "sahte", fetchFn) };
}

describe("WAHA istemcisi", () => {
  it("oturum yoksa oluşturup ayrıca başlatır", async () => {
    const { calls, waha } = client(404);
    await waha.connect();
    expect(calls.slice(1)).toEqual(["POST /api/sessions", "POST /api/sessions/default/start"]);
  });

  it("çıkış başarısız olsa da oturumu durdurur", async () => {
    const calls: string[] = [];
    const waha = createWahaClient("http://waha.invalid", "sahte", async (url) => {
      calls.push(new URL(String(url)).pathname);
      return new Response("{}", { status: calls.length === 1 ? 500 : 200 });
    });
    await expect(waha.logout()).rejects.toThrow("waha_http_500");
    expect(calls).toEqual(["/api/sessions/default/logout", "/api/sessions/default/stop"]);
  });

  it("profil fotoğrafını yalnızca WhatsApp sunucusundan alır", async () => {
    for (const [url, expected] of [
      ["https://pps.whatsapp.net/x.jpg", 2],
      ["https://kotu.example/x.jpg", 1],
      ["http://pps.whatsapp.net/x.jpg", 1],
    ] as const) {
      let calls = 0;
      const waha = createWahaClient("http://waha.invalid", "sahte", async () => {
        calls++;
        return calls === 1
          ? Response.json({ profilePictureURL: url })
          : new Response("x", { headers: { "content-type": "image/jpeg" } });
      });
      await waha.avatar("1@lid");
      await waha.avatar("1@lid");
      expect(calls).toBe(expected);
    }
  });

  it("başarısız oturumu yeniden başlatır", async () => {
    const { calls, waha } = client(200, { status: "FAILED" });
    await waha.connect();
    expect(calls.slice(1)).toEqual(["POST /api/sessions/default/restart"]);
  });
});
