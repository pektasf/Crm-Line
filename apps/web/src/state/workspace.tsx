import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";

import { filterChats, filterCounts, markRead, unreadTotal } from "../domain/chats";
import type { Chat, ChatFilter, DemoMode, Line } from "../domain/types";
import { loadWorkspace } from "../services/mock-api";

type Status = "loading" | "ready" | "error";

type State = {
  chats: Chat[];
  lines: Line[];
  status: Status;
  demo: DemoMode;
  filter: ChatFilter;
  query: string;
  detailOpen: boolean;
};

type Action =
  | { type: "loading" }
  | { type: "hydrated"; chats: Chat[]; lines: Line[] }
  | { type: "failed" }
  | { type: "filter"; filter: ChatFilter }
  | { type: "query"; query: string }
  | { type: "demo"; demo: DemoMode }
  | { type: "toggle-detail" }
  | { type: "read"; id: string }
  | { type: "media-retry"; messageId: string };

const initialState: State = {
  chats: [],
  lines: [],
  status: "loading",
  demo: "normal",
  filter: "all",
  query: "",
  detailOpen: true,
};

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "loading":
      return { ...state, status: "loading" };
    case "hydrated":
      return { ...state, status: "ready", chats: action.chats, lines: action.lines };
    case "failed":
      return { ...state, status: "error" };
    case "filter":
      return { ...state, filter: action.filter };
    case "query":
      return { ...state, query: action.query };
    case "demo":
      return { ...state, demo: action.demo };
    case "toggle-detail":
      return { ...state, detailOpen: !state.detailOpen };
    case "read": {
      const index = state.chats.findIndex((chat) => chat.id === action.id);
      if (index < 0) return state;
      const chat = state.chats[index];
      if (!chat || chat.unread === 0) return state;
      const chats = state.chats.slice();
      chats[index] = markRead(chat);
      return { ...state, chats };
    }
    case "media-retry": {
      let changed = false;
      const chats = state.chats.map((chat) => {
        if (!chat.messages.some((message) => message.id === action.messageId)) return chat;
        changed = true;
        return {
          ...chat,
          messages: chat.messages.map((message) =>
            message.id === action.messageId
              ? { ...message, body: { type: "image" as const, alt: "Diş röntgeni" } }
              : message,
          ),
        };
      });
      return changed ? { ...state, chats } : state;
    }
  }
}

export type WorkspaceValue = {
  status: Status;
  demo: DemoMode;
  filter: ChatFilter;
  query: string;
  detailOpen: boolean;
  counts: Record<ChatFilter, number>;
  unread: number;
  visibleChats: Chat[];
  currentChat: Chat | null;
  lines: Line[];
  activeLine: Line | null;
  setFilter: (filter: ChatFilter) => void;
  setQuery: (query: string) => void;
  setDemo: (demo: DemoMode) => void;
  toggleDetail: () => void;
  retryMedia: (messageId: string) => void;
  reload: () => void;
};

const WorkspaceContext = createContext<WorkspaceValue | null>(null);

export function WorkspaceProvider({
  children,
  activeChatId,
}: {
  children: ReactNode;
  activeChatId: string | null;
}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [attempt, reload] = useReducer((value: number) => value + 1, 0);

  useEffect(() => {
    const controller = new AbortController();
    dispatch({ type: "loading" });
    loadWorkspace(controller.signal)
      .then((data) => dispatch({ type: "hydrated", chats: data.chats, lines: data.lines }))
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        dispatch({ type: "failed" });
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (activeChatId) dispatch({ type: "read", id: activeChatId });
  }, [activeChatId, state.status]);

  const value = useMemo<WorkspaceValue>(() => {
    const visibleChats = filterChats(state.chats, state.filter, state.query);
    const currentChat =
      state.chats.find((chat) => chat.id === activeChatId) ?? visibleChats[0] ?? null;
    const activeLine = state.lines.find((line) => line.status === "connected") ?? null;

    return {
      status: state.status,
      demo: state.demo,
      filter: state.filter,
      query: state.query,
      detailOpen: state.detailOpen,
      counts: filterCounts(state.chats),
      unread: unreadTotal(state.chats),
      visibleChats,
      currentChat,
      lines: state.lines,
      activeLine,
      setFilter: (filter) => dispatch({ type: "filter", filter }),
      setQuery: (query) => dispatch({ type: "query", query }),
      setDemo: (demo) => dispatch({ type: "demo", demo }),
      toggleDetail: () => dispatch({ type: "toggle-detail" }),
      retryMedia: (messageId) => dispatch({ type: "media-retry", messageId }),
      reload,
    };
  }, [state, activeChatId]);

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceValue {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace, WorkspaceProvider içinde kullanılmalı");
  return value;
}
