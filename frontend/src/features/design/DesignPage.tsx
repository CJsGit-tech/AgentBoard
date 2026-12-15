import { locale, t } from "../../i18n";
import { Alert, Button, Loader, Menu } from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import { errorText, stamp } from "../../model";
import { Icon } from "../../Common";
import { ago } from "../charts/primitives";
import {
  type Design, type Viewing, discardDraft, readDesign, saveVersion, startDraft,
} from "./design-api";
import { CanvasBoard } from "./CanvasBoard";
import { SaveForm } from "./SaveForm";
import "./design.css";

const param = (name: string) => new URLSearchParams(location.hash.split("?")[1] || "").get(name) || "";
/** No version in the URL means the version list; a version opens that board. */
function viewingFromURL(): Viewing | null {
  const v = param("version");
  return v === "draft" ? "draft" : v === "live" ? "live" : /^\d+$/.test(v) ? Number(v) : null;
}

/**
 * The Canvas tab: one board at a time — the Draft, or any saved version.
 * Builders use saved versions; all changes collect in the Draft until someone saves it as the next version.
 */
export function DesignPage({ project, openGuide }: { project: string; openGuide: () => void }) {
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState<Viewing | null>(viewingFromURL);
  const [screenId, setScreenId] = useState(() => param("screen"));
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setDesign(await readDesign(project, viewing ?? "live"));
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }, [project, viewing]);

  useEffect(() => {
    void load();
    // Agents work through MCP; keep the board current without a manual reload.
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 3000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const follow = () => { setViewing(viewingFromURL()); if (param("screen")) setScreenId(param("screen")); };
    window.addEventListener("hashchange", follow);
    window.addEventListener("popstate", follow);
    return () => { window.removeEventListener("hashchange", follow); window.removeEventListener("popstate", follow); };
  }, []);


  function remember(next: { version?: Viewing | null; screen?: string }, push = false) {
    const query = new URLSearchParams(location.hash.split("?")[1] || "");
    if (next.version !== undefined) {
      if (next.version === null) { query.delete("version"); query.delete("screen"); }
      else query.set("version", String(next.version));
    }
    if (next.screen) query.set("screen", next.screen);
    const text = query.toString();
    const url = location.hash.split("?")[0] + (text ? "?" + text : "");
    if (push) history.pushState(history.state, "", url);
    else history.replaceState(history.state, "", url);
  }
  const listURL = location.hash.split("?")[0];
  const boardURL = (v: Viewing) => `${listURL}?version=${v}`;
  function chooseVersion(v: Viewing | null, push = false) {
    setViewing(v); setProblem(""); setSaving(false); remember({ version: v }, push);
    if (push) window.scrollTo({ top: 0 });
  }
  const openBoard = (v: Viewing) => (e: React.MouseEvent) => { e.preventDefault(); chooseVersion(v, true); };
  async function act(action: () => Promise<Design>, then?: Viewing) {
    setBusy(true);
    setProblem("");
    try {
      const next = await action();
      if (then !== undefined) { setViewing(then); remember({ version: then }); }
      setDesign(next);
      return true;
    } catch (e) {
      setProblem(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (error && !design) return <Alert color="red" role="alert">{t("Could not load the canvas.")} {error} <button className="link" onClick={load}>{t("Retry")}</button></Alert>;
  if (!design) return <div className="design-loading"><Loader size="sm" /> {t("Loading canvas…")}</div>;

  const draft = design.draft;
  const live = design.live_version;
  const hasDesign = !!(draft || design.screens.length || design.versions.length || design.legacy.length);
  const heading = <div className="heading design-heading">
    <div>
      <h1>{t("Canvas")}</h1>
      {hasDesign && <p>{t("{screens} screens · {components} shared components", { screens: design.screens.length, components: design.components.length })}
        {live ? t(" · v{version} is live", { version: live }) : t(" · nothing saved yet")}</p>}
    </div>
    <div className="design-version-tools">
      {!hasDesign ? <Button variant="default" className="mast-action" disabled={busy} onClick={() => void act(() => startDraft(project, { fresh: true }), "draft")}>{t("New version")}</Button> :
      <Menu position="bottom-end" withinPortal>
        <Menu.Target><Button size="sm" variant="default" disabled={busy}>{t("New version")}</Button></Menu.Target>
        <Menu.Dropdown>
          {draft?.dirty ? <Menu.Label>{t("Save or discard the Draft first")}</Menu.Label> : <>
            <Menu.Label>{t("Minor changes: start from")}</Menu.Label>
            {design.versions.slice(0, 6).map(v => <Menu.Item key={v.version} onClick={() => void act(() => startDraft(project, { from_version: v.version }), "draft")}>
              v{v.version} · {v.name}{v.version === live ? t(" (live)") : ""}</Menu.Item>)}
            {!design.versions.length && <Menu.Item disabled>{t("No saved version yet")}</Menu.Item>}
            <Menu.Divider />
            <Menu.Item onClick={() => void act(() => startDraft(project, { fresh: true }), "draft")}>{t("Start fresh · full rebuild")}</Menu.Item>
          </>}
        </Menu.Dropdown>
      </Menu>}
    </div>
  </div>;

  if (viewing === null) return <>
    {heading}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    <VersionList openGuide={openGuide} design={design} boardURL={boardURL} openBoard={openBoard} />
  </>;


  // Save / Discard appear only while the Draft has unsaved changes.
  const status = design.viewing === "draft" && draft?.dirty ? <div className="cb-card is-dirty">
    <div><b>{t("Draft")}</b> · {t(draft.changes.length === 1 ? "{count} change not saved" : "{count} changes not saved", { count: draft.changes.length })}</div>
    {!saving && <div className="design-actions">
      <Button size="xs" onClick={() => setSaving(true)} disabled={busy}>{t("Save as v")}{(live || 0) + 1}</Button>
      <Button size="xs" variant="default" disabled={busy} onClick={() => void act(() => discardDraft(project))}>{t("Discard")}</Button>
    </div>}
    {saving && <SaveForm next={(live || 0) + 1} busy={busy} onCancel={() => setSaving(false)}
      onSave={async (name, note) => { if (await act(() => saveVersion(project, name, note), "live")) setSaving(false); }} />}
  </div> : null;

  const back = <button className="cb-tb" onClick={() => chooseVersion(null, true)}>{t("← Versions")}</button>;

  if (!design.renderer || !design.screens.length) return <>
    {heading}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    {status}
    <div className="quiet-empty canvas-start">
      <span className="step-symbol"><Icon page="Design"/></span>
      <h2>{draft?.kind === "rebuild" ? t("Rebuild in progress") : t("No screens yet")}</h2>
      <p><b>{t("Run Create Visuals")}</b> {t("with your agent. It proposes shared components first, lays out screens from them, and puts them in the Draft here. Review the Draft, then save it as a version for builders to use.")}</p>
      <Button className="mast-action" onClick={openGuide}>{t("Open AgentBuild Guide")}</Button>
    </div>
  </>;

  return <>
    {(error || problem) && <div className="cb-alert">{problem && <Alert color="red" role="alert">{problem}</Alert>}
      {error && <Alert color="yellow" role="status">{t("Refresh failed; showing the last loaded board.")} {error}</Alert>}</div>}
    <CanvasBoard key={JSON.stringify([design.project, design.viewing, design.renderer.digest])} design={design}
      initialScreen={screenId || undefined} status={status} toolbar={back} />
  </>;
}

/** A version card, styled like the Project cards: overline, title, note, a figure with a bar, and dates. */
function VersionCard({ overline, chip, title, note, figure, figureText, bar, footLeft, footRight, href, onOpen, tone, external }: {
  overline: string; chip?: { text: string; tone: "amber" | "green" | "violet" | "grey" }; title: string; note: string;
  figure: string; figureText: string; bar?: { part: number; whole: number; label: string }; footLeft: string; footRight: string;
  href: string; onOpen?: (e: React.MouseEvent) => void; tone?: "draft"; external?: boolean;
}) {
  return <article className={"folder v5-project design-version-card" + (tone ? " is-" + tone : "")}
    onClick={e => { if ((e.target as HTMLElement).closest("a")) return; if (external) window.open(href, "_blank", "noopener"); else onOpen?.(e); }}>
    <div className="folder-body">
      <div className="v5-project__top">
        <span className="overline">{overline}</span>
        {chip && <span className="v5-chip design-chip" data-tone={chip.tone}>{chip.text}</span>}
      </div>
      <h2><a className="folder-title" href={href} onClick={onOpen} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
        {title}{external ? " ↗" : ""}</a></h2>
      <p className="folder-description">{note}</p>
      <div className="v5-project__progress">
        <div className="v5-project__figure"><b>{figure}</b><span>{figureText}</span></div>
        {bar ? <div className="cv-seg" style={{ height: 8 }} role="img" aria-label={bar.label} title={bar.label}>
          {bar.part > 0 && <span className="cv-seg__part design-seg-changed" style={{ flexGrow: bar.part }} />}
          {bar.whole - bar.part > 0 && <span className="cv-seg__part design-seg-same" style={{ flexGrow: bar.whole - bar.part }} />}
        </div> : <div className="cv-seg" style={{ height: 8 }}><span className="cv-seg__part design-seg-same" style={{ flexGrow: 1 }} /></div>}
      </div>
      <footer className="v5-project__foot">
        <span>{footLeft}</span>
        <span>{footRight}</span>
      </footer>
    </div>
  </article>;
}

const since = (verb: "Changed" | "Saved" | "Published", time: string) =>
  locale() === "zh-TW" ? t(verb + " at {time}", { time: stamp(time) }) : ago(time).replace(/^Active/, verb);

function VersionList({ design, boardURL, openBoard, openGuide }: {
  openGuide: () => void;
  design: Design; boardURL: (v: Viewing) => string; openBoard: (v: Viewing) => (e: React.MouseEvent) => void;
}) {
  const draft = design.draft;
  const live = design.live_version;
  const components = draft?.component_count || 0;
  const changedNow = draft?.changed_components || 0;
  return <div className="design-versions">
    <div className="folders" aria-label={t("Canvas versions")}>
      {draft && (draft.dirty || !live) && <VersionCard tone="draft"
        overline={draft.kind === "rebuild" ? t("Draft · full rebuild") : draft.base_version ? t("Draft · from v{version}", { version: draft.base_version }) : t("Draft")}
        chip={{ text: draft.dirty ? t("{count} unsaved", { count: draft.changes.length }) : t("Not saved yet"), tone: "amber" }}
        title={t("Work in progress")}
        note={draft.dirty ? draft.changes.join(" · ") : t("Review the Draft, then save it as the first version.")}
        figure={String(draft.changes.length)} figureText={t(draft.changes.length === 1 ? "unsaved change · builders don't see these yet" : "unsaved changes · builders don't see these yet")}
        bar={{ part: changedNow, whole: Math.max(components, 1), label: t("{count} of {total} components changed in the Draft", { count: changedNow, total: components }) }}
        footLeft={draft.updated_by ? t("Last change by {name}", { name: draft.updated_by }) : t("Draft")} footRight={since("Changed", draft.updated_at)}
        href={boardURL("draft")} onOpen={openBoard("draft")} />}
      {design.versions.map(v => <VersionCard key={v.version}
        overline={`${t("Version")} ${v.version}${v.kind === "rebuild" ? t(" · Rebuild") : ""}`}
        chip={v.version === live ? { text: t("Live"), tone: "green" } : undefined}
        title={v.name} note={v.note}
        figure={String(v.screen_count)} figureText={t("screens · {count} components · {changed} changed", { count: v.component_count, changed: v.changed_components })}
        bar={{ part: v.changed_components, whole: Math.max(v.component_count, 1),
          label: t("{count} of {total} components new or changed in v{version}", { count: v.changed_components, total: v.component_count, version: v.version }) }}
        footLeft={`${stamp(v.saved_at)} · ${v.publisher}`} footRight={since("Saved", v.saved_at)}
        href={boardURL(v.version)} onOpen={openBoard(v.version)} />)}
      {design.legacy.map(l => <VersionCard key={l.document_id + l.version} external
        overline={t("Legacy canvas · v{version}", { version: l.version })} chip={{ text: t("Old viewer"), tone: "grey" }}
        title={l.document_name} note={l.change_note || t("Published before board versions.")}
        figure={l.screen_count ? String(l.screen_count) : "—"} figureText={l.screen_count ? t("screens · one HTML bundle") : t("one HTML bundle")}
        footLeft={stamp(l.published_at)} footRight={since("Published", l.published_at)}
        href={`#canvas/${encodeURIComponent(l.document_id)}/${l.version}`} />)}
    </div>
    {!draft && !design.versions.length && !design.legacy.length && <div className="quiet-empty canvas-start">
      <span className="step-symbol"><Icon page="Design"/></span>
      <h2>{t("No screens yet")}</h2>
      <p><b>{t("Run Create Visuals")}</b> {t("with your agent. Its screens appear here as a Draft to review and save.")}</p>
      <Button className="mast-action" onClick={openGuide}>{t("Open AgentBuild Guide")}</Button>
    </div>}
    {!!design.versions.length && <p className="design-legend"><i className="design-seg-changed" /> {t("New or changed components")} <i className="design-seg-same" /> {t("Unchanged")}</p>}
  </div>;
}
