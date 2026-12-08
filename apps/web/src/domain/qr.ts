/** QR oturumunun yaşam döngüsü. Gerçek bağlanma yok; sayaç ve durumlar temsilidir. */

export const QR_TTL_SECONDS = 102;

export type QrState =
  | { phase: "active"; secondsLeft: number }
  | { phase: "expired" }
  | { phase: "connected" };

export type QrAction = { type: "tick" } | { type: "refresh" } | { type: "connect" };

export function initialQrState(ttl: number = QR_TTL_SECONDS): QrState {
  return { phase: "active", secondsLeft: ttl };
}

export function qrReducer(state: QrState, action: QrAction, ttl: number = QR_TTL_SECONDS): QrState {
  switch (action.type) {
    case "tick":
      if (state.phase !== "active") return state;
      if (state.secondsLeft <= 1) return { phase: "expired" };
      return { phase: "active", secondsLeft: state.secondsLeft - 1 };
    case "refresh":
      return initialQrState(ttl);
    case "connect":
      return { phase: "connected" };
  }
}
