/*
 * K40: yeni Lead'in dili ve ilgilenilen tedavisi, hastanın ilk mesajlarından YEREL ve ağsız,
 * kural tabanlı çıkarılır (ADR-018). Metin hiçbir dış servise (LLM dahil) gitmez.
 * Emin olunamazsa null döner: yanlış değer yazmaktansa alan boş kalır.
 * Dönen değerler Zoho seçim listesi değerleridir (Make akışından; Zoho'da DOĞRULANACAK).
 */

export const LANGUAGES = [
  "Arabic",
  "Bosnian",
  "Czech",
  "Danish",
  "Dutch",
  "English",
  "Finnish",
  "French",
  "German",
  "Greek",
  "Hungarian",
  "Italian",
  "Norwegian",
  "Polish",
  "Portuguese",
  "Russian",
  "Spanish",
  "Swedish",
  "Turkish",
  "Ukrainian",
] as const;
export type Language = (typeof LANGUAGES)[number];

/** Boşlukla ayrılmış sözcük listesi. */
const w = (list: string) => list.split(" ");
/** "|" ile ayrılmış anahtar ifadeler (boşluk içerebilir). */
const k = (list: string) => list.split("|");

type Latin = Exclude<Language, "Arabic" | "Greek" | "Russian" | "Ukrainian">;

/** Ayırt edici sık sözcükler. Birçok dilde ortak çok kısa sözcükler (a, e, i, o, en) yoktur. */
const WORDS: Record<Latin, string[]> = {
  English: w(
    "the and is are you my me hello want would like teeth tooth price how much please thanks thank what can have for with about need interested cost",
  ),
  Turkish: w(
    "merhaba selam bir ve bu için ne kadar fiyat fiyatı diş dişler dişlerim istiyorum nasıl var mı mi mu mü teşekkürler lütfen bilgi almak hakkında randevu ben benim iyi günler olur",
  ),
  German: w(
    "der die das und ist ich nicht mit ein eine hallo guten tag zähne zahn preis wie viel kostet bitte danke möchte haben für sie mein meine wir was",
  ),
  French: w(
    "le la les est vous bonjour merci dents dent prix combien pour avec une des mon suis voudrais plaît informations coûte",
  ),
  Spanish: w(
    "el los las es yo hola gracias dientes precio cuánto cuanto favor con una quiero para buenos días información que cuesta",
  ),
  Italian: w(
    "il gli io ciao buongiorno grazie denti prezzo quanto costa vorrei mio sono salve informazioni che della",
  ),
  Portuguese: w(
    "os eu olá obrigado obrigada dentes preço quanto custa com uma quero meu bom dia informação não gostaria",
  ),
  Dutch: w(
    "de het een ik niet met hallo goedemiddag goedendag tanden tand prijs hoeveel kost alstublieft dank bedankt wil graag voor mijn wij",
  ),
  Polish: w(
    "nie jest się dzień dobry cześć zęby ząb cena ile kosztuje proszę dziękuję chcę chciałbym dla mój moje informacje jak",
  ),
  Czech: w(
    "je se já dobrý den ahoj zuby zub cena kolik stojí prosím děkuji chci chtěl pro můj informace jak",
  ),
  Hungarian: w(
    "az és egy nem van jó napot szia fogak fog ár mennyi kerül kérem köszönöm szeretnék nekem információ hogy",
  ),
  Danish: w(
    "og er jeg ikke med hej goddag tænder tand pris hvor meget koster tak vil gerne til min mit",
  ),
  Norwegian: w(
    "og er jeg ikke med hei tenner tann pris hvor mye koster takk vil gjerne til min mitt",
  ),
  Swedish: w(
    "och är jag inte med hej tänder tand pris hur mycket kostar tack vill gärna till min mitt",
  ),
  Finnish: w(
    "ja on minä ei hei moi hampaat hammas hinta paljonko kuinka maksaa kiitos haluan haluaisin minun tietoa päivää",
  ),
  Bosnian: w(
    "je ja sam ne zdravo dobar dan zubi zub cijena koliko košta molim hvala želim za sa moj informacije kako",
  ),
};

