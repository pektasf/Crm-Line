/** Gelen kutusu süzgeçleri ve görünüm hesapları. */
import type { ChatView, LineView } from "../../../sandbox/src/api-types.js";
import { minutesSince, WARN_MINUTES } from "../../../sandbox/src/wait-levels.js";

/**
 * Sekmeler sahipliğe göredir. "Bana atanan" ve "Atanmamış" Zoho sahibinden (`owner`) türer;
 * atama salt okunurdur (yazma ucu yok). Eşleşme panel kullanıcısının adıyla yapılır.
 */
export const TABS = [
  ["all", "Tümü"],
  ["mine", "Bana atanan"],
  ["unassigned", "Atanmamış"],
  ["unread", "Okunmamış"],
] as const;
export type Tab = (typeof TABS)[number][0];

/**
 * Liste hapları (tasarım v3, S3): Tümü, Okunmamış, Bekleme uyarısı. "Bana atanan" ve "Atanmamış"
 * süzgeç penceresine taşındı (`ASSIGNS`). `TABS` geriye uyum için kalır.
 */
export const PILLS = [
  ["all", "Tümü"],
  ["unread", "Okunmamış"],
  ["alert", "Bekleme uyarısı"],
] as const;
export type Pill = (typeof PILLS)[number][0];

/** Süzgeç penceresindeki atama seçimi ("" = tümü); Zoho sahibinden türer. */
export const ASSIGNS = [
  ["", "Tümü"],
  ["mine", "Bana atanan"],
  ["unassigned", "Atanmamış"],
] as const;
export type Assign = (typeof ASSIGNS)[number][0];

/** Bekleme uyarısı eşiği (dk): K38 uyarı eşiğiyle aynı (wait-levels.ts). */
export const WAIT_ALERT_MINUTES = WARN_MINUTES;

/**
 * Bekleme uyarısı: yanıt bekliyor ve bekleme en az `WARN_MINUTES` (15 dk, K38). Durum süzgecindeki
 * "Yanıt bekliyor" ise yalnız `waitingSince` varlığına bakar (süre sınırı yok).
 */
export const inWaitAlert = (chat: Pick<ChatView, "waitingSince">, now: number): boolean =>
  chat.waitingSince !== null && minutesSince(chat.waitingSince, now) >= WARN_MINUTES;

/** Hapın süzgeç karşılığı: Okunmamış sekmesi ya da bekleme uyarısı. */
export const pillFilters = (pill: Pill): { tab: Tab; alert: boolean } => ({
  tab: pill === "unread" ? "unread" : "all",
  alert: pill === "alert",
});

/** Durum süzgeci (eski "Yanıt bekliyor" ve "Zoho'suz" sekmeleri buraya taşındı). */
export const STATUSES = [
  ["", "Durum"],
  ["waiting", "Yanıt bekliyor"],
  ["unlinked", "Zoho'suz"],
] as const;
export type Status = (typeof STATUSES)[number][0];

const norm = (name: string) => name.trim().replace(/\s+/g, " ").toLocaleLowerCase("tr");

/** Sohbetin Zoho sahibi bu kullanıcı mı? (boşluk ve büyük/küçük harf farkı yok sayılır) */
export const isMine = (chat: ChatView, me: string) =>
  !!chat.owner && !!me.trim() && norm(chat.owner) === norm(me);

const inTab = (tab: Tab, me: string) => (c: ChatView) =>
  tab === "all"
    ? true
    : tab === "mine"
      ? isMine(c, me)
      : tab === "unassigned"
        ? !c.owner
        : c.unread > 0;

const inStatus = (status: Status) => (c: ChatView) =>
  status === "" ? true : status === "waiting" ? c.waitingSince !== null : c.lead === null;

/** Sahip süzgecinde "sahibi olmayan" seçeneği. */
export const NO_OWNER = "-";

/** Sohbetlerdeki farklı sahipler, ada göre. */
export const ownersOf = (chats: ChatView[]): string[] =>
  [...new Set(chats.flatMap((c) => (c.owner ? [c.owner] : [])))].sort((a, b) =>
    a.localeCompare(b, "tr"),
  );

/**
 * Sohbet başlığı: WhatsApp adı; yoksa numara (`@c.us` kimliği numaranın kendisidir). `@lid` gizli
 * kimliktir, telefon numarası DEĞİLDİR (rastgele uzun sayı); numarayı göstermiş gibi görünmesin
 * diye "Adsız kişi" + kimliğin son 4 hanesi (sohbetleri ayırt etmek için) yazılır. Gerçek numara
 * yalnız çekmecede (`api.info`, denetim kaydıyla) görünür.
 */
export const chatTitle = (chat: ChatView) => {
  if (chat.name) return chat.name;
  const [id = "", kind = ""] = chat.ref.split("@");
  return kind === "lid" ? `Adsız kişi …${id.slice(-4)}` : id;
};

export interface ChatFilters {
  query: string;
  lineId: string;
  tab: Tab;
  status?: Status;
  owner?: string;
  tagId?: string;
  /** Panel kullanıcısının adı ("Bana atanan" için). */
  me?: string;
  /** Atama (süzgeç penceresi); sekmeyle birlikte uygulanır. */
  assign?: Assign;
  /** Yalnız bekleme uyarısındakiler (`inWaitAlert`); `now` ile hesaplanır. */
  alert?: boolean;
  /** Bekleme uyarısı için an (ms); verilmezse Date.now(). */
  now?: number;
}

