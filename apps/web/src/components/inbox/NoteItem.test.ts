import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NoteItem } from "./NoteItem";

const render = (text: string, extra: object = {}) =>
  renderToStaticMarkup(
    createElement(NoteItem, {
      note: {
        id: "1",
        author: "Sahte Yazar",
        mine: true,
        visibility: "team",
        text,
        createdAt: "2026-01-01T10:00:00Z",
        ...extra,
      },
    }),
  );

describe("iç not çizimi", () => {
  it("HTML içeren metni düz metin olarak çizer (XSS)", () => {
    const html = render('<img src=x onerror="alert(1)"><script>alert(1)</script>');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });

  it("silme düğmesi yoktur (notlar silinmez)", () => {
    expect(render("x")).not.toContain("Sil");
    expect(render("x")).not.toContain("<button");
  });

  it("yazar adı da kaçışlanır; yönetici notu işaretlenir", () => {
    const html = render("x", { author: "<b>Sahte</b>", visibility: "admin" });
    expect(html).not.toContain("<b>");
    expect(html).toContain("Yalnız yönetici");
  });
});
