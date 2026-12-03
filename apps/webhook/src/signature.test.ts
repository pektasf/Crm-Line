import { createHmac } from "node:crypto";

import { describe, expect, it } from "vitest";

import { isValidMetaSignature, safeEqualText } from "./signature.js";

// Yalnızca sahte sır ve sahte yük.
const SECRET = "test-app-secret";
const BODY = Buffer.from('{"object":"whatsapp_business_account","entry":[]}');

function sign(body: Buffer, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

describe("isValidMetaSignature", () => {
  it("doğru imzayı kabul eder", () => {
    expect(isValidMetaSignature(BODY, sign(BODY), SECRET)).toBe(true);
  });

  it("büyük harfli hex'i de kabul eder", () => {
    const upper = `sha256=${sign(BODY).slice("sha256=".length).toUpperCase()}`;
    expect(isValidMetaSignature(BODY, upper, SECRET)).toBe(true);
  });

  it("başka sırla atılmış imzayı reddeder", () => {
    expect(isValidMetaSignature(BODY, sign(BODY, "other-secret"), SECRET)).toBe(false);
  });

  it("tek bayt değişmiş gövdeyi reddeder", () => {
    const tampered = Buffer.from(BODY);
    tampered[0] = 0x20;
    expect(isValidMetaSignature(tampered, sign(BODY), SECRET)).toBe(false);
  });

  it.each([
    ["başlık yok", undefined],
    ["boş", ""],
    ["önek yok", sign(BODY).slice("sha256=".length)],
    ["yanlış algoritma", sign(BODY).replace("sha256=", "sha1=")],
    ["kısa hex", "sha256=abcd"],
    ["hex olmayan", `sha256=${"z".repeat(64)}`],
    ["dizi başlık", [sign(BODY), sign(BODY)]],
  ])("biçimsiz başlığı reddeder (%s)", (_name, header) => {
    expect(isValidMetaSignature(BODY, header, SECRET)).toBe(false);
  });

  it("boş sırla hiçbir imzayı kabul etmez", () => {
    expect(isValidMetaSignature(BODY, sign(BODY, ""), "")).toBe(false);
  });
});

describe("safeEqualText", () => {
  it("eşit metinler için true", () => {
    expect(safeEqualText("abc", "abc")).toBe(true);
  });

  it.each([
    ["abc", "abd"],
    ["abc", "abcd"],
    ["", "a"],
  ])("farklı metinler için false (%s, %s)", (a, b) => {
    expect(safeEqualText(a, b)).toBe(false);
  });
});
