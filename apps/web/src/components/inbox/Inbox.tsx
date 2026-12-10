import { useState } from "react";

import type { Tab } from "../../domain/inbox";
import type { StateView } from "../../services/api";
import { EmptyState } from "../ui/EmptyState";
import { ChatList } from "./ChatList";
import { Conversation } from "./Conversation";
import { DetailsPanel } from "./DetailsPanel";

export function Inbox({
  state,
  offline,
  chatId,
  reload,
}: {
  state: StateView;
  offline: boolean;
  chatId: string | null;
  reload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [lineId, setLineId] = useState(() => sessionStorage.getItem("izgi-hat") ?? "");
  const [tab, setTab] = useState<Tab>("all");
  const [tagId, setTagId] = useState("");
  // Kullanıcı kartındaki "sahibi olduğu sohbetler" buraya taşır (yalnız yönetici ekranı).
  const [owner, setOwner] = useState(() => sessionStorage.getItem("izgi-sahip") ?? "");
  const [details, setDetails] = useState(() => window.innerWidth >= 1360);
  const chat = state.chats.find((c) => c.id === chatId) ?? null;
  const selectLine = (id: string) => {
    sessionStorage.setItem("izgi-hat", id);
    setLineId(id);
  };

  return (
    <div className={chat ? "inbox inbox--open" : "inbox"}>
      <ChatList
        state={state}
        selected={chatId}
        query={query}
        onQuery={setQuery}
        lineId={state.lines.some((l) => l.id === lineId) ? lineId : ""}
        onLine={selectLine}
        tab={tab}
        onTab={setTab}
        tagId={state.tags.some((t) => t.id === tagId) ? tagId : ""}
        onTag={setTagId}
        owner={owner}
        onOwner={(next) => {
          sessionStorage.setItem("izgi-sahip", next);
          setOwner(next);
        }}
      />
      {chat ? (
        <Conversation
          key={chat.id}
          chat={chat}
          state={state}
          offline={offline}
          reload={reload}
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
          // Gelen kutusu yalnız yöneticiye açıktır.
          isAdmin
          reload={reload}
          onClose={() => setDetails(false)}
        />
      )}
    </div>
  );
}
