import { describe, expect, it } from "vitest";

import * as lazyPages from "./pages";
import * as staticPages from "./pages-static";

// vite.config.ts tek dosya derlemesinde pages.ts yerine pages-static.ts'i koyar; adlar aynı olmalı.
describe("sayfa modülleri", () => {
  it("tembel ve statik modül aynı adları dışa aktarır", () => {
    expect(Object.keys(staticPages).sort()).toEqual(Object.keys(lazyPages).sort());
  });
});
