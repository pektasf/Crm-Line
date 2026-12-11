import { viewAllowed, type Role } from "../../domain/access";
import type { View } from "../../lib/route";
import type { IconName } from "../ui/Icon";

/** Yönetici bölümleri: yan menü ve üst çubuk aynı adları kullanır. */
export const NAV: readonly { view: View; icon: IconName; label: string }[] = [
  { view: "inbox", icon: "inbox", label: "Gelen kutusu" },
  { view: "follow", icon: "clock", label: "Takip" },
  { view: "lines", icon: "phone", label: "Hatlar" },
  { view: "users", icon: "users", label: "Kullanıcılar" },
  { view: "reports", icon: "chart", label: "Raporlar" },
  { view: "settings", icon: "settings", label: "Ayarlar" },
  { view: "myline", icon: "phone", label: "Hattım" },
];

/** Rolün görebileceği bölümler (yan menü, komut paleti). */
export const navFor = (role: Role) => NAV.filter((n) => viewAllowed(n.view, role));

export const viewLabel = (view: View) => NAV.find((n) => n.view === view)?.label ?? "";
