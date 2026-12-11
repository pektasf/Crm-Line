import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import { contrast, over, parseColor, type Rgb } from "../domain/contrast";

/** Dilim 8 tutarlılık ve erişilebilirlik güvenceleri: CSS/TSX üzerinde statik denetim. */
const SRC = join(__dirname, "..");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const files = walk(SRC);
const cssFiles = files.filter((f) => f.endsWith(".css"));
const codeFiles = files.filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
const read = (f: string) => readFileSync(f, "utf8");
const rel = (f: string) => relative(SRC, f).replaceAll("\\", "/");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "");

describe("tutarlılık", () => {
  it("boşluk bildirimlerinde 10/14 px yok (--space-* ölçeği)", () => {
    const bad: string[] = [];
    for (const f of cssFiles) {
      stripComments(read(f))
        .split("\n")
        .forEach((line, i) => {
          if (/^\s*(padding|margin|gap|row-gap|column-gap)[a-z-]*:[^;]*\b(10|14)px/.test(line)) {
            bad.push(`${rel(f)}:${i + 1} ${line.trim()}`);
          }
        });
    }
    expect(bad).toEqual([]);
  });

  it("kaldırılan sınıflar geri gelmez: badge--bad, warnmark, notes__form, linepill__dot, btn--lg", () => {
    const all = [...cssFiles, ...codeFiles].map((f) => stripComments(read(f))).join("\n");
    expect(all).not.toMatch(/badge--bad|warnmark|notes__form|linepill__dot|btn--lg\b/);
  });

  it("tokens.css'teki her belirteç kullanılır (tam tutulan ölçek basamakları hariç)", () => {
    // Dilim 8: kum/yeşil/mürekkep/sis/eski amber ham renkleri ve sahipsiz anlamsal belirteçler
    // silindi. Ölçekler (zinc ham ölçeği, boşluk, z-index) bilerek tam tutulur.
    const keep = new Set([
      "--p-zinc-500",
      "--p-zinc-700",
      "--p-zinc-950",
      "--space-10",
      "--space-12",
      "--z-overlay",
      "--z-modal",
    ]);
    const all = files.map((f) => stripComments(read(f))).join("\n");
    const unused = [...tokens().keys()].filter(
      (t) => !keep.has(t) && !new RegExp(`var\\(${t}[),]`).test(all),
    );
    expect(unused).toEqual([]);
  });

  it("CSP: JSX'te style= yok, bileşen CSS'inde ham palet yok", () => {
    for (const f of codeFiles) expect(read(f), rel(f)).not.toMatch(/style=\{/);
    for (const f of cssFiles.filter((x) => !x.endsWith("tokens.css"))) {
      const uses = stripComments(read(f)).match(/[^{}]*\{[^}]*var\(--p-[^}]*\}/g) ?? [];
      const bad = uses.filter((u) => !/\.line-tone-|\.tag--/.test(u));
      expect(bad, rel(f)).toEqual([]);
    }
  });

  it("odak halkası: outline kapatan kural yalnız tuvale odak alan örtüde", () => {
    const bad: string[] = [];
    for (const f of cssFiles) {
      stripComments(read(f))
        .split("\n")
        .forEach((line, i) => {
          if (/outline:\s*(none|0)\b/.test(line)) bad.push(`${rel(f)}:${i + 1}`);
        });
    }
    expect(bad).toEqual(["components/shell/overlay.css:104"]);
  });

  it("hareket azaltma kuralı tüm animasyon ve geçişleri kapatır", () => {
    const css = read(join(SRC, "styles/responsive.css"));
    const block = /@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1];
    expect(block).toBeDefined();
    expect(block).toMatch(/animation:\s*none !important/);
    expect(block).toMatch(/transition:\s*none !important/);
    expect(block).toMatch(/scroll-behavior:\s*auto !important/);
  });
});