/** Ayırt edici harfler (dil başına en çok 2 puan). */
const LETTERS: Record<string, Latin[]> = {
  ğ: ["Turkish"],
  ı: ["Turkish"],
  ş: ["Turkish"],
  ß: ["German"],
  ą: ["Polish"],
  ę: ["Polish"],
  ł: ["Polish"],
  ś: ["Polish"],
  ź: ["Polish"],
  ż: ["Polish"],
  ě: ["Czech"],
  ř: ["Czech"],
  ů: ["Czech"],
  ő: ["Hungarian"],
  ű: ["Hungarian"],
  æ: ["Danish", "Norwegian"],
  ø: ["Danish", "Norwegian"],
  ã: ["Portuguese"],
  õ: ["Portuguese"],
  ñ: ["Spanish"],
  "¿": ["Spanish"],
  "¡": ["Spanish"],
  œ: ["French"],
  đ: ["Bosnian"],
};

const CYRILLIC_WORDS = {
  Russian: w(
    "здравствуйте привет сколько стоит стоят зубы цена спасибо пожалуйста что как это мне нужно хотел хотела",
  ),
  Ukrainian: w(
    "привіт вітаю скільки коштує зуби ціна дякую будь ласка що як це мені потрібно хотів хотіла",
  ),
};

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;

/** En yüksek puan en az 2 ve ikinciden en az 1 fazlaysa o dil; aksi hâlde null. */
function pick<T extends string>(scores: Map<T, number>): T | null {
  const sorted = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  const [best, second] = sorted;
  if (!best || best[1] < 2 || best[1] - (second?.[1] ?? 0) < 1) return null;
  return best[0];
}

