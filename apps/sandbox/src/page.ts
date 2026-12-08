import type { ChatSummary, StoredMessage } from "./store.js";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
const format = (d: Date, options: Intl.DateTimeFormatOptions) =>
  d.toLocaleString("tr-TR", { ...options, timeZone: "Europe/Istanbul" });
const time = (d: Date) => format(d, { dateStyle: "short", timeStyle: "short" });

const STATUS_TEXT: Record<string, string> = {
  WORKING: "Bağlı",
  SCAN_QR_CODE: "QR kodu bekleniyor",
  STARTING: "Başlatılıyor…",
  STOPPED: "Durduruldu, mesaj alınmıyor",
  FAILED: "Bağlantı başarısız, mesaj alınmıyor",
  NONE: "Henüz hat bağlanmadı",
  UNREACHABLE: "WAHA'ya ulaşılamıyor, mesaj alınmıyor",
};

/** CSP satır içi betiğe izin vermez; /panel.js olarak sunulur. Yazılan metin silinmez. */
export const PANEL_SCRIPT = `
const thread = () => document.getElementById("thread");
const bottom = () => { const t = thread(); t.scrollTop = t.scrollHeight; };
bottom();
// Çift tıklama ikinci gönderim isteği üretmesin.
document.addEventListener("submit", (e) => {
  if (!e.target.classList.contains("compose")) return;
  if (e.target.dataset.sent) return e.preventDefault();
  e.target.dataset.sent = "1";
  e.target.querySelector("button").disabled = true;
});
setInterval(async () => {
  // Arka plandaki sekme sohbeti okunmuş saymasın.
  if (document.hidden) return;
  const res = await fetch(location.href, { cache: "no-store" }).catch(() => null);
  if (!res || !res.ok) return;
  const next = new DOMParser().parseFromString(await res.text(), "text/html");
  const t = thread();
  const atBottom = t.scrollHeight - t.scrollTop - t.clientHeight < 40;
  for (const id of ["status", "list", "thread"]) {
    const from = next.getElementById(id), to = document.getElementById(id);
    if (from && to && from.innerHTML !== to.innerHTML) to.innerHTML = from.innerHTML;
  }
  if (atBottom) bottom();
}, 4000);
`;

export interface PageView {
  status: string;
  chats: (ChatSummary & { note: string | null })[];
  selected: string | null;
  messages: StoredMessage[];
  query: string;
  /** Zoho genel uyarısı (ör. kapalı). */
  zohoNote: string | null;
  leadUrl: (leadId: string) => string | null;
  sending: boolean;
  /** Son gönderim sonucu (sabit metinlerden biri). */
  flash: string | null;
}

const button = (action: string, label: string, hidden = "") =>
  `<form method="post" action="/${action}">${hidden}<button>${label}</button></form>`;

export function renderPage(view: PageView): string {
  const { status, chats, selected, messages, query, sending } = view;
  const current = chats.find((c) => c.id === selected) ?? null;
  const connected = ["WORKING", "STARTING", "SCAN_QR_CODE"].includes(status);
  const link = (id: string) =>
    `/?chat=${esc(id)}${query ? `&q=${esc(encodeURIComponent(query))}` : ""}`;
  const needle = query.toLocaleLowerCase("tr");
  const visible = chats.filter((c) =>
    [c.name, c.ref, c.lead].some((v) => v?.toLocaleLowerCase("tr").includes(needle)),
  );

  const item = (c: PageView["chats"][number]) => {
    const state = c.lead
      ? `<span class="ok">Zoho: ${esc(c.lead)}</span>${c.syncError ? ` <span class="bad">alan yazılamadı: ${esc(c.syncError)}</span>` : ""}`
      : c.note
        ? `<span class="bad">${esc(c.note)}</span>`
        : `<span>Zoho bağı yok</span>`;
    return `<a class="chat${c.id === selected ? " sel" : ""}" href="${link(c.id)}">
<span class="row"><b>${esc(c.name ?? c.ref)}</b><small>${time(c.lastAt)}</small></span>
<span class="row"><span class="preview">${c.lastDirection === "out" ? "Siz: " : ""}${esc(c.preview ?? "[medya]")}</span>${c.unread > 0 ? `<span class="badge">${c.unread}</span>` : ""}</span>
<small>${state}</small></a>`;
  };

  const url = current?.leadId ? view.leadUrl(current.leadId) : null;
  const header = current
    ? `<b>${esc(current.name ?? current.ref)}</b> <small>${esc(current.ref)}</small> ${url ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">Zoho'da aç</a>` : ""}`
    : "Soldan bir sohbet seçin.";

  const compose = !current
    ? ""
    : sending
      ? `<form method="post" action="/reply" class="compose"><input type="hidden" name="chat" value="${esc(current.id)}">
