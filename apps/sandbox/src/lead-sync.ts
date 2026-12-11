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
  /** Zoho reddettiği için Lead açarken atlanan ek alanlar (K40; panelde uyarı). */
  skippedFields(): string[];
}

/**
 * Yeni Lead'in ek alanları (K40). fixed: zorunlu olabilecek alanlar (Company); optional: Zoho
 * reddederse atlanabilenler (Lead_Status, Lead_Source, dil, tedavi).
 */
export interface LeadFields {
  fixed: Record<string, string>;
  optional: Record<string, string>;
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
  /** Yalnız YENİ Lead açılırken sorulur; mevcut Lead'e hiçbir alan yazılmaz. */
  leadFields?: (chatId: string) => Promise<LeadFields>;
  /**
   * Lead'i bu tur açtıysa (Zoho'da yoktu, mükerrer de değil), bağlamadan önce çağrılır:
   * ilk mesaj aktarımı kuyruğa girer (K40). Var olan Lead için çağrılmaz.
   */
  onCreated?: (chatId: string, lead: Lead) => void | Promise<void>;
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
  const skipped = new Set<string>();
  // Hata yazısında hangi isteğin takıldığı görünsün.
  let step = "";

  const permitted = async () => (deps.allowed ? await deps.allowed() : true);

  const wait = (chatId: string, text: string, ms = RETRY_MS) =>
    notes.set(chatId, { text, retryAt: now() + ms });

  /** Zoho geçersiz dediği ek alanı çıkarıp yeniden dener; Lead açmayı engellemez (K40). */
  async function create(chatId: string, lastName: string, phone: string) {
    const extra = deps.leadFields ? await deps.leadFields(chatId) : { fixed: {}, optional: {} };
    const fields = { ...extra.fixed, ...extra.optional };
    for (;;) {
      try {
        return await deps.zoho.createLead({ lastName, phone, fields: { ...fields } });
      } catch (error) {
        if (!(error instanceof ZohoError) || error.uncertain || error.status >= 500) throw error;
        if (!["INVALID_DATA", "MANDATORY_NOT_FOUND"].includes(error.code)) throw error;
        // Zoho alanı adlandırdıysa yalnız o, yoksa atlanabilen tüm alanlar çıkarılır.
        const named = error.field && Object.hasOwn(fields, error.field) ? [error.field] : null;
        const drop = named ?? Object.keys(extra.optional).filter((k) => Object.hasOwn(fields, k));
        if (drop.length === 0) throw error;
        for (const key of drop) {
          delete fields[key];
          skipped.add(key);
        }
        deps.logError("zoho_alan_atlandi", `${drop.join(",")} ${error.code}`);
      }
    }
  }

  async function findOrCreate(
    chatId: string,
    phone: string,
    name: string | null,
  ): Promise<(Lead & { created?: boolean }) | string> {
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
      const { existing, ...lead } = await create(chatId, lastName, phone);
      ledger.put(phone, { at, leadId: lead.id });
      return existing ? lead : { ...lead, created: true };
    } catch (error) {
      // Zoho açıkça reddettiyse kayıt yoktur, sonra yeniden denenir.
      if (error instanceof ZohoError && !error.uncertain) ledger.remove(phone);
      throw error;
    }
  }

  return {
    note: (chatId) => notes.get(chatId)?.text ?? null,
    skippedFields: () => [...skipped],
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
            const result = await findOrCreate(chat.id, phone, chat.name);
            if (typeof result === "string") {
              wait(chat.id, result);
              continue;
            }
            const { created, ...lead } = result;
            // Lead kimliği artık bilinir: ilk aktarım bağlamadan önce kaydedilir (K40).
            // Aktarım kaydı hatası Lead bağlamayı engellemez.
            if (created && deps.onCreated) {
              await Promise.resolve()
                .then(() => deps.onCreated!(chat.id, lead))
                .catch((e: Error) => deps.logError("ilk_aktarim", e.name));
            }
            step = "veritabani";
            await deps.store.linkLead(chat.id, lead);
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
