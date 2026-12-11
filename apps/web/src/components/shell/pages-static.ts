/*
 * pages.ts ile aynı arayüz, statik içe aktarım. Tek dosya derlemesinde (varsayılan) vite.config.ts
 * bu modülü pages.ts yerine koyar; LazyPage'in Suspense sınırı burada hiç askıya alınmaz.
 */
export { FollowPage } from "../follow/FollowPage";
export { LinesPage } from "../lines/LinesPage";
export { UsersPage } from "../users/UsersPage";
export { SettingsPage } from "../settings/SettingsPage";
export { GuidePage } from "../guide/GuidePage";
export { MyLine } from "../lines/MyLine";
export { ReportsPage } from "../reports/ReportsPage";
