import { describe, expect, it } from "vitest";

import {
  detectLanguage,
  detectTreatment,
  leadFieldsFor,
  readLeadDefaults,
} from "./lead-profile.js";

describe("yeni Lead alan seti", () => {
  it("varsayılanlar: Status, Source, Company, dil; tedavi alanı adı yoksa tedavi yazılmaz", () => {
    const config = readLeadDefaults({});
    expect(leadFieldsFor(["Merhaba, implant fiyatı ne kadar?"], config)).toEqual({
      fixed: { Company: "Fatih Clinic" },
      optional: { Lead_Status: "Yeni Başvuru", Lead_Source: "Whatsapp", Languages: "Turkish" },
    });
  });

  it("tedavi alanı env ile açılır; belirsiz dil/tedavi gönderilmez", () => {
    const config = readLeadDefaults({
      ZOHO_FIELD_TREATMENT: "İlgilenilen_Tedavi",
      ZOHO_LEAD_COMPANY: "Sahte Klinik",
    });
    expect(leadFieldsFor(["implant"], config)).toEqual({
      fixed: { Company: "Sahte Klinik" },
      optional: {
        Lead_Status: "Yeni Başvuru",
        Lead_Source: "Whatsapp",
        İlgilenilen_Tedavi: "Implant",
      },
    });
    expect(leadFieldsFor(["ok"], config).optional).toEqual({
      Lead_Status: "Yeni Başvuru",
      Lead_Source: "Whatsapp",
    });
  });

  it("boş env değeri alanı kapatır; geçersiz alan adı reddedilir", () => {
    const config = readLeadDefaults({ ZOHO_LEAD_COMPANY: "", ZOHO_FIELD_LANGUAGE: "" });
    expect(leadFieldsFor(["Merhaba, ne kadar?"], config).fixed).toEqual({});
    expect(leadFieldsFor(["Merhaba, ne kadar?"], config).optional).not.toHaveProperty("Languages");
    expect(() => readLeadDefaults({ ZOHO_FIELD_TREATMENT: "a b" })).toThrow();
  });
});

// Yalnızca uydurma, kişisel veri taşımayan örnek cümleler.
describe("dil ayıklama (yerel, ağsız)", () => {
  it.each([
    ["Merhaba, implant fiyatı ne kadar?", "Turkish"],
    ["Hello, I want veneers, how much is it?", "English"],
    ["Hallo, ich möchte Implantate, was kostet das?", "German"],
    ["Bonjour, combien coûte une couronne pour mes dents?", "French"],
    ["Hola, quiero información sobre el precio de los dientes", "Spanish"],
    ["Здравствуйте, сколько стоят виниры? Спасибо", "Russian"],
    ["Привіт, скільки коштує імплант? Дякую", "Ukrainian"],
    ["مرحبا، كم سعر زراعة الأسنان؟", "Arabic"],
    ["Γεια σας, πόσο κοστίζει η λεύκανση;", "Greek"],
    ["Dzień dobry, ile kosztuje implant? Dziękuję", "Polish"],
    ["Hej, hur mycket kostar tänder? Tack", "Swedish"],
  ])("%s → %s", (text, lang) => {
    expect(detectLanguage([text])).toBe(lang);
  });

  it.each([["ok"], ["👍"], ["123"], ["Hello"], ["jeg vil"], [""]])(
    "belirsiz '%s' → boş",
    (text) => {
      expect(detectLanguage([text])).toBeNull();
    },
  );

  it("birden çok ilk mesaj birlikte değerlendirilir", () => {
    expect(detectLanguage(["Merhaba", "diş için bilgi almak istiyorum"])).toBe("Turkish");
  });
});

describe("tedavi ayıklama (yerel, ağsız)", () => {
  it.each([
    ["Zirkonyum kaplama ne kadar?", "Zirconium"],
    ["I want a hollywood smile", "Veneers"],
    ["Ich interessiere mich für Veneers", "Veneers"],
    ["İMPLANT fiyatı", "Implant"],
    ["Сколько стоит имплантация?", "Implant"],
    ["أريد زراعة الأسنان", "Implant"],
    ["Kanal tedavisi lazım", "Root Canal"],
    ["Dişim ağrıyor", "Root Canal"],
    ["teeth whitening price", "Teeth whitening"],
    ["Отбеливание зубов", "Teeth whitening"],
    ["Yirmilik dişimi çektirmek istiyorum", "Extraction"],
    ["Ich brauche eine Füllung", "Partial Treatment"],
    ["تبييض الأسنان", "Teeth whitening"],
  ])("%s → %s", (text, treatment) => {
    expect(detectTreatment([text])).toBe(treatment);
  });

  it("hiç geçmiyorsa boş kalır (Other yazılmaz)", () => {
    expect(detectTreatment(["Merhaba, bilgi alabilir miyim?"])).toBeNull();
  });

  it("birden çok tedavi geçiyorsa belirsizdir, boş kalır", () => {
    expect(detectTreatment(["implant ve beyazlatma"])).toBeNull();
  });

  it("sözcük ortasında eşleşmez", () => {
    expect(detectTreatment(["supplanted"])).toBeNull();
  });
});
