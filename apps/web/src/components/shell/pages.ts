import { lazy } from "react";

/*
 * Rota başına tembel sayfalar (tasarım planı, §Hareket ve hız). Gelen kutusu ve giriş ana
 * pakettedir; diğer sayfalar ayrı parça olarak derlenir. Yalnız IZGI_SPLIT=1 derlemesinde
 * kullanılır: sandbox sunucusu bugün yalnız index.html, app.js ve app.css sunduğu için varsayılan
 * derleme bunun yerine pages-static.ts'i alır (vite.config.ts). İki dosya aynı adları dışa
 * aktarmalıdır. Ayrıntı: docs/devir/tasarim-dilim3-notlar.md.
 */
export const FollowPage = lazy(() =>
  import("../follow/FollowPage").then((m) => ({ default: m.FollowPage })),
);
export const LinesPage = lazy(() =>
  import("../lines/LinesPage").then((m) => ({ default: m.LinesPage })),
);
export const UsersPage = lazy(() =>
  import("../users/UsersPage").then((m) => ({ default: m.UsersPage })),
);
export const SettingsPage = lazy(() =>
  import("../settings/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
export const GuidePage = lazy(() =>
  import("../guide/GuidePage").then((m) => ({ default: m.GuidePage })),
);
export const MyLine = lazy(() => import("../lines/MyLine").then((m) => ({ default: m.MyLine })));
export const ReportsPage = lazy(() =>
  import("../reports/ReportsPage").then((m) => ({ default: m.ReportsPage })),
);
