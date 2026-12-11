import { describe, expect, it } from "vitest";

import { guardView, viewAllowed } from "./access";

describe("sayfa görünürlüğü", () => {
  it("danışman yalnız Gelen kutusu ve Hattım'ı görür", () => {
    expect(viewAllowed("inbox", "agent")).toBe(true);
    expect(viewAllowed("myline", "agent")).toBe(true);
    for (const view of ["follow", "users", "lines"] as const) {
      expect(viewAllowed(view, "agent")).toBe(false);
      expect(guardView(view, "agent")).toBe("inbox");
    }
  });

  it("kullanım kılavuzu iki role de açık; Ayarlar yalnız yöneticide", () => {
    expect(viewAllowed("guide", "agent")).toBe(true);
    expect(viewAllowed("guide", "admin")).toBe(true);
    expect(viewAllowed("settings", "agent")).toBe(false);
  });

  it("yönetici yönetim sayfalarını görür, Hattım'ı görmez", () => {
    for (const view of ["inbox", "follow", "users", "lines"] as const) {
      expect(viewAllowed(view, "admin")).toBe(true);
      expect(guardView(view, "admin")).toBe(view);
    }
    expect(guardView("myline", "admin")).toBe("inbox");
  });
});
