import { useCallback, useEffect, useMemo, useState } from "react";

import { chatTitle } from "./domain/inbox";
import { effectiveLine } from "./domain/line-filter";
import type { PaletteItem, PaletteSource } from "./domain/palette";
import { railBadges } from "./domain/shell";
import { GUIDE_HASH, settingsHash } from "./lib/route";
import { usePoll } from "./state/use-poll";
import { navigate } from "./lib/use-route";

import { Login } from "./components/auth/Login";
import { Inbox, InboxPlaceholder } from "./components/inbox/Inbox";
import { LazyPage, PageSkeleton } from "./components/shell/PageBoundary";
import {
  FollowPage,
  GuidePage,
  LinesPage,
  MyLine,
  ReportsPage,
  SettingsPage,
  UsersPage,
} from "./components/shell/pages";
import { BannerArea } from "./components/shell/BannerArea";
import { CommandPalette } from "./components/shell/CommandPalette";
import { navFor } from "./components/shell/nav";
import { guardView } from "./domain/access";
import { Rail, RAIL_LINE_PICKER_ID } from "./components/shell/Rail";
import { ShortcutHelp } from "./components/shell/ShortcutHelp";
import { firstTransferNote, parseZohoReturn, zohoNotice } from "./domain/zoho";
import { requestComposer, useAppKeys } from "./components/shell/use-app-keys";
import { TopBar } from "./components/shell/TopBar";
import { EmptyState } from "./components/ui/EmptyState";
import { Icon } from "./components/ui/Icon";
import { useHashRoute } from "./lib/use-route";
import { api, type Me, type User } from "./services/api";
import { useLineFilter, writeOwnerFilter } from "./state/use-line-filter";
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
  }, [load]);
  // Süresi dolan veya kapatılan oturum giriş ekranına döner; gizli sekmede yoklama durur.
  usePoll(() => void load(), 30_000);

  if (!me) return <p className="boot">{offline ? "Panele ulaşılamıyor." : "Yükleniyor…"}</p>;
  if (!me.user) return <Login me={me} onDone={load} />;
  const logout = () => void api.logout().then(load);
  return <Panel user={me.user} onLogout={logout} />;
}

/**
 * Yönetici ve danışman aynı kabuğu kullanır (ADR-021). Danışmanda yalnız Gelen kutusu ve Hattım
 * vardır; yönetim sayfaları gizlidir ve adres çubuğundan girilirse Gelen kutusuna döner. Bu
 * yalnız yardımcıdır: güvenlik sunucudadır (yönetici uçları 403, başka hat 404).
 */