export function filterChats(
  chats: ChatView[],
  {
    query,
    lineId,
    tab,
    status = "",
    owner = "",
    tagId = "",
    me = "",
    assign = "",
    alert = false,
    now = Date.now(),
  }: ChatFilters,
): ChatView[] {
  const needle = query.trim().toLocaleLowerCase("tr");
  const tabOk = inTab(tab, me);
  const assignOk = assign ? inTab(assign, me) : () => true;
  const statusOk = inStatus(status);
  return chats.filter(
    (c) =>
      (!lineId || c.lineId === lineId) &&
      // Zoho sahibi (sohbet sahibi) süzgeci; "-" sahibi olmayanlar.
      (!owner || (owner === NO_OWNER ? c.owner === null : c.owner === owner)) &&
      tabOk(c) &&
      assignOk(c) &&
      (!alert || inWaitAlert(c, now)) &&
      statusOk(c) &&
      (!tagId || c.tagIds.includes(tagId)) &&
      (!needle ||
        [c.name, c.ref, c.lead, c.preview].some((v) =>
          v?.toLocaleLowerCase("tr").includes(needle),
        )),
  );
}

/** Sekme sayaçları: yalnız seçili hatta göre (diğer süzgeçler sayacı değiştirmez). */
export function tabCounts(chats: ChatView[], lineId: string, me = ""): Record<Tab, number> {
  const own = chats.filter((c) => !lineId || c.lineId === lineId);
  const count = (tab: Tab) => own.filter(inTab(tab, me)).length;
  return {
    all: own.length,
    mine: count("mine"),
    unassigned: count("unassigned"),
    unread: count("unread"),
  };
}

/** Hap sayaçları: yalnız seçili hatta göre (diğer süzgeçler sayacı değiştirmez). */
export function pillCounts(chats: ChatView[], lineId: string, now: number): Record<Pill, number> {
  let all = 0;
  let unread = 0;
  let alert = 0;
  for (const c of chats) {
    if (lineId && c.lineId !== lineId) continue;
    all++;
    if (c.unread > 0) unread++;
    if (inWaitAlert(c, now)) alert++;
  }
  return { all, unread, alert };
}

/** Sekme/hap dışındaki etkin süzgeç sayısı (hat, arama, durum, sahip, etiket, atama). */
export const activeFilterCount = (f: ChatFilters) =>
  [f.lineId, f.query.trim(), f.status, f.owner, f.tagId, f.assign].filter(Boolean).length;

export interface EmptyCopy {
  title: string;
  description: string;
  /** clear: süzgeçleri temizle düğmesi; lines: Hatlar sayfasına bağlantı. */
  action: "clear" | "lines";
}

/** Boş listenin nedeni ve sonraki adımı. */
export function emptyCopy(total: number, f: ChatFilters): EmptyCopy {
  if (total === 0) {
    return {
      title: "Henüz sohbet yok",
      description:
        "Bağlı bir hatta ilk mesaj geldiğinde sohbet burada görünür. Hatların bağlı olduğunu Hatlar sayfasından denetleyin.",
      action: "lines",
    };
  }
  const query = f.query.trim();
  if (query) {
    return {
      title: `“${query}” için sonuç yok`,
      description:
        "Ad, numara, Lead adı ve son mesajda arandı. Yazımı denetleyin ya da süzgeçleri temizleyin.",
      action: "clear",
    };
  }
  const n = activeFilterCount(f) + (f.tab === "all" ? 0 : 1) + (f.alert ? 1 : 0);
  const onlyMine =
    (f.tab === "mine" && n === 1) || (f.assign === "mine" && f.tab === "all" && n === 1);
  if (onlyMine) {
    return {
      title: "Size atanmış sohbet yok",
      description:
        "Zoho'da sahibi siz olan sohbetler burada listelenir; eşleşme adınızla yapılır. Atama Zoho'dan değişir.",
      action: "clear",
    };
  }
  if (f.alert && n === 1) {
    return {
      title: "Bekleme uyarısı yok",
      description: `${WARN_MINUTES} dk ve daha uzun süredir yanıt bekleyen sohbet yok.`,
      action: "clear",
    };
  }
  return {
    title: "Bu süzgeçlere uyan sohbet yok",
    description: `${n} süzgeç etkin. Temizleyerek tüm sohbetleri görün.`,
    action: "clear",
  };
}

/** Satırın ekran okuyucu adı: önce ad ve dikkat gerektiren durum, sonra ayrıntı. */
export function rowLabel(p: {
  title: string;
  unread: number;
  wait: string | null;
  lineName: string;
  time: string;
  preview: string;
  tags: string[];
  zohoError: boolean;
}): string {
  const preview = p.preview.length > 120 ? `${p.preview.slice(0, 119)}…` : p.preview;
  return [
    p.title,
    p.unread > 0 ? `${p.unread} okunmamış` : null,
    p.wait ? `${p.wait} yanıt bekliyor` : null,
    p.zohoError ? "Zoho hatası" : null,
    `hat ${p.lineName}`,
    p.time,
    p.tags.length > 0 ? `etiket: ${p.tags.join(", ")}` : null,
    preview,
  ]
    .filter(Boolean)
    .join(", ");
}
export const LINE_COLORS = 8;

/** Hattın renk sırası: listedeki yerine göre (sunucu hatları açılış sırasıyla verir). */
export function lineTone(lines: LineView[], lineId: string): number {
  return (
    Math.max(
      0,
      lines.findIndex((l) => l.id === lineId),
    ) % LINE_COLORS
  );
}

export const LINE_STATUS: Record<string, string> = {
  WORKING: "Bağlı",
  SCAN_QR_CODE: "QR bekleniyor",
  STARTING: "Başlıyor",
  STOPPED: "Kapalı",
  NONE: "Bağlanmadı",
  FAILED: "Başarısız",
  UNREACHABLE: "WAHA'ya ulaşılamıyor",
};
export const statusLabel = (status: string) => LINE_STATUS[status] ?? status;
