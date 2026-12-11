import { afterEach, describe, expect, it, vi } from "vitest";

import { api } from "./api";

const CHAT = "00000000-0000-4000-8000-000000000009";

afterEach(() => vi.unstubAllGlobals());

function stubFetch() {
  const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("okundu işareti (B13)", () => {
  it("durum isteği salt okunur GET'tir; read parametresi taşımaz", async () => {
    const fetchMock = stubFetch();
    await api.state(CHAT);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/state?chat=${CHAT}`);
    expect(String(url)).not.toContain("read");
    expect((init as RequestInit | undefined)?.method ?? "GET").toBe("GET");
  });

  it("okundu ayrı POST ile işaretlenir", async () => {
    const fetchMock = stubFetch();
    await api.markRead(CHAT);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(`/api/chats/${CHAT}/read`);
    expect((init as RequestInit).method).toBe("POST");
  });
});
