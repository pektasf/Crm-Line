import { describe, expect, it, vi } from "vitest";

import { createZohoLeads, ZohoError } from "./zoho.js";

/** leadProbe (K45): yalnız Lead varlığı; Owner koşul değil, yalnız bilgi. */
function client(respond: () => Response) {
  const fetchFn = vi.fn(async (url: string | URL | Request) =>
    String(url).includes("/oauth/v2/token")
      ? new Response(JSON.stringify({ access_token: "sahte-erisim", expires_in: 3600 }))
      : respond(),
  ) as unknown as typeof fetch;
  return createZohoLeads(
    {
      accountsBase: "https://accounts.zoho.eu",
      apiBase: "https://www.zohoapis.eu/crm/v8",
      clientId: "sahte-istemci",
      clientSecret: "sahte-sir",
      refreshToken: "sahte-yenileme",
    },
    fetchFn,
  );
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("leadProbe", () => {
  it("200 ve kimlik eşleşirse bulunur; Owner tam/eksik ayrı bildirilir", async () => {
    const owner = { id: "9", name: "Sahte", email: "s@example.invalid" };
    expect(
      await client(() => json({ data: [{ id: "1001", Owner: owner }] })).leadProbe("1001"),
    ).toEqual({ found: true, ownerComplete: true });
    expect(
      await client(() => json({ data: [{ id: "1001", Owner: { id: "9" } }] })).leadProbe("1001"),
    ).toEqual({ found: true, ownerComplete: false });
  });

  it("kimlik eşleşmezse ya da 204 ise bulunmaz", async () => {
    expect(await client(() => json({ data: [{ id: "2002" }] })).leadProbe("1001")).toMatchObject({
      found: false,
    });
    expect(await client(() => new Response(null, { status: 204 })).leadProbe("1001")).toEqual({
      found: false,
      ownerComplete: false,
    });
  });

  it("hata güvenli kod ve HTTP durumuyla atılır; gövde taşınmaz", async () => {
    const err = await client(() =>
      json({ code: "OAUTH_SCOPE_MISMATCH", message: "gizli ayrıntı" }, 401),
    )
      .leadProbe("1001")
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ZohoError);
    expect(err).toMatchObject({ code: "OAUTH_SCOPE_MISMATCH", status: 401 });
    expect(String((err as Error).message)).not.toContain("gizli");
  });
});
