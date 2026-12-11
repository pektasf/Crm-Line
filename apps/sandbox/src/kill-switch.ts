/*
 * Kapatma anahtarı (K38, Faz D yerel): tek tıkla gönderimi ve Zoho yazımını durdurur.
 * Durum dosyada kalır: yeniden başlatma anahtarı kendiliğinden kapatmaz. Açıkken gönderim
 * kapısı ve Zoho turu çalışmaz; anahtar kapanınca gönderim yine KAPALI başlar (K32).
 */
import type { JsonFile } from "./json-file.js";
import type { Sender } from "./sender.js";
import { ZohoError, type ZohoLeads } from "./zoho.js";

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
    usage: (line) => sender.usage(line),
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

/**
 * Zoho çağrılarını anahtara bağlar (O2): anahtar açıkken (tur ortasında açılsa da) hiçbir yöntem
 * HTTP isteği yapmaz; "kill_switch" koduyla reddeder (istek gitmediği için belirsiz değildir).
 */
export function killableZoho(zoho: ZohoLeads, kill: KillSwitch): ZohoLeads {
  const guard =
    <A extends unknown[], R>(call: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      if (kill.active()) throw new ZohoError("kill_switch");
      return call(...args);
    };
  return {
    leadOwner: guard((id) => zoho.leadOwner(id)),
    searchByPhone: guard((phone) => zoho.searchByPhone(phone)),
    createLead: guard((input) => zoho.createLead(input)),
    updateLead: guard((id, fields) => zoho.updateLead(id, fields)),
    createNote: guard((id, note) => zoho.createNote(id, note)),
    uploadAttachment: guard((id, file) => zoho.uploadAttachment(id, file)),
  };
}
