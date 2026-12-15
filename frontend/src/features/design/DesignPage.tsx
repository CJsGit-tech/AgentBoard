import { Alert, Button, Loader, Menu } from "@mantine/core";
import { useCallback, useEffect, useState } from "react";
import { errorText, stamp } from "../../model";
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
export function DesignPage({ project }: { project: string }) {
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

  if (error && !design) return <Alert color="red" role="alert">Could not load the canvas. {error} <button className="link" onClick={load}>Retry</button></Alert>;
  if (!design) return <div className="design-loading"><Loader size="sm" /> Loading canvas…</div>;

  const draft = design.draft;
  const live = design.live_version;
  const heading = <div className="heading design-heading">
    <div>
      <h1>Canvas</h1>
      <p>{design.screens.length} screens · {design.components.length} shared components
        {live ? ` · v${live} is live` : " · nothing saved yet"}</p>
    </div>
    <div className="design-version-tools">
      <Menu position="bottom-end" withinPortal>
        <Menu.Target><Button size="sm" variant="default" disabled={busy}>New version</Button></Menu.Target>
        <Menu.Dropdown>
          {draft?.dirty ? <Menu.Label>Save or discard the Draft first</Menu.Label> : <>
            <Menu.Label>Minor changes: start from</Menu.Label>
            {design.versions.slice(0, 6).map(v => <Menu.Item key={v.version} onClick={() => void act(() => startDraft(project, { from_version: v.version }), "draft")}>
              v{v.version} · {v.name}{v.version === live ? " (live)" : ""}</Menu.Item>)}
            {!design.versions.length && <Menu.Item disabled>No saved version yet</Menu.Item>}
            <Menu.Divider />
            <Menu.Item onClick={() => void act(() => startDraft(project, { fresh: true }), "draft")}>Start fresh · full rebuild</Menu.Item>
          </>}
        </Menu.Dropdown>
      </Menu>
    </div>
  </div>;

  if (viewing === null) return <>
    {heading}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    <VersionList design={design} boardURL={boardURL} openBoard={openBoard} />
  </>;


  // Save / Discard appear only while the Draft has unsaved changes.
  const status = design.viewing === "draft" && draft?.dirty ? <div className="cb-card is-dirty">
    <div><b>Draft</b> · {draft.changes.length} {draft.changes.length === 1 ? "change" : "changes"} not saved</div>
    {!saving && <div className="design-actions">
      <Button size="xs" onClick={() => setSaving(true)} disabled={busy}>Save as v{(live || 0) + 1}</Button>
      <Button size="xs" variant="default" disabled={busy} onClick={() => void act(() => discardDraft(project))}>Discard</Button>
    </div>}
    {saving && <SaveForm next={(live || 0) + 1} busy={busy} onCancel={() => setSaving(false)}
      onSave={async (name, note) => { if (await act(() => saveVersion(project, name, note), "live")) setSaving(false); }} />}
  </div> : null;

  const back = <button className="cb-tb" onClick={() => chooseVersion(null, true)}>← Versions</button>;

  if (!design.renderer || !design.screens.length) return <>
    {heading}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    {status}
    <div className="design-empty">
      <h2>{draft?.kind === "rebuild" ? "Rebuild in progress" : "No screens yet"}</h2>
      <p>Run <b>Create Visuals</b> with your agent. It proposes shared components first, lays out screens from them,
        and puts them in the Draft here. Review the Draft, then save it as a version for builders to use.</p>
    </div>
  </>;

  return <>
    {(error || problem) && <div className="cb-alert">{problem && <Alert color="red" role="alert">{problem}</Alert>}
      {error && <Alert color="yellow" role="status">Refresh failed; showing the last loaded board. {error}</Alert>}</div>}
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

const since = (verb: string, time: string) => ago(time).replace(/^Active/, verb);

function VersionList({ design, boardURL, openBoard }: {
  design: Design; boardURL: (v: Viewing) => string; openBoard: (v: Viewing) => (e: React.MouseEvent) => void;
}) {
  const draft = design.draft;
  const live = design.live_version;
  const components = draft?.component_count || 0;
  const changedNow = draft?.changed_components || 0;
  return <div className="design-versions">
    <div className="folders" aria-label="Canvas versions">
      {draft && (draft.dirty || !live) && <VersionCard tone="draft"
        overline={draft.kind === "rebuild" ? "Draft · full rebuild" : draft.base_version ? `Draft · from v${draft.base_version}` : "Draft"}
        chip={{ text: draft.dirty ? `${draft.changes.length} unsaved` : "Not saved yet", tone: "amber" }}
        title="Work in progress"
        note={draft.dirty ? draft.changes.join(" · ") : "Review the Draft, then save it as the first version."}
        figure={String(draft.changes.length)} figureText={`unsaved ${draft.changes.length === 1 ? "change" : "changes"} · builders don't see these yet`}
        bar={{ part: changedNow, whole: Math.max(components, 1), label: `${changedNow} of ${components} components changed in the Draft` }}
        footLeft={draft.updated_by ? `Last change by ${draft.updated_by}` : "Draft"} footRight={since("Changed", draft.updated_at)}
        href={boardURL("draft")} onOpen={openBoard("draft")} />}
      {design.versions.map(v => <VersionCard key={v.version}
        overline={`Version ${v.version}${v.kind === "rebuild" ? " · Rebuild" : ""}`}
        chip={v.version === live ? { text: "Live", tone: "green" } : undefined}
        title={v.name} note={v.note}
        figure={String(v.screen_count)} figureText={`screens · ${v.component_count} components · ${v.changed_components} changed`}
        bar={{ part: v.changed_components, whole: Math.max(v.component_count, 1),
          label: `${v.changed_components} of ${v.component_count} components new or changed in v${v.version}` }}
        footLeft={`${stamp(v.saved_at)} · ${v.publisher}`} footRight={since("Saved", v.saved_at)}
        href={boardURL(v.version)} onOpen={openBoard(v.version)} />)}
      {design.legacy.map(l => <VersionCard key={l.document_id + l.version} external
        overline={`Legacy canvas · v${l.version}`} chip={{ text: "Old viewer", tone: "grey" }}
        title={l.document_name} note={l.change_note || "Published before board versions."}
        figure={l.screen_count ? String(l.screen_count) : "—"} figureText={l.screen_count ? "screens · one HTML bundle" : "one HTML bundle"}
        footLeft={stamp(l.published_at)} footRight={since("Published", l.published_at)}
        href={`#canvas/${encodeURIComponent(l.document_id)}/${l.version}`} />)}
    </div>
    {!draft && !design.versions.length && !design.legacy.length && <div className="folder-empty">
      <h2>No screens yet</h2>
      <p>Run <b>Create Visuals</b> with your agent. Its screens appear here as a Draft to review and save.</p>
    </div>}
    <p className="design-legend"><i className="design-seg-changed" /> New or changed components <i className="design-seg-same" /> Unchanged</p>
  </div>;
}
