import { AppShell } from "./components/shell/AppShell";
import { Inbox } from "./components/inbox/Inbox";
import { LinesPage } from "./components/lines/LinesPage";
import { ConnectPage } from "./components/connect/ConnectPage";
import { DesignPage } from "./components/design/DesignPage";
import type { AppRoute } from "./lib/route";
import { useHashRoute } from "./lib/use-route";
import { WorkspaceProvider, useWorkspace } from "./state/workspace";

export function App() {
  const route = useHashRoute();
  const activeChatId = route.view === "inbox" ? route.chatId : null;

  return (
    <WorkspaceProvider activeChatId={activeChatId}>
      <Shell route={route} />
    </WorkspaceProvider>
  );
}

function Shell({ route }: { route: AppRoute }) {
  const { unread } = useWorkspace();

  return (
    <>
      <a className="skip" href="#main">
        İçeriğe geç
      </a>
      <AppShell view={route.view} unread={unread}>
        {route.view === "inbox" ? <Inbox selectedId={route.chatId} /> : null}
        {route.view === "lines" ? <LinesPage /> : null}
        {route.view === "connect" ? <ConnectPage /> : null}
        {route.view === "design" ? <DesignPage /> : null}
      </AppShell>
    </>
  );
}
