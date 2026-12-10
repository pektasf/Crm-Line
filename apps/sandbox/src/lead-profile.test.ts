import { describe, expect, it } from "vitest";

import { detectLanguage, detectTreatment } from "./lead-profile.js";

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
