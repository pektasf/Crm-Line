import { useEffect, useState } from "react";

import { inboxHash } from "../../lib/route";
import { navigate } from "../../lib/use-route";
import { useWorkspace } from "../../state/workspace";
import { ChatList } from "./ChatList";
import { Conversation } from "./Conversation";
import { DetailsPanel } from "./DetailsPanel";
import { MediaViewer } from "./MediaViewer";

export function Inbox({ selectedId }: { selectedId: string | null }) {
  const { currentChat, detailOpen, demo } = useWorkspace();
  const [preview, setPreview] = useState<string | null>(null);

  const chat = demo === "empty" || demo === "error" ? null : currentChat;
  const chatOpen = selectedId !== null;
  const classes = ["inbox"];

  if (chatOpen) classes.push("is-chat");
  if (!detailOpen || !chat) classes.push("is-nodetail");

  useEffect(() => {
    if (selectedId || !chat) return;
    if (window.matchMedia("(min-width: 861px)").matches) {
      navigate(inboxHash(chat.id));
    }
  }, [selectedId, chat]);

  return (
    <>
      <div className={classes.join(" ")}>
        <ChatList activeId={selectedId} onSelect={(id) => navigate(inboxHash(id))} />
        <Conversation chat={chat} onOpenImage={setPreview} />
        {detailOpen && chat ? <DetailsPanel chat={chat} /> : null}
      </div>

      {preview ? <MediaViewer alt={preview} onClose={() => setPreview(null)} /> : null}
    </>
  );
}
