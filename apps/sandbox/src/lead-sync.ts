import { createLeadLedger, type LeadLedger } from "./lead-ledger.js";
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

/** Ülke kodlu rakam dizisi. Ülke kodu yazılmamış yerel biçim Türkiye sayılır (K9). */
function international(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (value.trim().startsWith("+")) return digits;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return `90${digits.slice(1)}`;
  return digits.length === 10 ? `90${digits}` : digits;
}

export function createLeadSync(deps: {
  store: Pick<SandboxStore, "unlinkedChats" | "linkLead">;
  zoho: Pick<ZohoLeads, "searchByPhone" | "createLead">;
  phoneOf: (chatRef: string, session?: string) => Promise<string | null>;
  logError: (context: string, code: string) => void;
  /** Verilmezse bellekte tutulur. */
  ledger?: LeadLedger;
  now?: () => number;
  /** Öğe başına, Zoho'ya gitmeden önce sorulur (kapatma anahtarı, O2); false ise tur durur. */
  allowed?: () => boolean | Promise<boolean>;
}): LeadSync {
  const now = deps.now ?? Date.now;
  const notes = new Map<string, { text: string; retryAt: number }>();
  const ledger = deps.ledger ?? createLeadLedger();
  let running = false;
  // Hata yazısında hangi isteğin takıldığı görünsün.
  let step = "";

  const permitted = async () => (deps.allowed ? await deps.allowed() : true);

  const wait = (chatId: string, text: string, ms = RETRY_MS) =>
    notes.set(chatId, { text, retryAt: now() + ms });

  async function findOrCreate(phone: string, name: string | null): Promise<Lead | string> {
    // Zoho aramasının biçim duyarlılığı belgelenmemiş: "+90..." ve "90..." denenir.
    step = "zoho_arama";
    const lastName = (name?.trim() || `WhatsApp ${phone.slice(-4)}`).slice(0, 80);
    // Zoho araması gecikebilir: yeni açılan kayıt bir gün boyunca günlükten bağlanır.
    const known = ledger.get(phone);
    if (known?.leadId && now() - known.at < 86_400_000) return { id: known.leadId, name: lastName };
    // İki biçim de aranır: ayrı kayıtlar varsa belirsizdir, bağlanmaz.
    const results = [
      ...(await deps.zoho.searchByPhone(phone)),
      ...(await deps.zoho.searchByPhone(phone.slice(1))),
    ];
    const found = [...new Map(results.map((lead) => [lead.id, lead])).values()];
    if (found.length > 1) return "Zoho'da bu numarayla birden çok Lead var; bağlanmadı.";
    // Arama benzer değer de döndürebilir: numara ülke koduyla doğrulanmadan bağlanmaz.
    if (found[0]) {
      return found[0].phones?.some((p) => international(p) === international(phone))
        ? found[0]
        : "Zoho araması sonucundaki numara eşleşmiyor; elle kontrol edin.";
    }
    // Kimliksiz kayıt: açma gönderildi ama sonucu bilinmiyor. Tekrarlanmaz.
    if (known && !known.leadId) return "Lead açma sonucu belirsiz; Zoho'da elle kontrol edin.";
    if (ledger.countSince(now() - 3_600_000) >= HOURLY_CREATE_LIMIT) {
      return "Saatlik Lead açma sınırı doldu; bekliyor.";
    }
    if (!(await permitted())) return "Zoho kapalı (kapatma anahtarı); bekliyor.";
    step = "zoho_kayit";
    const at = now();
    // İstekten önce yazılır: yarıda kapanırsa tekrar açılmaz.
    ledger.put(phone, { at });
    try {
      const lead = await deps.zoho.createLead({ lastName, phone });
      ledger.put(phone, { at, leadId: lead.id });
      return lead;
    } catch (error) {
      // Zoho açıkça reddettiyse kayıt yoktur, sonra yeniden denenir.
      if (error instanceof ZohoError && !error.uncertain) ledger.remove(phone);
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
          // Her öğeden önce: anahtar tur ortasında açılırsa kalanlar Zoho'ya gitmez.
          if (!(await permitted())) return;
          try {
            step = "numara";
            const phone = await deps.phoneOf(chat.ref, chat.session);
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
