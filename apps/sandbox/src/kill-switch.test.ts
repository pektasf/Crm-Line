import { describe, expect, it, vi } from "vitest";

import { createKillSwitch, engage, killable, killableZoho, type KillState } from "./kill-switch.js";
import { createSender } from "./sender.js";

function setup() {
  let saved: KillState = { on: false, at: null };
  const file = { load: () => saved, save: vi.fn((v: KillState) => void (saved = v)) };
  const kill = createKillSwitch(file, () => new Date("2026-01-01T10:00:00Z"));
  const sendText = vi.fn(async () => {});
  const inner = createSender<string>({
    target: async () => "111@lid",
    sendText,
    sendMedia: async () => {},
    logError: () => {},
  });
  return { kill, file, sendText, inner, sender: killable(inner, kill) };
}

describe("kapatma anahtarı", () => {
  it("açıkken gönderim kapısı açılamaz ve gönderim yapılmaz", async () => {
    const { kill, sender, inner, sendText } = setup();
    sender.setEnabled(true);
    expect(await sender.send("c", "merhaba")).toBe("sent");
    engage(kill, inner, true);
    expect(sender.enabled()).toBe(false);
    sender.setEnabled(true);
    expect(sender.enabled()).toBe(false);
    expect(await sender.send("c", "merhaba")).toBe("off");
    expect(sendText).toHaveBeenCalledTimes(1);
  });

  it("anahtar kapanınca gönderim kendiliğinden açılmaz", () => {
    const { kill, sender, inner } = setup();
    sender.setEnabled(true);
    engage(kill, inner, true);
    engage(kill, inner, false);
    expect(sender.enabled()).toBe(false);
  });

  it("durum dosyada kalır; yeniden başlatma anahtarı kapatmaz", () => {
    const first = setup();
    first.kill.set(true);
    const again = createKillSwitch({ load: () => first.file.load(), save: () => {} });
    expect(again.active()).toBe(true);
    expect(again.state().at).toBe("2026-01-01T10:00:00.000Z");
  });
});

describe("killableZoho (O2)", () => {
  it("anahtar açıkken hiçbir Zoho yöntemi isteğe gitmez", async () => {
    const { kill } = setup();
    const inner = {
      leadOwner: vi.fn(async () => null),
      searchByPhone: vi.fn(async () => []),
      createLead: vi.fn(async () => ({ id: "1", name: "Sahte" })),
      updateLead: vi.fn(async () => {}),
      createNote: vi.fn(async () => "n1"),
      uploadAttachment: vi.fn(async () => "a1"),
    };
    const zoho = killableZoho(inner, kill);
    await zoho.searchByPhone("+10000000001");
    expect(inner.searchByPhone).toHaveBeenCalledOnce();
    kill.set(true); // tur ortasında
    await expect(zoho.createLead({ lastName: "x", phone: "1" })).rejects.toMatchObject({
      code: "kill_switch",
      uncertain: false,
    });
    await expect(zoho.updateLead("1", {})).rejects.toThrow();
    await expect(zoho.leadOwner("1")).rejects.toThrow();
    await expect(zoho.searchByPhone("1")).rejects.toThrow();
    await expect(zoho.createNote("1", { title: "t", content: "c" })).rejects.toThrow();
    await expect(
      zoho.uploadAttachment("1", { name: "a.png", mime: "image/png", data: Buffer.alloc(1) }),
    ).rejects.toThrow();
    expect(inner.createNote).not.toHaveBeenCalled();
    expect(inner.uploadAttachment).not.toHaveBeenCalled();
    expect(inner.createLead).not.toHaveBeenCalled();
    expect(inner.updateLead).not.toHaveBeenCalled();
    expect(inner.leadOwner).not.toHaveBeenCalled();
    expect(inner.searchByPhone).toHaveBeenCalledOnce();
  });
});
