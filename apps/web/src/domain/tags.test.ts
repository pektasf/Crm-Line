import { describe, expect, it } from "vitest";

import type { CannedView, TagView } from "../../../sandbox/src/api-types.js";
import { matchCanned, slashQuery, tagsOf } from "./tags";

const tags: TagView[] = [
  { id: "1", name: "VIP", color: "red" },
  { id: "2", name: "Randevu", color: "blue" },
];
const canned: CannedView[] = [
  { id: "a", shared: true, title: "Karşılama", body: "Merhaba" },
  { id: "b", shared: false, title: "İlaç hatırlatma", body: "Sahte metin" },
];

describe("etiket ve hazır yanıt", () => {
  it("sohbetin etiketlerini listeden seçer, bilinmeyeni atar", () => {
    expect(tagsOf(["2", "yok"], tags).map((t) => t.name)).toEqual(["Randevu"]);
    expect(tagsOf([], tags)).toEqual([]);
  });

  it("seçici yalnız '/' ile başlayan tek sözcükte açılır", () => {
    expect(slashQuery("/")).toBe("");
    expect(slashQuery("/kar")).toBe("kar");
    expect(slashQuery("merhaba /kar")).toBeNull();
    expect(slashQuery("/kar şılama")).toBeNull();
    expect(slashQuery("")).toBeNull();
  });

  it("başlığa göre süzer (Türkçe büyük/küçük harf)", () => {
    expect(matchCanned(canned, "").map((c) => c.id)).toEqual(["a", "b"]);
    expect(matchCanned(canned, "KAR").map((c) => c.id)).toEqual(["a"]);
    expect(matchCanned(canned, "İlaç").map((c) => c.id)).toEqual(["b"]);
  });
});
