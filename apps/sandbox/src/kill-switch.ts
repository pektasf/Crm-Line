/*
 * Kapatma anahtarı (K38, Faz D yerel): tek tıkla gönderimi ve Zoho yazımını durdurur.
 * Durum dosyada kalır: yeniden başlatma anahtarı kendiliğinden kapatmaz. Açıkken gönderim
 * kapısı ve Zoho turu çalışmaz; anahtar kapanınca gönderim yine KAPALI başlar (K32).
 */
import type { JsonFile } from "./json-file.js";
import type { Sender } from "./sender.js";

export interface KillState {
  on: boolean;
  at: string | null;
}

export interface KillSwitch {
  active(): boolean;
  state(): KillState;
  set(on: boolean): void;
}

export function createKillSwitch(file: JsonFile<KillState>, now = () => new Date()): KillSwitch {
  let current = file.load();
  return {
    active: () => current.on,
    state: () => current,
    set(on) {
      if (on === current.on) return;
      current = { on, at: now().toISOString() };
      file.save(current);
    },
  };
}

/** Anahtar açıkken gönderim kapısı kapalıdır ve açılamaz. */
export function killable(sender: Sender, kill: KillSwitch): Sender {
  return {
    enabled: () => !kill.active() && sender.enabled(),
    setEnabled: (value) => sender.setEnabled(value && !kill.active()),
    send: async (chatId, text) => (kill.active() ? "off" : sender.send(chatId, text)),
    sendFile: async (chatId, file) => (kill.active() ? "off" : sender.sendFile(chatId, file)),
  };
}

/** Anahtarı değiştirir; açarken gönderim kapısını da kapatır (kapanınca kendiliğinden açılmaz). */
export function engage(kill: KillSwitch, sender: Sender, on: boolean): void {
  kill.set(on);
  if (on) sender.setEnabled(false);
}
