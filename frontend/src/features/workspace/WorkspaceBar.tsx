import type { RefObject } from "react";
import { Icon } from "../../Common";
import { i18nConfig, setLocale, t, type Locale } from "../../i18n";

type Props = {
  language: Locale;
  onLanguage: (language: Locale) => void;
  guideButton: RefObject<HTMLButtonElement>;
  onGuide: () => void;
  menuButton: RefObject<HTMLButtonElement>;
  onMenu: () => void;
  menuOpen: boolean;
  onProjects: () => void;
  hasProject: boolean;
  mobile: boolean;
};

export function Chevron({down = false}: {down?: boolean}) {
  return <svg className="ab-chevron" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={down ? "M3 6l5 5 5-5" : "M6 3l5 5-5 5"}/>
  </svg>;
}

export function LayerMark() {
  return <svg className="layer-mark" viewBox="0 0 40 40" aria-hidden="true">
    {[18,10,2].map((y,i)=><path key={y} transform={`translate(0 ${y})`} d="M2 9 18 1Q20 0 22 1L38 9Q40.5 10.5 38 12L22 20Q20 21 18 20L2 12Q-.5 10.5 2 9Z" fill={["#2286ff","#238dff","#55acff"][i]} fillOpacity={i===0?1:.84} stroke="white" strokeWidth=".5"/>)}
  </svg>;
}

export function WorkspaceBar({ language, onLanguage, mobile, onProjects, onGuide, onMenu, menuOpen, menuButton, guideButton, hasProject }: Props) {
  return <header className={mobile ? "workspace-bar mobilebar" : "workspace-bar topbar"} aria-hidden={mobile && menuOpen}>
    {mobile && hasProject && <button ref={menuButton} type="button" className="mobile-menu"
      aria-label={menuOpen ? t("Close navigation menu") : t("Open navigation menu")}
      aria-expanded={menuOpen} aria-controls="workspace-navigation" onClick={onMenu}>
      <Icon page="list"/>
    </button>}
    <button className="brand" type="button" onClick={onProjects} aria-label={t("Projects")} title={t("Projects")}>
      <LayerMark/><span>AgentBoard <small>V2</small></span>
    </button>
    <div className="workspace-actions">
      <button ref={guideButton} className="guide-trigger" type="button" onClick={onGuide} aria-label={t("AgentBuild guide")}>
        <svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" strokeLinejoin="round" fill="none" aria-hidden="true">
          <path d="M12 6Q7 2 1.8 5.2v15q5.2-3.2 10.2.2 5-3.4 10.2-.2v-15Q17 2 12 6v14.4"/>
        </svg>
        <span>{t("AgentBuild guide")}</span>
      </button>
      <label className="language-picker">
        <svg width="21" height="21" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.65" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4.1" ry="10"/><path d="M2.6 8.5h18.8M2.6 15.5h18.8"/>
        </svg>
        <span aria-hidden="true">{i18nConfig.supported[language]}</span><Chevron down/>
        <select value={language} aria-label={t("Language")} onChange={event => {
          const next = event.currentTarget.value as Locale;
          setLocale(next);
          onLanguage(next);
        }}>
          {Object.entries(i18nConfig.supported).map(([code, name]) =>
            <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
      </label>
    </div>
  </header>;
}
