import { useCallback, useEffect, useRef, useState } from "react";

import {
  isSettingsSection,
  ownerSyncText,
  SETTINGS_SECTIONS,
  waitThresholdText,
  type SettingsSectionId,
} from "../../domain/settings";
import { setShortcutsOn, shortcutsOn } from "../../lib/key-target";
import { GUIDE_HASH, settingsHash, settingsSection } from "../../lib/route";
import { api, type OpsView, type StateView } from "../../services/api";
import { OpsPanel } from "../follow/OpsPanel";
import { ChangePassword } from "../users/ChangePassword";
import { Check } from "../ui/Field";
import { Icon, type IconName } from "../ui/Icon";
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

/** Bölüm ikonları (yalnız görünüm; mevcut ikon setinden, yeni ikon yok). */
const SECTION_ICON: Record<SettingsSectionId, IconName> = {
  account: "lock",
  zoho: "link",
  canned: "note",
  tags: "filter",
  ops: "shield",
  shortcuts: "grid",
  info: "clock",
};

/** Kart başlığı (ikon + başlık + alt başlık) + gövde; tasarım dili v2 SectionHeader. */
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
          <div className="cardhead__title">
            <span className="cardhead__icon" aria-hidden="true">
              <Icon name={SECTION_ICON[id]} />
            </span>
            <div>
              <h2 id={`settings-${id}-title`}>{title}</h2>
              <p>{hint}</p>
            </div>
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
    <div className="cardbody">
      <div className="formactions">
        <span className="formactions__start">
          <Check
            label="Tek tuşlu kısayollar açık"
            hint="Kapalıyken yalnız değiştiricili kısayollar (Ctrl/⌘ + K gibi) çalışır."
            checked={on}
            onChange={(e) => {
              setOn(e.target.checked);
              setShortcutsOn(e.target.checked);
            }}
          />
        </span>
        <button type="button" className="btn" onClick={onHelp}>
          Kısayol listesini göster
        </button>
      </div>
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

  // Son gidilen bölüm listede vurgulanır (yalnız görünüm; kaydırmayla izlenmez).
  const [current, setCurrent] = useState<SettingsSectionId | null>(null);
  useEffect(() => {
    const wanted = settingsSection(hash);
    if (isSettingsSection(wanted)) setCurrent(wanted);
  }, [hash]);

  const onNav = useCallback(
    (id: SettingsSectionId) => (e: React.MouseEvent) => {
      e.preventDefault();
      setCurrent(id);
      jumpTo(id);
    },
    [],
  );

  return (
    <div className={offline ? "page page--stale" : "page"}>
      <h1 className="sr-only">Ayarlar</h1>
      <div className="settings">
        <nav className="settings__nav card" aria-label="Ayarlar bölümleri">
          <p className="settings__navtitle" aria-hidden="true">
            Bölümler
          </p>
          <ul>
            {SETTINGS_SECTIONS.map((s) => (
              <li key={s.id}>
                <a
                  href={settingsHash(s.id)}
                  onClick={onNav(s.id)}
                  aria-current={current === s.id ? "location" : undefined}
                >
                  <Icon name={SECTION_ICON[s.id]} />
                  {s.label}
                </a>
              </li>
            ))}
            {/* Ayrı sayfa (bölüm değil): hash değişir, kılavuz açılır. */}
            <li className="settings__navsep">
              <a href={GUIDE_HASH}>
                <Icon name="note" />
                Kullanım kılavuzu
              </a>
            </li>
          </ul>
        </nav>
        <div className="settings__main">
          {/* Dar ekranda bölüm listesi gizli: kılavuz bağlantısı burada görünür. */}
          <a className="btn settings__guidelink" href={GUIDE_HASH}>
            <Icon name="note" /> Kullanım kılavuzu
          </a>
          <Card id="account" title="Hesap" hint="Kendi parolanız">
            <ChangePassword bare />
          </Card>
          <div id="settings-zoho" className="settings__section">
            <ZohoCard offline={offline} gateNote={state.zohoNote} killed={state.killed} />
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
