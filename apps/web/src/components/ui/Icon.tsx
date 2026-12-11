import type { ReactNode } from "react";

export type IconName =
  | "inbox"
  | "phone"
  | "grid"
  | "list"
  | "users"
  | "chart"
  | "search"
  | "filter"
  | "back"
  | "panel"
  | "sidebar"
  | "more"
  | "settings"
  | "check"
  | "lock"
  | "alert"
  | "play"
  | "pause"
  | "file"
  | "download"
  | "whatsapp"
  | "plus"
  | "refresh"
  | "clock"
  | "star"
  | "shield"
  | "close"
  | "link"
  | "qr"
  | "paperclip"
  | "smile"
  | "note"
  | "send"
  | "mic"
  | "logout"
  | "chevron";

const PATHS: Record<IconName, ReactNode> = {
  inbox: (
    <>
      <path d="M4 13.5V7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6.5" />
      <path d="M4 13.5h4.2l1.6 2.5h4.4l1.6-2.5H20V17a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    </>
  ),
  phone: (
    <>
      <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </>
  ),
  grid: (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  list: (
    <>
      <path d="M8.5 6h12M8.5 12h12M8.5 18h12" />
      <path d="M3.5 6h1M3.5 12h1M3.5 18h1" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M2.8 19.5a6.2 6.2 0 0 1 12.4 0" />
      <path d="M16.5 5.4a3.2 3.2 0 0 1 0 6" />
      <path d="M18.4 19.5a5.6 5.6 0 0 0-2.6-4.6" />
    </>
  ),
  chart: (
    <>
      <path d="M4 19.5V11" />
      <path d="M10 19.5V4.5" />
      <path d="M16 19.5v-6" />
      <path d="M21 19.5H3" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-3.6-3.6" />
    </>
  ),
  filter: (
    <>
      <path d="M4 6.5h16" />
      <path d="M7 12h10" />
      <path d="M10 17.5h4" />
    </>
  ),
  back: <path d="M15 5.5 8 12l7 6.5" />,
  panel: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M14.5 4.5v15" />
    </>
  ),
  /* Sol kenar çubuğu aç/kapa (ray). */
  sidebar: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <path d="M9.5 4.5v15" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  settings: (
    <>
      {/* Dilim 9: diş üstleri ve araları yay; köşeli çokgen yerine yumuşak dişli. */}
      <path d="M10.33 5.3L10.56 2.91A9.2 9.2 0 0 1 13.44 2.91L13.67 5.3A6.9 6.9 0 0 1 15.55 6.09L17.41 4.56A9.2 9.2 0 0 1 19.44 6.59L17.91 8.45A6.9 6.9 0 0 1 18.7 10.33L21.09 10.56A9.2 9.2 0 0 1 21.09 13.44L18.7 13.67A6.9 6.9 0 0 1 17.91 15.55L19.44 17.41A9.2 9.2 0 0 1 17.41 19.44L15.55 17.91A6.9 6.9 0 0 1 13.67 18.7L13.44 21.09A9.2 9.2 0 0 1 10.56 21.09L10.33 18.7A6.9 6.9 0 0 1 8.45 17.91L6.59 19.44A9.2 9.2 0 0 1 4.56 17.41L6.09 15.55A6.9 6.9 0 0 1 5.3 13.67L2.91 13.44A9.2 9.2 0 0 1 2.91 10.56L5.3 10.33A6.9 6.9 0 0 1 6.09 8.45L4.56 6.59A9.2 9.2 0 0 1 6.59 4.56L8.45 6.09A6.9 6.9 0 0 1 10.33 5.3Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  check: <path d="m5 12.5 4.5 4.5L19 6.5" />,
  lock: (
    <>
      <rect x="4.5" y="10" width="15" height="10" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    </>
  ),
  alert: (
    <>
      <path d="M12 8.5v5" />
      <path d="M12 16.8h.01" />
      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
    </>
  ),
  play: <path d="M8 5.2v13.6L19 12z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="13.9" y="5" width="3.6" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  file: (
    <>
      <path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z" />
      <path d="M14 2.5V8h5.5" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v11" />
      <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  whatsapp: (
    <path
      d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.2 14.1c-.2.6-1.2 1.2-1.7 1.2-.5.1-1 .1-1.6-.1-.4-.1-.9-.3-1.5-.6-2.6-1.1-4.3-3.8-4.4-4-.1-.2-1.1-1.4-1.1-2.7s.7-1.9.9-2.2c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.4l.8 2c.1.2.1.4 0 .6l-.4.6-.4.4c-.1.1-.3.3-.1.5.2.3.9 1.4 1.9 2.3 1.3 1.2 2.3 1.5 2.6 1.7.3.1.5.1.7-.1l1-1.2c.2-.2.4-.2.6-.1l2 .9c.2.1.4.2.4.3.1.2.1.8-.1 1.4Z"
      fill="currentColor"
      stroke="none"
    />
  ),
  plus: (
    <>
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 6.2" />
      <path d="M20 5.5V11h-5.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  star: <path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8-5.3-2.8-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z" />,
  shield: (
    <>
      <path d="M12 3 4.5 6v6c0 4.2 3.1 7.6 7.5 9 4.4-1.4 7.5-4.8 7.5-9V6z" />
      <path d="m8.8 12 2.2 2.2 4.2-4.2" />
    </>
  ),
  close: (
    <>
      <path d="m6 6 12 12" />
      <path d="m18 6-12 12" />
    </>
  ),
  link: (
    <>
      <path d="M10 13.8a4 4 0 0 0 5.7 0l2.8-2.8a4 4 0 0 0-5.7-5.7L11.5 6.6" />
      <path d="M14 10.2a4 4 0 0 0-5.7 0l-2.8 2.8a4 4 0 0 0 5.7 5.7l1.3-1.3" />
    </>
  ),
  qr: (
    <>
      <rect x="3.5" y="3.5" width="6" height="6" rx="1.5" />
      <rect x="14.5" y="3.5" width="6" height="6" rx="1.5" />
      <rect x="3.5" y="14.5" width="6" height="6" rx="1.5" />
      <path d="M14.5 14.5h2.5v2.5h-2.5z" />
      <path d="M20.5 14.5v2" />
      <path d="M14.5 20.5h2" />
      <path d="M20 20.5h.5" />
    </>
  ),
  paperclip: (
    <path d="m20.5 12-8 8a5 5 0 0 1-7-7l8-8a3.4 3.4 0 0 1 4.8 4.8l-8 8a1.8 1.8 0 0 1-2.5-2.5l7.3-7.3" />
  ),
  smile: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.5 14.2s1.4 1.8 3.5 1.8 3.5-1.8 3.5-1.8" />
      <path d="M9.3 9.5h.01" />
      <path d="M14.7 9.5h.01" />
    </>
  ),
  note: (
    <>
      <path d="M5 6.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H9.5L5 19.5z" />
      <path d="M8.5 9h7" />
      <path d="M8.5 12h4.5" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 18v3" />
    </>
  ),
  logout: (
    <>
      <path d="M14 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h8" />
      <path d="M10 12h10" />
      <path d="m16.5 8.5 3.5 3.5-3.5 3.5" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  send: (
    <>
      <path d="M4 12 20 4.5 13.5 20l-2.3-6.2z" />
      <path d="m11.2 13.8 3.4-3.4" />
    </>
  ),
};

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className ? `icon ${className}` : "icon"}
    >
      {PATHS[name]}
    </svg>
  );
}
