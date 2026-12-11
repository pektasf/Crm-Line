import { useCallback, useEffect, useRef, useState } from "react";

import {
  isSettingsSection,
  ownerSyncText,
  SETTINGS_SECTIONS,
  waitThresholdText,
  type SettingsSectionId,
} from "../../domain/settings";
import { setShortcutsOn, shortcutsOn } from "../../lib/key-target";
import { settingsHash, settingsSection } from "../../lib/route";
import { api, type OpsView, type StateView } from "../../services/api";
import { OpsPanel } from "../follow/OpsPanel";
import { ChangePassword } from "../users/ChangePassword";
import { ZohoCard } from "../zoho/ZohoCard";
import { CannedSettings } from "./CannedSettings";
import { TagSettings } from "./TagSettings";
import "./settings.css";

/** Bölüm başlığına kaydırır ve odağı başlığa verir (hash değişmez). */
function jumpTo(id: SettingsSectionId) {
  const target = document.getElementById(`settings-${id}`);
  if (!target) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const heading = target.querySelector<HTMLElement>("h2");
  if (heading) {
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
}

/** Kart başlığı + gövde; tablo kartı iskeleti (sözleşme §3.10). */
function Card({
  id,
  title,
  hint,
  children,
}: {
  id: SettingsSectionId;
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div id={`settings-${id}`} className="settings__section">
      <section className="card tablecard" aria-labelledby={`settings-${id}-title`}>
        <header className="cardhead">
          <div>
            <h2 id={`settings-${id}-title`}>{title}</h2>
            <p>{hint}</p>
          </div>
        </header>
        {children}
      </section>
    </div>
  );
}

function Shortcuts({ onHelp }: { onHelp: () => void }) {
  const [on, setOn] = useState(shortcutsOn);
  return (
    <div className="settings__pad">
      <label className="settings__check">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked);
            setShortcutsOn(e.target.checked);
          }}
        />
        Tek tuşlu kısayollar açık
      </label>
      <p className="settings__hint">
        Kapalıyken yalnız değiştiricili kısayollar (Ctrl/⌘ + K gibi) çalışır.
      </p>
      <button type="button" className="btn" onClick={onHelp}>
        Kısayol listesini göster
      </button>
    </div>
  );
}

function Info() {
  const [ops, setOps] = useState<OpsView | null | undefined>(undefined);
  useEffect(() => {
    api.ops().then(setOps, () => setOps(null));
  }, []);
  return (
    <dl className="settings__info">
      <div>
        <dt>Bekleme eşikleri</dt>
        <dd>{waitThresholdText()}</dd>
      </div>
      <div>
        <dt>Sahip eşitleme aralığı</dt>
        <dd>{ops === undefined ? "…" : ownerSyncText(ops?.ownerSync)}</dd>
      </div>
    </dl>
  );
}

/** Yönetici ayarları (sözleşme §6): bölümler birbirini dışlamaz, tek sayfada kartlar. */
export function SettingsPage({
  state,
  offline = false,
  onHelp,
}: {
  state: StateView;
  offline?: boolean;
  onHelp: () => void;
}) {
  const scrolled = useRef<string | null>(null);
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  // #/settings/<bölüm> bağlantıları (ör. "İşletme'ye git") ilgili bölüme kaydırır.
  useEffect(() => {
    const wanted = settingsSection(hash);
    if (!isSettingsSection(wanted) || scrolled.current === hash) return;
    scrolled.current = hash;
    jumpTo(wanted);
  }, [hash]);

  const onNav = useCallback(
    (id: SettingsSectionId) => (e: React.MouseEvent) => {
      e.preventDefault();
      jumpTo(id);
    },
    [],
  );

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <h1 className="sr-only">Ayarlar</h1>
      <div className="settings">
        <nav className="settings__nav" aria-label="Ayarlar bölümleri">
          <ul>
            {SETTINGS_SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={settingsHash(s.id)} onClick={onNav(s.id)}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="settings__main">
          <Card id="account" title="Hesap" hint="Kendi parolanız">
            <ChangePassword bare />
          </Card>
          <div id="settings-zoho" className="settings__section">
            <ZohoCard offline={offline} />
          </div>
          <Card id="canned" title="Hazır yanıtlar" hint="Yanıt kutusunda / ile seçilir">
            <CannedSettings offline={offline} />
          </Card>
          <Card id="tags" title="Etiketler" hint="Sohbetlere eklenen etiketler">
            <TagSettings offline={offline} />
          </Card>
          <div id="settings-ops" className="settings__section">
            <OpsPanel state={state} offline={offline} />
          </div>
          <Card id="shortcuts" title="Kısayollar" hint="Klavye tercihleri">
            <Shortcuts onHelp={onHelp} />
          </Card>
          <Card id="info" title="Bilgi" hint="Salt okunur; buradan değiştirilemez">
            <Info />
          </Card>
        </div>
      </div>
    </div>
  );
}
