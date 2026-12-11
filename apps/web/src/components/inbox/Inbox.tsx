import { useState } from "react";

import type { Assign, Pill, Status } from "../../domain/inbox";
import { DETAILS_PREF_KEY, DETAILS_WIDE_MIN, readDetailsOpen } from "../../domain/shell";
import type { StateView } from "../../services/api";
import { readOwnerFilter, writeOwnerFilter } from "../../state/use-line-filter";
import { useNotes } from "../../state/use-notes";
import { EmptyState } from "../ui/EmptyState";
import { ChatList, ChatListPlaceholder } from "./ChatList";
import { Conversation, DETAILS_TOGGLE_ID } from "./Conversation";
import { DetailsPanel } from "./DetailsPanel";

const isWide = () => window.innerWidth >= DETAILS_WIDE_MIN;

/**
 * Çekmece başlangıç durumu. Kayıtlı tercih yalnız geniş ekranda (yan sütun) uygulanır; dar ekranda
 * çekmece tuvalin üstüne örtüdür ve her zaman kapalı başlar (mevcut davranış).
 */
function initialDetails(): boolean {
  const wide = isWide();
  let stored: string | null = null;
  try {
    if (wide) stored = localStorage.getItem(DETAILS_PREF_KEY);
  } catch {
    // Depolama kapalıysa genişliğe göre varsayılan.
  }
  return readDetailsOpen(stored, wide);
}

/** Tercih yalnız geniş ekranda ve yalnız "1"/"0" olarak yazılır (hasta verisi yazılmaz). */
function storeDetails(open: boolean) {
  if (!isWide()) return;
  try {
    localStorage.setItem(DETAILS_PREF_KEY, open ? "1" : "0");
  } catch {
    // Depolama kapalıysa tercih yalnız bu oturumda geçerlidir.
  }
}

export function Inbox({
  state,
  me,
  offline,
  updatedAt,
  chatId,
  reload,
  isAdmin,
  userName,
  lineId,
  onLine,
}: {
  /**
   * Hat süzgeci (geçerli değer, `effectiveLine`): tek kaynak Panel'dir (ADR-022 karar 4); burada
   * yerel durum yoktur, ray ve kırıntı aynı değeri gösterir.
   */
  lineId: string;
  onLine: (id: string) => void;
  /** Danışmanda hat süzgeci ve "Müdahale et" yoktur (ADR-021). */
  isAdmin: boolean;
  /** Hat sahibinin adı (hat seçicide gösterilir/aranır); yalnız yönetici. */
  userName?: (userId: string | null) => string;
  state: StateView;
  /** Panel kullanıcısının adı ("Bana atanan" süzgeci). */
  me: string;
  offline: boolean;
  updatedAt: number | null;
  chatId: string | null;
  reload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  // Görünür haplar (Tümü, Okunmamış, Bekleme uyarısı); atama süzgeç penceresinde (S3).
  const [pill, setPill] = useState<Pill>("all");
  const [assign, setAssign] = useState<Assign>("");
  const [status, setStatus] = useState<Status>("");
  const [tagId, setTagId] = useState("");
  // Kullanıcı kartındaki "sahibi olduğu sohbetler" buraya taşır (yalnız yönetici ekranı).
  const [owner, setOwner] = useState(readOwnerFilter);
  const [details, setDetailsState] = useState(initialDetails);
  const setDetails = (open: boolean) => {
    storeDetails(open);
    setDetailsState(open);
  };
  // Kapat düğmesi ve Esc: odak çekmeceyi açan "Ayrıntılar" düğmesine döner.
  const closeDetails = () => {
    setDetails(false);
    document.getElementById(DETAILS_TOGGLE_ID)?.focus();
  };
  const chat = state.chats.find((c) => c.id === chatId) ?? null;
  const { notes, canWrite } = useNotes(chat?.id ?? null);
  const selectOwner = (next: string) => {
    writeOwnerFilter(next);
    setOwner(next);
  };
  const clear = () => {
    setQuery("");
    setPill("all");
    setAssign("");
    setStatus("");
    setTagId("");
    onLine("");
    selectOwner("");
  };

  return (
    <div className={chat ? "inbox inbox--open" : "inbox"}>
      <ChatList
        isAdmin={isAdmin}
        state={state}
        me={me}
        selected={chatId}
        filters={{
          query,
          lineId,
          pill,
          assign,
          status,
          tagId: state.tags.some((t) => t.id === tagId) ? tagId : "",
          owner,
        }}
        onQuery={setQuery}
        onLine={onLine}
        {...(userName ? { userName } : {})}
        onPill={setPill}
        onAssign={setAssign}
        onStatus={setStatus}
        onTag={setTagId}
        onOwner={selectOwner}
        onClear={clear}
        offline={offline}
        updatedAt={updatedAt}
        onRetry={reload}
      />
      {chat ? (
        <Conversation
          key={chat.id}
          chat={chat}
          state={state}
          isAdmin={isAdmin}
          offline={offline}
          reload={reload}
          notes={notes ?? []}
          detailsOpen={details}
          onDetails={() => setDetails(!details)}
        />
      ) : (
        <div className="inbox__empty">
          <EmptyState
            title="Bir sohbet seçin"
            description="Soldaki listeden izlemek istediğiniz sohbeti açın."
          />
        </div>
      )}
      {chat && details && (
        <DetailsPanel
          key={`zoho-${chat.id}`}
          chat={chat}
          tags={state.tags}
          notes={notes}
          canWriteNotes={canWrite}
          isAdmin={isAdmin}
          reload={reload}
          onClose={closeDetails}
        />
      )}
    </div>
  );
}

/** Veri henüz yokken gelen kutusu yerleşimi: liste iskeleti ya da bağlantı hatası. */
export function InboxPlaceholder({
  offline,
  reload,
}: {
  offline: boolean;
  reload: () => Promise<void>;
}) {
  return (
    <div className="inbox">
      <ChatListPlaceholder offline={offline} onRetry={reload} />
      <div className="inbox__empty" />
    </div>
  );
}
