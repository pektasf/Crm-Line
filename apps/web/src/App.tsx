import { useCallback, useEffect, useMemo, useState } from "react";

import type { PaletteItem, PaletteSource } from "./domain/palette";
import { navigate } from "./lib/use-route";

import { Login } from "./components/auth/Login";
import { Inbox, InboxPlaceholder } from "./components/inbox/Inbox";
import { LazyPage, PageSkeleton } from "./components/shell/PageBoundary";
import { FollowPage, LinesPage, MyLine, UsersPage } from "./components/shell/pages";
import { CommandPalette } from "./components/shell/CommandPalette";
import { NAV } from "./components/shell/nav";
import { Rail } from "./components/shell/Rail";
import { ShortcutHelp } from "./components/shell/ShortcutHelp";
import { requestComposer, useAppKeys } from "./components/shell/use-app-keys";
import { TopBar } from "./components/shell/TopBar";
import { useHashRoute } from "./lib/use-route";
import { api, type Me, type User } from "./services/api";
import { useLiveState } from "./state/use-live-state";

export function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [offline, setOffline] = useState(false);
  const load = useCallback(async () => {
    try {
      setMe(await api.me());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    void load();
    // Süresi dolan veya kapatılan oturum giriş ekranına döner.
    const timer = setInterval(() => void load(), 30_000);
    return () => clearInterval(timer);
  }, [load]);

  if (!me) return <p className="boot">{offline ? "Panele ulaşılamıyor." : "Yükleniyor…"}</p>;
  if (!me.user) return <Login me={me} onDone={load} />;
  const logout = () => void api.logout().then(load);
  return me.user.role === "admin" ? (
    <AdminPanel user={me.user} onLogout={logout} />
  ) : (
    <LazyPage id="myline">
      <MyLine name={me.user.name} onLogout={logout} />
    </LazyPage>
  );
}

function AdminPanel({ user, onLogout }: { user: User; onLogout: () => void }) {
  const route = useHashRoute();
  const { state, offline, updatedAt, reload } = useLiveState(route.chatId);
  const inbox = route.view === "inbox";
  const [overlay, setOverlay] = useState<"palette" | "help" | null>(null);
  const [users, setUsers] = useState<User[] | null>(null);
  useAppKeys({
    role: user.role,
    onPalette: () => setOverlay("palette"),
    onHelp: () => setOverlay("help"),
  });
  // Kullanıcı listesi palet ilk açıldığında bir kez alınır (yeni uç yok).
  useEffect(() => {
    if (overlay !== "palette" || users) return;
    api.users().then(setUsers, () => undefined);
  }, [overlay, users]);
  const chats = state?.chats;
  const lines = state?.lines;
  const source = useMemo<PaletteSource>(
    () => ({
      chats: chats ?? [],
      lines: lines ?? [],
      users,
      pages: NAV,
      actions: [
        ...(route.chatId
          ? [
              { id: "note", label: "İç not yaz", hint: "N" },
              { id: "reply", label: "WhatsApp yanıtı yaz", hint: "R" },
            ]
          : []),
        { id: "help", label: "Klavye kısayolları", hint: "?" },
        { id: "logout", label: "Çıkış yap" },
      ],
    }),
    [chats, lines, users, route.chatId],
  );
  const close = () => setOverlay(null);
  const run = (item: PaletteItem) => {
    close();
    if (item.target.type === "hash") return navigate(item.target.hash);
    const id = item.target.id;
    if (id === "note" || id === "reply") requestComposer(id);
    else if (id === "help") setOverlay("help");
    else if (id === "logout") onLogout();
  };
  const waiting = state?.chats.filter((c) => c.waitingSince !== null).length ?? 0;
  const notices = [
    // Gelen kutusunda kopukluk listede (role=alert, yeniden dene) gösterilir; çift duyuru olmasın.
    offline && !inbox && "Panele ulaşılamıyor; ekrandaki bilgi eski olabilir.",
    state?.killed && "Kapatma anahtarı açık: gönderim ve Zoho yazımı durduruldu.",
    state?.zohoNote,
    state?.backfillNote,
  ].filter((n): n is string => !!n);

  return (
    <div className="app">
      <Rail view={route.view} waiting={waiting} name={user.name} onLogout={onLogout} />
      <div className="app__main">
        <TopBar
          view={route.view}
          lines={state?.lines ?? null}
          offline={offline}
          onPalette={() => setOverlay("palette")}
          onHelp={() => setOverlay("help")}
        />
        {notices.length > 0 && (
          <div className="banner" role="status">
            {notices.join(" · ")}
          </div>
        )}
        {!state ? (
          inbox ? (
            <InboxPlaceholder offline={offline} reload={reload} />
          ) : (
            <PageSkeleton />
          )
        ) : route.view === "follow" ? (
          <LazyPage id="follow">
            <FollowPage state={state} />
          </LazyPage>
        ) : route.view === "lines" ? (
          <LazyPage id="lines">
            <LinesPage state={state} reload={reload} />
          </LazyPage>
        ) : route.view === "users" ? (
          <LazyPage id="users">
            <UsersPage me={user} state={state} />
          </LazyPage>
        ) : (
          <Inbox
            state={state}
            me={user.name}
            offline={offline}
            updatedAt={updatedAt}
            chatId={route.chatId}
            reload={reload}
          />
        )}
      </div>
      {overlay === "palette" && <CommandPalette source={source} onRun={run} onClose={close} />}
      {overlay === "help" && <ShortcutHelp onClose={close} />}
    </div>
  );
}
