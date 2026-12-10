import { describe, expect, it } from "vitest";

import { placeGaps } from "./gap-marks.js";
import { createLineWatch, type LineWatchState } from "./line-watch.js";

function setup() {
  let time = Date.parse("2026-01-01T10:00:00Z");
  let saved: LineWatchState = {};
  const file = {
    load: () => saved,
    save: (v: LineWatchState) => void (saved = structuredClone(v)),
  };
  const make = () => createLineWatch(file, () => new Date(time));
  return { make, advance: (min: number) => (time += min * 60_000), file };
}

describe("kopukluk aralıkları", () => {
  it("hiç bağlanmamış hat için aralık açmaz", () => {
    const { make, advance } = setup();
    const watch = make();
    watch.observe("h", "SCAN_QR_CODE");
    advance(10);
    watch.observe("h", "SCAN_QR_CODE");
    expect(watch.gaps("h")).toEqual([]);
  });

  it("bağlantı kopunca açar, dönünce kapatır", () => {
    const { make, advance } = setup();
    const watch = make();
    watch.observe("h", "WORKING");
    advance(1);
    watch.observe("h", "FAILED");
    advance(5);
    watch.observe("h", "FAILED");
    expect(watch.gaps("h")).toEqual([{ from: "2026-01-01T10:01:00.000Z", to: null, kind: "line" }]);
    advance(1);
    watch.observe("h", "WORKING");
    expect(watch.gaps("h")).toEqual([
      { from: "2026-01-01T10:01:00.000Z", to: "2026-01-01T10:07:00.000Z", kind: "line" },
    ]);
  });

  it("panel kapalıyken geçen süreyi aralık yapar ve yeniden başlatmada korur", () => {
    const { make, advance } = setup();
    make().observe("h", "WORKING");
    advance(30);
    const again = make();
    again.observe("h", "WORKING");
    expect(again.gaps("h")).toEqual([
      { from: "2026-01-01T10:00:00.000Z", to: "2026-01-01T10:30:00.000Z", kind: "panel" },
    ]);
  });

  it("panel kapalıyken kopan hattın aralığı son görülen andan başlar", () => {
    const { make, advance } = setup();
    make().observe("h", "WORKING");
    advance(20);
    const again = make();
    again.observe("h", "STOPPED");
    expect(again.gaps("h")[0]).toMatchObject({ from: "2026-01-01T10:00:00.000Z", to: null });
    // Aynı süre için ayrıca panel aralığı eklenmez.
    expect(again.gaps("h")).toHaveLength(1);
  });

  it("ayırıcıyı mesajlar arasına yerleştirir; ilk mesajdan önce biten aralığı atar", () => {
    const sent = ["2026-01-01T10:00:00Z", "2026-01-01T12:00:00Z"];
    const marks = placeGaps(sent, [
      { from: "2026-01-01T07:00:00Z", to: "2026-01-01T08:00:00Z", kind: "line" },
      { from: "2026-01-01T10:30:00Z", to: "2026-01-01T11:00:00Z", kind: "line" },
      { from: "2026-01-01T12:30:00Z", to: null, kind: "line" },
    ]);
    expect(marks.map((m) => m.after)).toEqual([0, 1]);
    expect(placeGaps([], [{ from: "2026-01-01T10:30:00Z", to: null, kind: "line" }])).toEqual([]);
  });
});
