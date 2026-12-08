import { describe, expect, it, vi } from "vitest";

import { createChanges, notifying } from "./changes.js";
import type { SandboxStore } from "./store.js";

describe("anlık güncelleme sinyali", () => {
  it("yeni kayıtta tek sinyal verir; tekrar gelen mesajda ve okumada vermez", async () => {
    vi.useFakeTimers();
    const changes = createChanges();
    const listener = vi.fn();
    const off = changes.subscribe(listener);
    let isNew = true;
    const store = notifying(
      {
        save: async () => isNew,
        linkLead: async () => {},
        markRead: async () => {},
      } as unknown as SandboxStore,
      changes,
    );
    await store.save(null as never);
    await store.linkLead("c", { id: "1", name: "a" });
    vi.advanceTimersByTime(200);
    expect(listener).toHaveBeenCalledOnce();

    isNew = false;
    await store.save(null as never);
    await store.markRead("c");
    vi.advanceTimersByTime(200);
    expect(listener).toHaveBeenCalledOnce();

    off();
    changes.notify();
    vi.advanceTimersByTime(200);
    expect(listener).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
