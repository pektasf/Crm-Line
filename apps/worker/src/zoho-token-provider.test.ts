import { describe, expect, it, vi } from "vitest";

import { createZohoTokenProvider, ZohoAuthError } from "./zoho-token-provider.js";
import { ZohoTransientError } from "./zoho-client.js";

// Sahte hesaplar sunucusu: gerçek Zoho'ya, client secret'a veya refresh token'a istek atılmaz.
const ACCOUNTS = "https://accounts.example.test";
const BASE = {
  accountsBase: ACCOUNTS,
  clientId: "sahte-client-id",
  clientSecret: "sahte-client-secret",
  refreshToken: "sahte-refresh-token",
};

function ok(token: string, expiresIn = 3600) {
  return new Response(
    JSON.stringify({
      access_token: token,
      api_domain: "https://www.zohoapis.example.test",
      token_type: "Bearer",
      expires_in: expiresIn,
    }),
    { status: 200 },
  );
}

function clock(start = Date.parse("2026-12-05T10:00:00Z")) {
  let t = start;
  return { now: () => new Date(t), advance: (ms: number) => void (t += ms) };
}

describe("createZohoTokenProvider", () => {
  it("POST /oauth/v2/token'a form gövdesiyle refresh_token isteği atar; sırlar URL'de olmaz", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(ok("tok-1"));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl });

    await expect(provider.getAccessToken()).resolves.toBe("tok-1");

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(url).toBe(`${ACCOUNTS}/oauth/v2/token`);
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("content-type")).toBe(
      "application/x-www-form-urlencoded",
    );
    const body = new URLSearchParams(String(init?.body));
    expect(Object.fromEntries(body)).toEqual({
      grant_type: "refresh_token",
      refresh_token: BASE.refreshToken,
      client_id: BASE.clientId,
      client_secret: BASE.clientSecret,
    });
  });

  it("token süresi dolana kadar önbellekten verir", async () => {
    const c = clock();
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(ok("tok-1"));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl, now: c.now });

    await provider.getAccessToken();
    c.advance(30 * 60_000);
    await provider.getAccessToken();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("bitişe pay kalınca (varsayılan 5 dk) yeniler", async () => {
    const c = clock();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok("tok-1"))
      .mockResolvedValueOnce(ok("tok-2"));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl, now: c.now });

    await expect(provider.getAccessToken()).resolves.toBe("tok-1");
    c.advance(56 * 60_000); // 3600 sn ömrün 4 dk'sı kaldı
    await expect(provider.getAccessToken()).resolves.toBe("tok-2");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("eşzamanlı çağrılar tek yenileme yapar (10 dk'da 10 token sınırı)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => {
      await gate;
      return ok("tok-1");
    });
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl });

    const calls = [provider.getAccessToken(), provider.getAccessToken(), provider.getAccessToken()];
    release();
    await expect(Promise.all(calls)).resolves.toEqual(["tok-1", "tok-1", "tok-1"]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("invalidate: reddedilen token önbellekteyse siler, farklıysa dokunmaz", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok("tok-1"))
      .mockResolvedValueOnce(ok("tok-2"));
    const c = clock();
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl, now: c.now });

    await provider.getAccessToken();
    c.advance(120_000);
    provider.invalidate("baska-eski-token"); // başkası zaten yeniledi: yenileme tetiklenmez
    await expect(provider.getAccessToken()).resolves.toBe("tok-1");
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    provider.invalidate("tok-1");
    await expect(provider.getAccessToken()).resolves.toBe("tok-2");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("yeni alınmış token 401'le geçersiz kılınmaya çalışılırsa yenileme tetiklenmez (10 dk/10 token sınırı)", async () => {
    const c = clock();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(ok("tok-1"))
      .mockResolvedValueOnce(ok("tok-2"));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl, now: c.now });

    await provider.getAccessToken();
    c.advance(5_000);
    provider.invalidate("tok-1"); // kalıcı 401 (ör. yanlış kapsam): her işte yenileme yapılmaz
    await expect(provider.getAccessToken()).resolves.toBe("tok-1");
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    c.advance(60_000);
    provider.invalidate("tok-1");
    await expect(provider.getAccessToken()).resolves.toBe("tok-2");
  });

  it.each([
    ["HTTP 400 + invalid_code", 400, { error: "invalid_code" }, "oauth_invalid_code"],
    ["HTTP 200 + error", 200, { error: "invalid_client" }, "oauth_invalid_client"],
    [
      "kısıtlama (Access Denied)",
      400,
      { error: "Access Denied", status: "failure" },
      "oauth_rejected",
    ],
    ["gövdesiz 500", 500, undefined, "oauth_http_500"],
  ])("hata (%s) yalnızca kod taşıyan geçici hata olur", async (_n, status, body, code) => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(body === undefined ? null : JSON.stringify(body), { status }),
      );
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl });

    const error = await provider.getAccessToken().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoTransientError);
    // T-19/B12: kimlik bilgisi hatası önek yerine sınıfla tanınır.
    expect(error).toBeInstanceOf(ZohoAuthError);
    expect((error as ZohoTransientError).code).toBe(code);
    const text = String((error as Error).message) + JSON.stringify(error);
    for (const secret of [BASE.clientSecret, BASE.refreshToken, BASE.clientId]) {
      expect(text).not.toContain(secret);
    }
  });

  it.each([301, 302, 307, 308])(
    "HTTP %i yönlendirmesi izlenmez; sırlar başka hosta gitmez",
    async (status) => {
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(null, { status, headers: { location: "https://evil.example/steal" } }),
        );
      const provider = createZohoTokenProvider({ ...BASE, fetchImpl });

      await expect(provider.getAccessToken()).rejects.toMatchObject({
        code: "oauth_redirect_blocked",
      });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      expect(fetchImpl.mock.calls[0]![1]?.redirect).toBe("manual");
    },
  );

  it("ağ hatası oauth_network olur", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed"));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl });
    const error = await provider.getAccessToken().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ZohoAuthError);
    expect(error).toMatchObject({ code: "oauth_network" });
  });

  it("başarısız yenilemeden sonra bekleme süresinde yeniden istek atmaz (sınır korunur)", async () => {
    const c = clock();
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: "invalid_code" }), { status: 400 }),
      )
      .mockResolvedValueOnce(ok("tok-1"));
    const provider = createZohoTokenProvider({
      ...BASE,
      fetchImpl,
      now: c.now,
      failureCooldownMs: 30_000,
    });

    await expect(provider.getAccessToken()).rejects.toMatchObject({ code: "oauth_invalid_code" });
    c.advance(10_000);
    const cooled = await provider.getAccessToken().catch((e: unknown) => e);
    expect(cooled).toBeInstanceOf(ZohoAuthError);
    expect(cooled).toMatchObject({ code: "oauth_invalid_code" });
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    c.advance(30_000);
    await expect(provider.getAccessToken()).resolves.toBe("tok-1");
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("yanıtta access_token/expires_in yoksa hata verir; önbelleğe yazmaz", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify({ foo: 1 }), { status: 200 }));
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl });
    await expect(provider.getAccessToken()).rejects.toMatchObject({
      code: "oauth_invalid_response",
    });
  });

  it("yenilemede dönebilecek refresh_token'ı kullanmaz/saklamaz (dokümanda belirtilmemiş)", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          JSON.stringify({ access_token: "tok-1", expires_in: 3600, refresh_token: "yeni-rt" }),
          { status: 200 },
        ),
      );
    const c = clock();
    const provider = createZohoTokenProvider({ ...BASE, fetchImpl, now: c.now });
    await provider.getAccessToken();
    c.advance(120_000);
    provider.invalidate("tok-1");
    await provider.getAccessToken().catch(() => undefined);
    const second = new URLSearchParams(String(fetchImpl.mock.calls[1]![1]?.body));
    expect(second.get("refresh_token")).toBe(BASE.refreshToken);
  });

  describe("lease signal (T-19/B12)", () => {
    it("iptal edilmiş signal ile token istenmez; kimlik hatası sayılmayan geçici hata döner", async () => {
      const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(ok("tok-1"));
      const provider = createZohoTokenProvider({ ...BASE, fetchImpl });
      const controller = new AbortController();
      controller.abort();

      const error = await provider.getAccessToken(controller.signal).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ZohoTransientError);
      expect(error).not.toBeInstanceOf(ZohoAuthError);
      expect(error).toMatchObject({ code: "aborted" });
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("bekleyen yenilemede iptal yalnız o çağıranı bırakır; ortak istek ve diğerleri sürer", async () => {
      let resolveFetch: (r: Response) => void = () => undefined;
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockReturnValue(new Promise<Response>((resolve) => (resolveFetch = resolve)));
      const provider = createZohoTokenProvider({ ...BASE, fetchImpl });
      const controller = new AbortController();

      const leased = provider.getAccessToken(controller.signal).catch((e: unknown) => e);
      const other = provider.getAccessToken();
      controller.abort();

      expect(await leased).toMatchObject({ code: "aborted" });
      resolveFetch(ok("tok-1"));
      await expect(other).resolves.toBe("tok-1");
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      // İptal bekleme süresi (cooldown) başlatmaz: sonraki çağrı önbellekten alır.
      await expect(provider.getAccessToken()).resolves.toBe("tok-1");
    });
  });
});
