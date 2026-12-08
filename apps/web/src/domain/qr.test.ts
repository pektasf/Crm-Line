import { describe, expect, it } from "vitest";

import { initialQrState, qrReducer, QR_TTL_SECONDS } from "./qr";
import type { QrState } from "./qr";

function tick(state: QrState, times: number): QrState {
  let next = state;
  for (let index = 0; index < times; index += 1) next = qrReducer(next, { type: "tick" });
  return next;
}

describe("qrReducer", () => {
  it("varsayılan süreyle aktif başlar", () => {
    expect(initialQrState()).toEqual({ phase: "active", secondsLeft: QR_TTL_SECONDS });
  });

  it("her tikte bir saniye azaltır", () => {
    expect(tick(initialQrState(3), 2)).toEqual({ phase: "active", secondsLeft: 1 });
  });

  it("süre bitince son tarafta süresi dolmuş olur", () => {
    expect(tick(initialQrState(2), 2)).toEqual({ phase: "expired" });
  });

  it("süresi dolmuş oturumda tik durumu değiştirmez", () => {
    const expired: QrState = { phase: "expired" };
    expect(qrReducer(expired, { type: "tick" })).toBe(expired);
  });

  it("yenileme sayacı başa alır", () => {
    const expired: QrState = { phase: "expired" };
    expect(qrReducer(expired, { type: "refresh" }, 10)).toEqual({ phase: "active", secondsLeft: 10 });
  });

  it("bağlanma her durumdan bağlıya geçer", () => {
    expect(qrReducer(initialQrState(), { type: "connect" })).toEqual({ phase: "connected" });
    expect(qrReducer({ phase: "expired" }, { type: "connect" })).toEqual({ phase: "connected" });
  });
});