<textarea name="text" rows="2" maxlength="2000" required placeholder="Yanıt yazın"></textarea><button>Gönder</button></form>`
      : `<p class="muted">Yanıt yazmak için üstten gönderimi açın.</p>`;

  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><title>izgi sandbox</title>
<style>
*{box-sizing:border-box}body{font:14px system-ui,sans-serif;margin:0;height:100vh;display:flex;flex-direction:column}
header{padding:8px 12px;border-bottom:1px solid #ddd;display:flex;gap:12px;align-items:center;flex-wrap:wrap}form{margin:0}
.warn{background:#fff3cd;padding:4px 12px;margin:0}
main{flex:1;display:flex;min-height:0}
aside{width:320px;flex:none;border-right:1px solid #ddd;display:flex;flex-direction:column}
aside form{padding:8px;display:flex;gap:4px}aside input{flex:1;min-width:0}
#list{overflow:auto}
.chat{display:block;padding:8px 12px;border-bottom:1px solid #eee;color:inherit;text-decoration:none}.sel{background:#e9f3ff}
.row{display:flex;justify-content:space-between;gap:8px}.preview{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:#555}
.badge{background:#1fa855;color:#fff;border-radius:9px;padding:0 7px;font-size:12px}
.ok{color:#17703a}.bad{color:#b3261e}.muted,small{color:#666}
section{flex:1;display:flex;flex-direction:column;min-width:0}
section>div,section>p{padding:8px 12px;margin:0}
#thread{flex:1;overflow:auto;background:#f6f3ee}
.msg{margin:6px 0;padding:6px 10px;background:#fff;border-radius:8px;max-width:70%;width:fit-content;white-space:pre-wrap;word-break:break-word}
.out{background:#dcf8c6;margin-left:auto}
.compose{display:flex;gap:8px;padding:8px 12px}.compose textarea{flex:1;font:inherit}
</style></head><body>
<p class="warn">Sandbox: yalnızca deneme hesabı. Hasta veya şahsi yazışma olan numara bağlanmaz.</p>
<header>
<span id="status"><b>${esc(STATUS_TEXT[status] ?? status)}</b></span>
${connected ? button("disconnect", "Bağlantıyı kes") : button("connect", "Hat bağla")}
<span>Gönderim: <b>${sending ? "açık" : "kapalı"}</b></span>
${button("sending", sending ? "Gönderimi kapat" : "Gönderimi aç", `<input type="hidden" name="enabled" value="${sending ? "0" : "1"}"><input type="hidden" name="chat" value="${esc(selected ?? "")}">`)}
${view.zohoNote ? `<span class="bad">${esc(view.zohoNote)}</span>` : ""}
</header>
${status === "SCAN_QR_CODE" ? `<p>Test telefonunda WhatsApp → Bağlı cihazlar → Cihaz bağla.<br><img src="/qr.png" width="264" height="264" alt="QR"></p>` : ""}
<main>
<aside>
<form method="get" action="/"><input name="q" value="${esc(query)}" placeholder="Ad, numara veya Lead ara">${selected ? `<input type="hidden" name="chat" value="${esc(selected)}">` : ""}<button>Ara</button></form>
<div id="list">${visible.map(item).join("") || `<p class="muted">Sohbet yok.</p>`}</div>
</aside>
<section>
<div>${header}</div>
<div id="thread">${messages.map((m) => `<div class="msg${m.direction === "out" ? " out" : ""}">${m.type === "media" ? "[medya indirilmedi] " : ""}${esc(m.text ?? "")}<br><small>${time(m.sentAt)}</small></div>`).join("")}</div>
${view.flash ? `<p><b>${esc(view.flash)}</b></p>` : ""}
${compose}
</section>
</main>
<script src="/panel.js"></script>
</body></html>`;
}
