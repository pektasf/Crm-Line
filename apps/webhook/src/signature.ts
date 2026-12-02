import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const SIGNATURE_PATTERN = /^sha256=([0-9a-fA-F]{64})$/;

/**
 * Meta `X-Hub-Signature-256` başlığını doğrular: ham gövde üzerinden
 * HMAC-SHA256(uygulama sırrı) ve sabit zamanlı karşılaştırma
 * (docs/dogrulama/faz0-teknik-dogrulamalar.md §1).
 *
 * Gövde ayrıştırılmadan, gelen baytlar üzerinde çağrılmalıdır.
 */
export function isValidMetaSignature(
  rawBody: Buffer,
  header: string | string[] | undefined,
  appSecret: string,
): boolean {
  if (!appSecret || typeof header !== "string") return false;

  const match = SIGNATURE_PATTERN.exec(header);
  if (!match) return false;

  const received = Buffer.from(match[1]!, "hex");
  const expected = createHmac("sha256", appSecret).update(rawBody).digest();
  // Desen 64 hex karakter zorladığı için uzunluklar eşittir (32 bayt).
  return timingSafeEqual(received, expected);
}

/**
 * Uzunluğu da sızdırmadan sabit zamanlı metin karşılaştırması
 * (verify token için). İki taraf önce SHA-256 ile sabit uzunluğa indirgenir.
 */
export function safeEqualText(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a, "utf8").digest();
  const hb = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ha, hb) && a.length === b.length;
}
