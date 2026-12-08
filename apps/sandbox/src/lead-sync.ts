import type { SandboxStore } from "./store.js";
import { ZohoError, type Lead, type ZohoLeads } from "./zoho.js";

/** Saatte en çok bu kadar yeni Lead (ADR-010 5.2 önerisi). */
const HOURLY_CREATE_LIMIT = 8;
const RETRY_MS = 60_000;

export interface LeadSync {
  /** Bağlanmamış sohbetleri sırayla işler. Eşzamanlı çağrı yok sayılır (çift Lead olmaz). */
  run(): Promise<void>;
  /** Panelde gösterilecek, sohbet başına bekleme nedeni. */
  note(chatId: string): string | null;
}

export function createLeadSync(deps: {
  store: Pick<SandboxStore, "unlinkedChats" | "linkLead">;
  zoho: ZohoLeads;
  phoneOf: (chatRef: string) => Promise<string | null>;
  logError: (context: string, code: string) => void;
  now?: () => number;
}): LeadSync {
  const now = deps.now ?? Date.now;
  const notes = new Map<string, { text: string; retryAt: number }>();
  let created: number[] = [];
  let running = false;
  // Zoho araması gecikebilir: açılan kayıt numarayla hatırlanır, sonucu belirsiz açma tekrarlanmaz.
  const byPhone = new Map<string, Lead>();
  const attempted = new Set<string>();
  // Hata yazısında hangi isteğin takıldığı görünsün.
  let step = "";

  const wait = (chatId: string, text: string, ms = RETRY_MS) =>
    notes.set(chatId, { text, retryAt: now() + ms });

  async function findOrCreate(phone: string, name: string | null): Promise<Lead | string> {
    // Zoho aramasının biçim duyarlılığı belgelenmemiş: "+90..." ve "90..." denenir.
    step = "zoho_arama";
    const known = byPhone.get(phone);
    if (known) return known;
    // İki biçim de aranır: ayrı kayıtlar varsa belirsizdir, bağlanmaz.
    const results = [
      ...(await deps.zoho.searchByPhone(phone)),
      ...(await deps.zoho.searchByPhone(phone.slice(1))),
    ];
    const found = [...new Map(results.map((lead) => [lead.id, lead])).values()];
    if (found.length > 1) return "Zoho'da bu numarayla birden çok Lead var; bağlanmadı.";
    // Arama benzer değer de döndürebilir: numara birebir (son 10 hane) doğrulanmadan bağlanmaz.
    const tail = (value: string) => value.replace(/\D/g, "").slice(-10);
    if (found[0]) {
      return found[0].phones?.some((p) => tail(p) === tail(phone))
        ? found[0]
        : "Zoho araması sonucundaki numara eşleşmiyor; elle kontrol edin.";
    }
    if (attempted.has(phone)) return "Lead açma sonucu belirsiz; Zoho'da elle kontrol edin.";
    created = created.filter((t) => now() - t < 3_600_000);
    if (created.length >= HOURLY_CREATE_LIMIT) return "Saatlik Lead açma sınırı doldu; bekliyor.";
    created.push(now());
    const lastName = (name?.trim() || `WhatsApp ${phone.slice(-4)}`).slice(0, 80);
    step = "zoho_kayit";
    attempted.add(phone);
    try {
      const lead = await deps.zoho.createLead({ lastName, phone });
      byPhone.set(phone, lead);
      return lead;
    } catch (error) {
      // Zoho açıkça reddettiyse kayıt yoktur, sonra yeniden denenir.
      if (error instanceof ZohoError) attempted.delete(phone);
      throw error;
    }
  }

  return {
    note: (chatId) => notes.get(chatId)?.text ?? null,
    async run() {
      if (running) return;
      running = true;
      try {
        for (const chat of await deps.store.unlinkedChats()) {
          if ((notes.get(chat.id)?.retryAt ?? 0) > now()) continue;
          try {
            step = "numara";
            const phone = await deps.phoneOf(chat.ref);
            if (!phone) {
              wait(chat.id, "Telefon numarası çözülemedi; Zoho'ya bağlanmadı.");
              continue;
            }
            const result = await findOrCreate(phone, chat.name);
            if (typeof result === "string") {
              wait(chat.id, result);
              continue;
            }
            step = "veritabani";
            await deps.store.linkLead(chat.id, result);
            notes.delete(chat.id);
          } catch (error) {
            const code = error instanceof ZohoError ? error.code : (error as Error).name;
            deps.logError("zoho", `${step} ${code}`);
            wait(chat.id, `Zoho hatası (${step}): ${code}`, RETRY_MS);
          }
        }
      } finally {
        running = false;
      }
    },
  };
}