function Panel({ user, onLogout }: { user: User; onLogout: () => void }) {
  const route = useHashRoute();
  const isAdmin = user.role === "admin";
  const view = guardView(route.view, user.role);
  const { state, offline, updatedAt, reload } = useLiveState(route.chatId);
  const inbox = view === "inbox";
  const [overlay, setOverlay] = useState<"palette" | "help" | null>(null);
  const [users, setUsers] = useState<User[] | null>(null);
  // Hat süzgecinin tek kaynağı (ADR-022 karar 4): ray, liste, kırıntı, Takip ve palet okur/yazar.
  const [rawLineId, setLineId] = useLineFilter(isAdmin);
  // Gelen kutusu zaten açıkken de "diğer süzgeçleri temizle" geçerli olsun: kurucu, gelen
  // kutusunu yeniden kurar (yerel süzgeçler sıfırlanır, sahip süzgeci depodan yeniden okunur).
  const [inboxEpoch, setInboxEpoch] = useState(0);
  useAppKeys({
    role: user.role,
    onPalette: () => setOverlay("palette"),
    onHelp: () => setOverlay("help"),
  });
  // Zoho'dan dönüş sunucuda hâlâ #/lines'a gider (sunucu sabiti); kart Ayarlar'a taşındığı için
  // dönüş sorgusu varsa Ayarlar'ın Zoho bölümüne yönlendirilir.
  useEffect(() => {
    if (isAdmin && route.view === "lines" && parseZohoReturn(window.location.search)) {
      navigate(settingsHash("zoho"));
    }
  }, [isAdmin, route.view]);
  // Kullanıcı listesi (yalnız yönetici) açılışta bir kez alınır; hat seçici ve palet kişi adını
  // gösterir/arar. Yeni uç yok (mevcut GET /api/users).
  useEffect(() => {
    if (!isAdmin || users) return;
    api.users().then(setUsers, () => undefined);
  }, [users, isAdmin]);
  const userName = useCallback(
    (id: string | null) => users?.find((u) => u.id === id)?.name ?? "",
    [users],
  );
  const chats = state?.chats;
  const lines = state?.lines;
  const lineId = useMemo(
    () => effectiveLine(rawLineId, lines ?? [], isAdmin),
    [rawLineId, lines, isAdmin],
  );
  /**
   * Gelen kutusunu süzgeçle açar ("Hattı izle", kullanıcı kartı, palet): hat ve sahip süzgeci
   * yazılır, diğer süzgeçler gelen kutusu yeniden kurulurken sıfırlanır. Sohbet otomatik
   * açılmaz (okundu işareti ve audit chat.open yan etkisi, K44).
   */
  const showInbox = useCallback(
    (filter: { lineId?: string; owner?: string }) => {
      setLineId(filter.lineId ?? "");
      writeOwnerFilter(filter.owner ?? "");
      setInboxEpoch((n) => n + 1);
      navigate("#/inbox");
    },
    [setLineId],
  );
  const watchLine = useCallback((id: string) => showInbox({ lineId: id }), [showInbox]);
  const source = useMemo<PaletteSource>(
    () => ({
      chats: chats ?? [],
      lines: lines ?? [],
      users,
      pages: navFor(user.role),
      lineFilter: isAdmin,
      actions: [
        ...(route.chatId
          ? [
              { id: "note", label: "İç not yaz", hint: "N" },
              { id: "reply", label: "Müşteriye yaz", hint: "R" },
            ]
          : []),
        { id: "help", label: "Klavye kısayolları", hint: "?" },
        { id: "guide", label: "Kullanım kılavuzu" },
        { id: "logout", label: "Çıkış yap" },
      ],
    }),
    [chats, lines, users, route.chatId, user.role, isAdmin],
  );
  const close = () => setOverlay(null);
  const run = (item: PaletteItem) => {
    close();
    if (item.target.type === "hash") return navigate(item.target.hash);
    if (item.target.type === "line") return watchLine(item.target.id);
    const id = item.target.id;
    if (id === "note" || id === "reply") requestComposer(id);
    else if (id === "help") setOverlay("help");
    else if (id === "guide") navigate(GUIDE_HASH);
    else if (id === "logout") onLogout();
  };
  const counts = useMemo(() => railBadges(chats ?? [], lines ?? []), [chats, lines]);
  // Kırıntıdaki kişi adı: yalnız gelen kutusunda açık sohbet listede varsa (yeni veri yok).
  const openChat = inbox && route.chatId ? chats?.find((c) => c.id === route.chatId) : undefined;
  const chatName = openChat ? chatTitle(openChat) : null;
  const lineChip = isAdmin && inbox ? (lines?.find((l) => l.id === lineId)?.name ?? null) : null;
  const clearLine = () => {
    setLineId("");
    // Çip kalkınca odak kaybolmasın: hat seçicisine döner (≤760px'te gizliyse ana bölgeye).
    const picker = document.getElementById(RAIL_LINE_PICKER_ID);
    if (picker && picker.offsetParent !== null) picker.focus();
    else document.getElementById("main")?.focus();
  };
  const zoho = zohoNotice(state?.zohoNote);
  const notices = [
    // Gelen kutusunda kopukluk listede (role=alert, yeniden dene) gösterilir; çift duyuru olmasın.
    offline && !inbox && "Panele ulaşılamıyor; ekrandaki bilgi eski olabilir.",
    state?.backfillNote,
    firstTransferNote(state?.firstTransfer),
  ].filter((n): n is string => !!n);

  return (
    <div className="app">
      <button
        type="button"
        className="skiplink"
        onClick={() => document.getElementById("main")?.focus()}
      >
        İçeriğe geç
      </button>
      <Rail
        view={view}
        counts={counts}
        name={user.name}
        role={user.role}
        onLogout={onLogout}
        lineFilter={
          isAdmin && state
            ? {
                lines: state.lines,
                chats: state.chats,
                value: lineId,
                onChange: setLineId,
                userName,
              }
            : null
        }
      />
      <div className="app__main">
        <TopBar
          view={view}
          chatName={chatName}
          lineChip={lineChip}
          onClearLine={clearLine}
          lines={state?.lines ?? null}
          offline={offline}
          isAdmin={isAdmin}
          onPalette={() => setOverlay("palette")}
          onHelp={() => setOverlay("help")}
        />
        {/* Canlı bölgeler hep DOM'da (bant sonradan gelse de duyurulur); bant gelip gidince
            kaydırılmış içerik yerinde kalır (BannerArea). */}
        <BannerArea>
          <div role="status">
            {state?.killed && (
              <div className="banner banner--danger">
                <Icon name="shield" />
                Kapatma anahtarı açık: gönderim ve Zoho yazımı durduruldu.
                {isAdmin && view !== "settings" && <a href={settingsHash("ops")}>İşletme'ye git</a>}
              </div>
            )}
          </div>
          <div role="status">
            {(notices.length > 0 || zoho) && (
              <div className="banner banner--list">
                <Icon name="alert" />
                <ul className="banner__list">
                  {zoho && (
                    <li className="banner__item">
                      <span className="banner__title">{zoho.title}:</span>
                      <span>
                        {zoho.detail}
                        {zoho.kind === "gate" &&
                          !zoho.oauthRelated &&
                          " Zoho bağlantısı (OAuth) bundan ayrıdır."}
                      </span>
                      {isAdmin && view !== "settings" && (
                        <a href={settingsHash("zoho")}>Zoho ayarları</a>
                      )}
                    </li>
                  )}
                  {notices.map((n) => (
                    <li key={n} className="banner__item">
                      {n}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </BannerArea>
        <main id="main" className="app__content" tabIndex={-1}>
          {!state ? (
            inbox ? (
              <InboxPlaceholder offline={offline} reload={reload} />
            ) : offline ? (
              <div className="page page--center">
                <EmptyState
                  alert
                  icon="alert"
                  title="Bilgi yüklenemedi"
                  description="Panel sunucusuna ulaşılamıyor. Bağlantınızı denetleyip yeniden deneyin."
                >
                  <button type="button" className="btn" onClick={() => void reload()}>
                    <Icon name="refresh" /> Yeniden dene
                  </button>
                </EmptyState>
              </div>
            ) : (
              <PageSkeleton />
            )
          ) : view === "follow" ? (
            <LazyPage id="follow">
              <FollowPage state={state} offline={offline} onWatchLine={watchLine} />
            </LazyPage>
          ) : view === "lines" ? (
            <LazyPage id="lines">
              <LinesPage state={state} reload={reload} offline={offline} onWatchLine={watchLine} />
            </LazyPage>
          ) : view === "settings" ? (
            <LazyPage id="settings">
              <SettingsPage state={state} offline={offline} onHelp={() => setOverlay("help")} />
            </LazyPage>
          ) : view === "users" ? (
            <LazyPage id="users">
              <UsersPage me={user} state={state} offline={offline} onShowInbox={showInbox} />
            </LazyPage>
          ) : view === "reports" ? (
            <LazyPage id="reports">
              <ReportsPage state={state} offline={offline} />
            </LazyPage>
          ) : view === "guide" ? (
            <LazyPage id="guide">
              <GuidePage role={user.role} />
            </LazyPage>
          ) : view === "myline" ? (
            <LazyPage id="myline">
              <MyLine state={state} offline={offline} onLogout={onLogout} />
            </LazyPage>
          ) : (
            <Inbox
              key={inboxEpoch}
              isAdmin={isAdmin}
              userName={userName}
              state={state}
              me={user.name}
              offline={offline}
              updatedAt={updatedAt}
              chatId={route.chatId}
              reload={reload}
              lineId={lineId}
              onLine={setLineId}
            />
          )}
        </main>
      </div>
      {overlay === "palette" && <CommandPalette source={source} onRun={run} onClose={close} />}
      {overlay === "help" && <ShortcutHelp onClose={close} role={user.role} />}
    </div>
  );
}
