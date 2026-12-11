import { describe, expect, it } from "vitest";

import { navFor, railCurrent, viewLabel } from "./nav";

describe("yan menü", () => {
  it("danışman yalnız Gelen kutusu ve Hattım'ı görür (yönetim sayfaları gizli)", () => {
    expect(navFor("agent").map((n) => n.view)).toEqual(["inbox", "myline"]);
  });
  it("yönetici altı yönetim bölümünü görür (Hattım yok)", () => {
    expect(navFor("admin").map((n) => n.view)).toEqual([
      "inbox",
      "follow",
      "lines",
      "users",
      "reports",
      "settings",
    ]);
  });
  it("kılavuz yan menüde değil; yöneticide Ayarlar vurgulanır, kırıntı adı var", () => {
    expect(navFor("agent").some((n) => n.view === "guide")).toBe(false);
    expect(railCurrent("guide", "admin")).toBe("settings");
    expect(railCurrent("guide", "agent")).toBe("guide");
    expect(railCurrent("lines", "admin")).toBe("lines");
    expect(viewLabel("guide")).toBe("Kullanım kılavuzu");
  });
});