describe("erişilebilirlik (statik)", () => {
  it("metinsiz (yalnız ikonlu; JSX ifadesi metin sayılır) düğmelerin aria-label'ı var", () => {
    const bad: string[] = [];
    for (const f of codeFiles.filter((x) => x.endsWith(".tsx"))) {
      const src = read(f);
      for (const m of src.matchAll(/<button\b([^>]*?)>([\s\S]*?)<\/button>/g)) {
        const text = m[2]!
          .replace(/<Icon\b[^>]*\/>/g, "")
          .replace(/<[^>]+>/g, "")
          .trim();
        if (text === "" && !/aria-label|aria-labelledby/.test(m[1]!)) {
          bad.push(`${rel(f)}:${src.slice(0, m.index).split("\n").length}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("kabukta <main> bölgesi ve içeriğe geç düğmesi var", () => {
    const app = read(join(SRC, "App.tsx"));
    expect(app).toMatch(/<main id="main"/);
    expect(app).toMatch(/className="skiplink"/);
  });

  it("img öğelerinin alt metni var", () => {
    const bad: string[] = [];
    for (const f of codeFiles.filter((x) => x.endsWith(".tsx"))) {
      for (const m of read(f).matchAll(/<img\b([^>]*?)\/?>/g)) {
        if (!/\balt=/.test(m[1]!)) bad.push(rel(f));
      }
    }
    expect(bad).toEqual([]);
  });

  it("tıklanan div/span klavyeyle de erişilebilir (role ve tabIndex)", () => {
    const bad: string[] = [];
    for (const f of codeFiles.filter((x) => x.endsWith(".tsx"))) {
      for (const m of read(f).matchAll(/<(div|span|li|td|tr)\b([^>]*?)onClick=/g)) {
        if (!/role=/.test(m[2]!)) bad.push(rel(f));
      }
    }
    expect(bad).toEqual([]);
  });
});

function tokens(): Map<string, string> {
  const css = stripComments(read(join(SRC, "styles/tokens.css")));
  const map = new Map<string, string>();
  for (const m of css.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)) map.set(m[1]!, m[2]!.trim());
  return map;
}
function resolve(name: string, map: Map<string, string>): string {
  let v = map.get(name) ?? "";
  for (let i = 0; i < 6; i++) {
    const m = /^var\((--[a-z0-9-]+)\)$/.exec(v);
    if (!m) break;
    v = map.get(m[1]!) ?? "";
  }
  return v;
}
function rgbOf(name: string, map: Map<string, string>, under?: Rgb): Rgb {
  const c = parseColor(resolve(name, map));
  if (!c) throw new Error(`renk okunamadı: ${name}`);
  return c.alpha < 1 && under ? over(c.rgb, c.alpha, under) : c.rgb;
}

/** [ön, zemin, eşik, ad]. Metin 4.5, bileşen/kenar 3. docs/devir/tasarim-dilim8-notlar.md tablosu. */
const CONTRAST_PAIRS: readonly [string, string, number][] = [
  ["--text", "--surface", 4.5],
  ["--text", "--bg", 4.5],
  ["--text", "--hover", 4.5],
  ["--text-2", "--hover", 4.5],
  ["--muted", "--surface", 4.5],
  ["--muted", "--bg", 4.5],
  ["--muted", "--hover", 4.5],
  ["--on-accent", "--accent", 4.5],
  ["--accent", "--surface", 4.5],
  ["--accent", "--accent-weak", 4.5],
  ["--warn", "--warn-bg", 4.5],
  ["--warn", "--surface", 4.5],
  ["--danger", "--danger-bg", 4.5],
  ["--danger", "--surface", 4.5],
  ["--caution", "--caution-bg", 4.5],
  ["--info", "--info-bg", 4.5],
  ["--on-caution", "--caution-solid", 4.5],
  ["--bubble-out-fg", "--bubble-out-bg", 4.5],
  ["--bubble-out-meta", "--bubble-out-bg", 4.5],
  ["--border-input", "--surface", 3],
  ["--border-input", "--bg", 3],
  ["--caution-strong", "--surface", 3],
  ["--accent", "--hover", 3],
  ["--danger", "--hover", 3],
  ["--caution", "--hover", 3],
  ["--focus", "--surface", 3],
  ["--focus", "--bg", 3],
  // v3 (ADR-022): koyu zemin artık obsidiyen ray değil, zinc-900 birincil (giden balon).
  ["--focus-on-dark", "--primary", 3],
  // Dilim 8: koyu balon ve medya görüntüleyicide (siyah) odak halkası --focus-on-dark.
  ["--focus-on-dark", "--bubble-out-bg", 3],
  ["--focus-on-dark", "--media-bg", 3],
  // Dilim 9 ray çiftleri; v3'te ray beyaz, etkin öğe indigo-50 + indigo-700 + indigo şerit.
  ["--rail-fg", "--rail-bg", 4.5],
  ["--rail-fg-muted", "--rail-bg", 4.5],
  ["--rail-fg-strong", "--rail-active-bg", 4.5],
  ["--rail-active-fg", "--rail-active-bg", 4.5],
  // Etkin zemin (indigo-50) beyaza karşı 3:1 vermez; etkin durum 3px şeritle de belirtilir.
  ["--rail-active-bar", "--rail-bg", 3],
  ["--rail-active-bar", "--rail-active-bg", 3],
  ["--rail-badge-fg", "--rail-badge-bg", 4.5],
  ["--rail-badge-active-fg", "--rail-badge-active-bg", 4.5],
  ["--rail-badge-wait-fg", "--rail-badge-wait-bg", 4.5],
  ["--rail-badge-warn-fg", "--rail-badge-warn-bg", 4.5],
  ["--text-2", "--surface", 4.5],
  ["--text-2", "--surface-sunken", 4.5],
  ["--danger", "--surface-sunken", 4.5],
  // Tasarım v3 (dilim 1): birincil/vurgu ayrımı, ikincil panel, durum noktası, giden balon.
  ["--on-primary", "--primary", 4.5],
  ["--on-primary", "--primary-hover", 4.5],
  ["--on-primary-soft", "--primary", 4.5],
  ["--text", "--surface-2", 4.5],
  ["--text-2", "--surface-2", 4.5],
  ["--muted", "--surface-2", 4.5],
  ["--accent", "--surface-2", 4.5],
  ["--accent", "--bg", 4.5],
  ["--on-caution", "--caution-solid", 4.5],
  ["--caution", "--surface", 4.5],
  ["--note-text", "--caution-bg", 4.5],
  ["--status-off", "--surface", 3],
  ["--border-input", "--surface-2", 3],
  ["--bubble-out-read", "--bubble-out-bg", 4.5],
  ["--bubble-in-fg", "--bubble-in-bg", 4.5],
  ["--selection-fg", "--selection-bg", 4.5],
  ["--focus", "--surface-2", 3],
  // Tasarım v3 dilim 4: not kabı amber-50 zemin; içindeki sekme, sayaç, kenar ve seçim kutusu.
  ["--text-2", "--caution-bg", 4.5],
  ["--muted", "--caution-bg", 4.5],
  ["--caution-strong", "--caution-bg", 3],
  ["--border-input", "--caution-bg", 3],
  ["--focus", "--caution-bg", 3],
  // Not bırak düğmesi (--on-caution/--caution-solid) ve kenar/beyaz (--caution-strong/--surface)
  // yukarıdaki çiftlerde; yanıt kitle metni --accent/--surface de öyle.
  // Tasarım v3 dilim 7: marka karosu nötr zinc-900 (S13), beyaz işaret; karo ray (beyaz) ve
  // Giriş zemini (gray-50) üstünde bileşen eşiği. Kullanıcılar işlem blokları --surface-2.
  ["--brand-fg", "--brand-bg", 4.5],
  ["--login-fg", "--login-bg", 4.5],
  ["--login-muted", "--login-bg", 4.5],
  ["--login-accent-fg", "--login-accent", 4.5],
  ["--login-accent-fg", "--login-accent-hover", 4.5],
  ["--brand-bg", "--surface", 3],
  ["--brand-bg", "--bg", 3],
  ["--rail-brand-fg", "--rail-brand-bg", 4.5],
  ["--danger", "--surface-2", 4.5],
  ["--warn", "--surface-2", 4.5],
];

describe("kontrast belirteçleri (WCAG 2.x)", () => {
  const map = tokens();
  it.each(CONTRAST_PAIRS)("%s / %s en az %s:1", (fg, bg, min) => {
    const back = rgbOf(bg, map);
    expect(contrast(rgbOf(fg, map, back), back)).toBeGreaterThanOrEqual(min);
  });
});

describe("kabuk: kaydırma ve yan menü geçişi", () => {
  const shell = stripComments(read(join(__dirname, "shell.css")));
  const rule = (sel: string) => {
    const m = shell.match(new RegExp(`(?:^|\\n)${sel.replace(".", "\\.")}\\s*\\{([^}]*)\\}`));
    return m?.[1] ?? "";
  };

  it(".app belgeyi kaydırılabilir yapmaz: sr-only gibi mutlak öğeler kırpılır", () => {
    const body = rule(".app");
    expect(body).toMatch(/position:\s*relative/);
    expect(body).toMatch(/overflow:\s*hidden/);
  });

  it(".rail genişliği geçişle değişir (zıplamaz)", () => {
    expect(rule(".rail")).toMatch(/transition:[^;]*width/);
  });
});

describe("tasarım dili v2 (dilim 9)", () => {
  const map = tokens();
  const allCss = cssFiles.map((f) => ({ f, css: stripComments(read(f)) }));

  it("hareket, ikon, yüzey ve rail değerleri belirteçte toplanır", () => {
    for (const name of [
      "--ease-out",
      "--ease-in-out",
      "--icon-stroke",
      "--icon-stroke-sm",
      "--shadow-card",
      "--rail-item-h",
      "--rail-item-radius",
      "--rail-icon",
      "--rail-active-shadow",
      "--radius-control",
      "--radius-card",
      // Tasarım v3 (dilim 1): yeni anlamsal ve ölçek belirteçleri.
      "--surface-2",
      "--primary",
      "--primary-hover",
      "--on-primary",
      "--border-soft",
      "--selection-bg",
      // --scrim-soft dilim 8'de silindi: hiçbir kural kullanmıyordu (örtüler --scrim).
      "--lh-relaxed",
      "--fs-title",
      "--tracking-tight",
      "--radius-xs",
      "--btn-h",
      "--rail-active-fg",
      "--rail-active-bar",
    ]) {
      expect(map.has(name), name).toBe(true);
    }
    // Eski "zıplayan" eğri kalktı.
    expect(resolve("--ease", map)).not.toMatch(/0\.16,\s*1,\s*0\.3,\s*1/);
  });

  it("geçişler yalnız transform/opacity canlandırır (rail genişliği #61 istisnası)", () => {
    const bad: string[] = [];
    for (const { f, css } of allCss) {
      for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const selector = m[1]!.trim();
        for (const t of m[2]!.matchAll(/(?:^|;)\s*transition:\s*([^;]+)/g)) {
          for (const part of t[1]!.split(",")) {
            const prop = part.trim().split(/\s+/)[0]!;
            if (prop === "none" || prop === "transform" || prop === "opacity") continue;
            if (prop === "width" && selector === ".rail") continue;
            bad.push(`${rel(f)} ${selector}: ${prop}`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("v3 ölçüleri: ray 232/64/56, üst çubuk 52, gövde 12px", () => {
    expect(resolve("--rail-w-open", map)).toBe("232px");
    expect(resolve("--rail-w", map)).toBe("64px");
    expect(resolve("--rail-w-narrow", map)).toBe("56px");
    expect(resolve("--topbar-h", map)).toBe("52px");
    expect(resolve("--fs-sm", map)).toBe("12px");
  });

  it("v3 birincil/vurgu ayrımı: dolu düğme, dolu hap ve giden balon --primary", () => {
    const ui = stripComments(read(join(SRC, "styles/ui.css")));
    expect(ui).toMatch(/\.btn--primary\s*\{[^}]*background:\s*var\(--primary\)/);
    const inbox = stripComments(read(join(SRC, "components/inbox/inbox.css")));
    expect(inbox).toMatch(
      /\.seg__btn\[aria-pressed="true"\][^{]*\{[^}]*background:\s*var\(--primary\)/,
    );
    expect(map.get("--bubble-out-bg")).toBe("var(--primary)");
    expect(map.get("--focus")).toBe("var(--accent)");
  });

  it("rail genişliği ve ok dönüşü simetrik eğriyle", () => {
    const shell = stripComments(read(join(SRC, "styles/shell.css")));
    expect(shell).toMatch(
      /\.rail\s*\{[^}]*transition:\s*width var\(--dur-slow\) var\(--ease-in-out\)/,
    );
  });

  it("ikon çizgisi CSS belirtecinden gelir", () => {
    const base = stripComments(read(join(SRC, "styles/base.css")));
    expect(base).toMatch(/\.icon\s*\{[^}]*stroke-width:\s*var\(--icon-stroke\)/);
  });

  it("düğmede tam genişlik yalnız .btn--block ile", () => {
    const bad: string[] = [];
    for (const { f, css } of allCss) {
      for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const selectors = m[1]!.split(",").map((s) => s.trim());
        const stretches = /(?:^|;)\s*(width:\s*100%|flex:\s*1(?:\s|;|$))/.test(m[2]!);
        if (!stretches) continue;
        for (const s of selectors) {
          if (/\.btn(?![\w-])[^\s]*$/.test(s) && !s.endsWith(".btn--block"))
            bad.push(`${rel(f)} ${s}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("satır içi doğrulama yalnız CSS ile: hata metni geçersiz alanda görünür", () => {
    const ui = stripComments(read(join(SRC, "styles/ui.css")));
    expect(ui).toMatch(/\.field__error\s*\{[^}]*visibility:\s*hidden/);
    expect(ui).toMatch(
      /\.field:has\(:user-invalid\) \.field__error\s*\{[^}]*visibility:\s*visible/,
    );
  });

  it("Zoho kartı OAuth bağlantısını ve Zoho'ya yazmayı ayrı satırda gösterir", () => {
    const card = read(join(SRC, "components/zoho/ZohoCard.tsx"));
    expect(card).toMatch(/className="statuslist"/);
    expect(card).toMatch(/Bağlantı \(OAuth\)/);
    expect(card).toMatch(/Zoho'ya yazma/);
    expect(card).not.toMatch(/linecard__actions/);
  });
});

describe("düzen kayması (CLS) güvenceleri", () => {
  const css = (p: string) => stripComments(read(join(SRC, p)));
  const liveTags = (src: string) =>
    [...src.matchAll(/<[a-zA-Z]+\b[^<>]*role="(?:status|alert)"[^<>]*>/g)].map((m) => m[0]);

  it("canlı bölge (role=status/alert) sınıfını koşula göre değiştirmez (sr-only ↔ akış)", () => {
    const bad: string[] = [];
    for (const f of codeFiles) {
      for (const tag of liveTags(read(f))) {
        if (/className=\{[^}]*\?/.test(tag)) bad.push(`${rel(f)}: ${tag}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("satır içi uyarı (inlinealert) kendi başına koşullu canlı bölge olmaz; PageNotices/FormStatus", () => {
    const bad: string[] = [];
    for (const f of codeFiles) {
      for (const tag of liveTags(read(f))) {
        if (/className="[^"]*inlinealert/.test(tag)) bad.push(`${rel(f)}: ${tag}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("Ayarlar formları ve giriş sonucu ayrılmış durum satırında (FormStatus)", () => {
    for (const p of [
      "components/settings/TagSettings.tsx",
      "components/settings/CannedSettings.tsx",
      "components/follow/OpsPanel.tsx",
      "components/users/ChangePassword.tsx",
      "components/zoho/ZohoCard.tsx",
      "components/auth/Login.tsx",
    ]) {
      expect(read(join(SRC, p)), p).toMatch(/<FormStatus\b/);
    }
    const ui = css("styles/ui.css");
    expect(ui).toMatch(
      /\.formstatus\s*\{[^}]*height:\s*calc\(var\(--formstatus-line\) \* var\(--formstatus-lines\)\)/,
    );
    expect(ui).toMatch(/\.formstatus__msg\s*\{[^}]*grid-area:\s*1 \/ 1/);
  });

  it("uzun durum metni sabit yükseklikte kırpılır, tam metin DOM'da ve title'da", () => {
    const ui = css("styles/ui.css");
    expect(ui).toMatch(
      /\.formstatus__text\s*\{[^}]*-webkit-line-clamp:\s*var\(--formstatus-lines\)/,
    );
    const src = read(join(SRC, "components/ui/FormStatus.tsx"));
    expect(src).toMatch(/title=\{note\}/);
    expect(src).toMatch(/title=\{error\}/);
  });

  it("kart sonundaki durum satırı alt dolguyu devralır (negatif kenar boşluğu yok)", () => {
    const ui = css("styles/ui.css");
    expect(ui).toMatch(
      /:is\(\.cardbody, \.cardsection\):has\(> \.formstatus:last-child\)\s*\{[^}]*row-gap:\s*0;[^}]*padding-bottom:\s*calc\(var\(--space-4\) - var\(--formstatus-line, 16px\)\)/,
    );
    const users = css("components/users/users.css");
    expect(users).toMatch(/\.ops:has\(\+ \.ops__note\)\s*\{[^}]*padding-bottom:\s*calc/);
    expect(users).not.toMatch(/\.ops__note\s*\{[^}]*margin-top:\s*calc\([^)]*\* -1\)/);
  });

  it("FormStatus iki canlı bölgeyi koşulsuz çizer", () => {
    const src = read(join(SRC, "components/ui/FormStatus.tsx"));
    expect(src).toMatch(/\n\s*<p role="status"/);
    expect(src).toMatch(/\n\s*<p role="alert"/);
  });

  it("alan yardım/hata yeri hep ayrılı: ikisi aynı hücrede", () => {
    expect(css("styles/ui.css")).toMatch(/\.field__msg > \*\s*\{[^}]*grid-area:\s*1 \/ 1/);
  });

  it("sayfa düzeyi bildirim yapışkan, akışı itmez", () => {
    const ui = css("styles/ui.css");
    expect(ui).toMatch(/\.pagenotices\s*\{[^}]*position:\s*sticky;\s*bottom:\s*0;/);
    // Dar ekranda tam genişlik alt şerit; sayfa alt dolgusu şeride devredilir.
    const rsp = css("styles/responsive.css");
    expect(rsp).toMatch(/\.page > \.pagenotices\s*\{[^}]*bottom:\s*0/);
    expect(rsp).toMatch(
      /\.page:has\(> \.pagenotices \.pagenotices__region > \*\)\s*\{[^}]*padding-bottom:\s*0/,
    );
    // Canlı bölge display:none ile gizlenmez.
    expect(ui).not.toMatch(/\.pagenotices__region:empty\s*\{[^}]*display:\s*none/);
    for (const p of ["components/users/UsersPage.tsx", "components/lines/LinesPage.tsx"]) {
      expect(read(join(SRC, p)), p).toMatch(/<PageNotices\b/);
    }
  });

  it("boş uyarı display:none değil (canlı bölge erişilebilirlik ağacında kalır)", () => {
    expect(css("styles/ui.css")).not.toMatch(/\.alert:empty\s*\{[^}]*display:\s*none/);
  });

  it("sayfa kaydırıcısı çubuk yerini ayırır (yatay kayma yok)", () => {
    expect(css("styles/page.css")).toMatch(/\.page\s*\{[^}]*scrollbar-gutter:\s*stable/);
  });

  it("üst bantlar kalıcı canlı bölge içinde (BannerArea)", () => {
    const app = read(join(SRC, "App.tsx"));
    expect(app).toMatch(/<BannerArea>/);
    expect(app).not.toMatch(/className="banner[^"]*" role=/);
  });

  it("sohbet listesi bağlantı uyarısı: canlı bölge hep DOM'da, bant kaydırılmış satırları itmez", () => {
    const list = read(join(SRC, "components/inbox/ChatList.tsx"));
    expect(list).toMatch(/<BannerArea className="list__staleslot" scope="parent">/);
    expect(list).toMatch(/<p className="sr-only" role="alert">/);
    expect(css("components/inbox/inbox.css")).toMatch(/\.list__staleslot\s*\{[^}]*flex:\s*none/);
  });

  it("kısayol yardımı durum notu ayrılmış satırda", () => {
    expect(read(join(SRC, "components/shell/ShortcutHelp.tsx"))).toMatch(/<FormStatus\b/);
  });

  it("tek satırlı alan ve seçim 36px", () => {
    expect(css("styles/base.css")).toMatch(
      /input:not\(\[type="checkbox"\][^{]*select\s*\{[^}]*min-height:\s*36px/,
    );
  });
});

describe("tasarım v3 dilim 8: erişilebilirlik cilası", () => {
  const css = (p: string) => stripComments(read(join(SRC, p)));

  it("koyu zeminde (giden balon, medya görüntüleyici) odak halkası --focus-on-dark", () => {
    expect(css("components/inbox/thread.css")).toMatch(
      /\.msg--out :focus-visible\s*\{[^}]*outline-color:\s*var\(--focus-on-dark\)/,
    );
    expect(css("components/inbox/viewer.css")).toMatch(
      /\.viewer :focus-visible\s*\{[^}]*outline-color:\s*var\(--focus-on-dark\)/,
    );
  });

  it("çip kapatma düğmeleri en az 24px dokunma hedefi (WCAG 2.5.8)", () => {
    const rule = (p: string, sel: string) =>
      new RegExp(`(?:^|\\n)${sel.replace(".", "\\.")}\\s*\\{([^}]*)\\}`).exec(css(p))?.[1] ?? "";
    for (const [p, sel] of [
      ["components/inbox/inbox.css", ".fchip__x"],
      ["styles/shell.css", ".crumbchip__x"],
      ["components/inbox/notes.css", ".tagchip__x"],
    ] as const) {
      const body = rule(p, sel);
      const sizes = [...body.matchAll(/(?:^|;)\s*(?:min-)?(width|height):\s*(\d+)px/g)];
      expect(sizes.length, sel).toBeGreaterThanOrEqual(2);
      for (const s of sizes) expect(Number(s[2]), `${sel} ${s[1]}`).toBeGreaterThanOrEqual(24);
    }
  });

  it("radar tablosu başlık zemini ortak .datatable th'den (yinelenen kural yok)", () => {
    expect(css("components/follow/follow.css")).not.toMatch(/\.radar__table thead th\s*\{/);
  });
});

describe("tasarım v3 dilim 7: diğer sayfalar", () => {
  const css = (p: string) => stripComments(read(join(SRC, p)));

  it("Takip, Hatlar, Kullanıcılar, Raporlar görünür tek h1 (S9)", () => {
    for (const p of [
      "components/follow/FollowPage.tsx",
      "components/lines/LinesPage.tsx",
      "components/users/UsersPage.tsx",
      "components/reports/ReportsPage.tsx",
    ]) {
      const src = read(join(SRC, p));
      expect(src.match(/<h1\b/g), p).toHaveLength(1);
      expect(src, p).toMatch(/<h1 className="pagehead__title">/);
    }
    expect(css("styles/page.css")).toMatch(
      /\.pagehead__title\s*\{[^}]*font-size:\s*var\(--fs-title\);[^}]*letter-spacing:\s*var\(--tracking-tight\)/,
    );
  });

  it("tablo başlık satırı --surface-2, satır üzerine gelme --row-hover", () => {
    const page = css("styles/page.css");
    expect(page).toMatch(/\.datatable th\s*\{[^}]*background:\s*var\(--surface-2\)/);
    expect(page).toMatch(
      /\.datatable tbody tr[^{]*:hover td\s*\{[^}]*background:\s*var\(--row-hover\)/,
    );
  });

  it("kartlar gölgesiz: sayfa/form/giriş kartında gölge yok, marka karosu nötr (S13)", () => {
    expect(css("styles/forms.css")).not.toMatch(/\.card\.inlineform\s*\{[^}]*box-shadow/);
    expect(css("components/auth/login.css")).not.toMatch(/box-shadow/);
    const map = tokens();
    expect(map.get("--shadow-card")).toBe("none");
    expect(map.get("--brand-bg")).toBe("var(--primary)");
    expect(map.get("--rail-brand-bg")).toBe("var(--brand-bg)");
  });
});