/** Hastanın ilk mesajlarından dil; güvenilir değilse null. */
export function detectLanguage(texts: string[]): Language | null {
  const text = texts.join("\n").slice(0, 4000);
  const letters = count(text, /\p{L}/gu);
  if (letters < 2) return null;
  // Yazı sistemi: harflerin yarısından fazlası.
  if (count(text, /\p{Script=Arabic}/gu) * 2 > letters) return "Arabic";
  if (count(text, /\p{Script=Greek}/gu) * 2 > letters) return "Greek";
  const lower = text.toLowerCase();
  const tokens = lower.match(/[\p{L}']+/gu) ?? [];
  if (count(text, /\p{Script=Cyrillic}/gu) * 2 > letters) {
    const scores = new Map<"Russian" | "Ukrainian", number>([
      ["Russian", Math.min(2, new Set(lower.match(/[ыэъё]/g) ?? []).size)],
      ["Ukrainian", Math.min(2, new Set(lower.match(/[іїєґ]/g) ?? []).size)],
    ]);
    for (const token of tokens) {
      for (const lang of ["Russian", "Ukrainian"] as const) {
        if (CYRILLIC_WORDS[lang].includes(token)) scores.set(lang, scores.get(lang)! + 1);
      }
    }
    return pick(scores);
  }
  if (count(text, /\p{Script=Latin}/gu) * 2 <= letters) return null;
  const scores = new Map<Latin, number>();
  for (const token of tokens) {
    for (const [lang, words] of Object.entries(WORDS) as [Latin, string[]][]) {
      if (words.includes(token)) scores.set(lang, (scores.get(lang) ?? 0) + 1);
    }
  }
  const hinted = new Map<Latin, number>();
  for (const char of new Set(lower)) {
    for (const lang of LETTERS[char] ?? []) hinted.set(lang, (hinted.get(lang) ?? 0) + 1);
  }
  for (const [lang, n] of hinted) scores.set(lang, (scores.get(lang) ?? 0) + Math.min(2, n));
  return pick(scores);
}

export const TREATMENTS = [
  "Zirconium",
  "Veneers",
  "Implant",
  "Root Canal",
  "Teeth whitening",
  "Extraction",
  "Partial Treatment",
] as const;
export type Treatment = (typeof TREATMENTS)[number];

/*
 * Anahtar sözcükler (TR, EN, DE, AR, RU ve birkaç komşu dil). Latin ve Kiril sözcükler sözcük
 * başında eşleşir (ek alabilir); Arapça ön ek (ال) aldığı için alt dize olarak aranır.
 * "Other" hiçbir zaman seçilmez.
 */
const KEYWORDS: Record<Treatment, string[]> = {
  Zirconium: w(
    "zirkonyum zirkon zirconium zirconia kaplama crown krone kronen circonio couronne коронк цирконий циркон زركون زيركون تاج تيجان",
  ),
  Veneers: k(
    "veneer|lamina|laminate|hollywood smile|hollywood gülüş|porselen|porcelain|e-max|emax|verblendschale|keramikschale|facette|carilla|faccette|винир|вінір|فينير|ابتسامة هوليود|عدسات",
  ),
  Implant: k(
    "implant|implante|diş eksikliği|eksik diş|missing tooth|missing teeth|zahnlücke|fehlende zähne|имплант|імплант|زراعة|زرع",
  ),
  "Root Canal": k(
    "kanal tedavi|root canal|wurzelbehandlung|wurzelkanal|endodon|traitement de canal|canal radicular|лечение канал|пульпит|علاج العصب|diş ağrı|dişim ağrı|toothache|zahnschmerz|зубная боль|болит зуб|ألم الأسنان|ألم الاسنان",
  ),
  "Teeth whitening": k(
    "beyazlatma|whitening|bleaching|zahnaufhellung|blanchiment|blanqueamiento|sbiancamento|branqueamento|отбеливан|відбілюван|تبييض",
  ),
  Extraction: k(
    "diş çekimi|dişimi çek|diş çektir|yirmilik|yirmi yaş|extraction|wisdom tooth|wisdom teeth|zahn ziehen|weisheitszahn|zahnextraktion|extracción|удаление зуб|зуб мудрости|خلع|ضرس العقل",
  ),
  "Partial Treatment": k(
    "temizlik|dolgu|genel kontrol|cleaning|filling|check-up|checkup|zahnreinigung|füllung|kontrolluntersuchung|détartrage|limpieza|empaste|чистка|пломб|осмотр|تنظيف|حشوة|فحص",
  ),
};

/** Büyük/küçük harf ve Türkçe noktalı/noktasız i farkını yok sayar. */
const fold = (s: string) => s.normalize("NFC").toLowerCase().replace(/̇/g, "").replace(/ı/g, "i");

function mentions(text: string, keyword: string): boolean {
  const key = fold(keyword);
  if (!/^[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(key)) return text.includes(key);
  let at = text.indexOf(key);
  while (at !== -1) {
    // Sözcük başı: önceki karakter harf değil.
    if (at === 0 || !/\p{L}/u.test(text[at - 1]!)) return true;
    at = text.indexOf(key, at + 1);
  }
  return false;
}

/** Tek bir tedavi açıkça geçiyorsa o; hiç ya da birden çok geçiyorsa null (belirsiz). */
export function detectTreatment(texts: string[]): Treatment | null {
  const text = fold(texts.join("\n").slice(0, 4000));
  const found = TREATMENTS.filter((t) => KEYWORDS[t].some((k) => mentions(text, k)));
  return found.length === 1 ? found[0]! : null;
}

/** Yeni Lead alan ayarı (env). Boş alan adı: o alan yazılmaz. */
export interface LeadDefaults {
  company: string;
  status: string;
  source: string;
  languageField: string;
  treatmentField: string;
}

/** Zoho alan API adı; Türkçe harf içerebilir (tedavi alanının gerçek adı DOĞRULANACAK). */
const FIELD = /^\p{L}[\p{L}\p{N}_]{0,99}$/u;

export function readLeadDefaults(env: NodeJS.ProcessEnv): LeadDefaults {
  const get = (key: string, fallback: string) => env[key]?.trim() ?? fallback;
  const defaults = {
    company: get("ZOHO_LEAD_COMPANY", "Fatih Clinic").slice(0, 200),
    status: get("ZOHO_LEAD_STATUS_NEW", "Yeni Başvuru").slice(0, 120),
    source: get("ZOHO_LEAD_SOURCE", "Whatsapp").slice(0, 120),
    languageField: get("ZOHO_FIELD_LANGUAGE", "Languages"),
    // Varsayılan boş: tedavi yazımı kapalı (alan adı doğrulanana kadar).
    treatmentField: get("ZOHO_FIELD_TREATMENT", ""),
  };
  for (const field of [defaults.languageField, defaults.treatmentField]) {
    if (field && !FIELD.test(field))
      throw new Error("ZOHO_FIELD_* geçerli bir Zoho alan API adı olmalı.");
  }
  return defaults;
}

/**
 * Yeni Lead'in ek alanları. Company zorunlu olabilir (fixed); diğerleri Zoho reddederse atlanır.
 * Boş değerli alan gönderilmez.
 */
export function leadFieldsFor(
  texts: string[],
  config: LeadDefaults,
): { fixed: Record<string, string>; optional: Record<string, string> } {
  const optional: Record<string, string> = {};
  if (config.status) optional.Lead_Status = config.status;
  if (config.source) optional.Lead_Source = config.source;
  const language = config.languageField ? detectLanguage(texts) : null;
  if (language) optional[config.languageField] = language;
  const treatment = config.treatmentField ? detectTreatment(texts) : null;
  if (treatment) optional[config.treatmentField] = treatment;
  return { fixed: config.company ? { Company: config.company } : {}, optional };
}
