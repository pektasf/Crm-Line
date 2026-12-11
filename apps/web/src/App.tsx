import { useCallback, useEffect, useState } from "react";

import { Login } from "./components/auth/Login";
import { Inbox, InboxPlaceholder } from "./components/inbox/Inbox";
import { LazyPage, PageSkeleton } from "./components/shell/PageBoundary";
import { FollowPage, LinesPage, MyLine, UsersPage } from "./components/shell/pages";
import { Rail } from "./components/shell/Rail";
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
        <TopBar view={route.view} lines={state?.lines ?? null} offline={offline} />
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
    </div>
  );
}
