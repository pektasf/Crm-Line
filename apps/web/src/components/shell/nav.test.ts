import { describe, expect, it } from "vitest";

import { navFor } from "./nav";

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
});
