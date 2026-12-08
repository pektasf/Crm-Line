import type { ChatSummary, StoredMessage } from "./store.js";

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ESCAPES[c]!);
const time = (d: Date) =>
  d.toLocaleString("tr-TR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Europe/Istanbul",
  });

const STATUS_TEXT: Record<string, string> = {
  WORKING: "Bağlı. Yeni mesajlar kaydediliyor.",
  SCAN_QR_CODE: "QR kodu bekleniyor.",
  STARTING: "Başlatılıyor…",
  STOPPED: "Durduruldu. Mesaj alınmıyor.",
  FAILED: "Bağlantı başarısız. Mesaj alınmıyor.",
  NONE: "Henüz hat bağlanmadı.",
  UNREACHABLE: "WAHA'ya ulaşılamıyor. Mesaj alınmıyor.",
};

export function renderPage(view: {
  status: string;
  chats: ChatSummary[];
  selected: string | null;
  messages: StoredMessage[];
  zohoNote: string | null;
}): string {
  const { status, chats, selected, messages, zohoNote } = view;
  const button = (action: string, label: string) =>
    `<form method="post" action="/${action}"><button>${label}</button></form>`;

  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta http-equiv="refresh" content="5">
<title>izgi sandbox</title>
<style>
body{font:14px system-ui,sans-serif;margin:16px;max-width:1000px}
.warn{background:#fff3cd;padding:8px}
.cols{display:flex;gap:16px;align-items:flex-start}
.list{width:280px;flex:none}.list a{display:block;padding:6px;border-bottom:1px solid #ddd}
.msg{margin:6px 0;padding:6px 10px;background:#f1f1f1;border-radius:6px;white-space:pre-wrap;word-break:break-word}
.out{background:#dcf8c6;margin-left:80px}small{color:#666}
</style></head><body>
<p class="warn">Sandbox: yalnızca boş test hattı. Hasta veya şahsi yazışma olan numara bağlanmaz. Gönderim yoktur.</p>
<h3>Durum: ${esc(STATUS_TEXT[status] ?? status)}</h3>
${status === "SCAN_QR_CODE" ? `<p>Test telefonunda WhatsApp → Bağlı cihazlar → Cihaz bağla.</p><img src="/qr.png" width="264" height="264" alt="QR">` : ""}
${status === "WORKING" || status === "STARTING" || status === "SCAN_QR_CODE" ? button("disconnect", "Bağlantıyı kes") : button("connect", "Hat bağla")}
<div class="cols"><div class="list">
${chats.map((c) => `<a href="/?chat=${esc(c.id)}">${c.id === selected ? "<b>" : ""}${esc(c.name ?? c.ref)}${c.id === selected ? "</b>" : ""}<br><small>${c.lead ? `Zoho Lead: ${esc(c.lead)} · ` : ""}${c.count} mesaj · ${time(c.lastAt)}</small></a>`).join("") || "<p>Sohbet yok.</p>"}
</div><div style="flex:1">
${zohoNote ? `<p><b>${esc(zohoNote)}</b></p>` : ""}
${messages.map((m) => `<div class="msg${m.direction === "out" ? " out" : ""}">${m.type === "media" ? "[medya indirilmedi] " : ""}${esc(m.text ?? "")}<br><small>${m.direction === "out" ? "giden" : "gelen"} · ${time(m.sentAt)}</small></div>`).join("")}
</div></div>
</body></html>`;
}
