import { Alert, Button, Loader, Menu, NativeSelect, SegmentedControl, Select, Slider, TextInput } from "@mantine/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorText, stamp } from "../../model";
import { ago } from "../charts/primitives";
import {
  type Design, type DesignComponent, type FieldSpec, type FieldValue, type Viewing,
  changesOf, discardDraft, labelOf, readDesign, saveVersion, setValues, startDraft, valuesOf,
} from "./design-api";
import { RendererFrame } from "./RendererFrame";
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
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [tab, setTab] = useState<"screens" | "components">("screens");
  const [query, setQuery] = useState("");
  const [sideQuery, setSideQuery] = useState("");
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
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const follow = () => { setViewing(viewingFromURL()); if (param("screen")) setScreenId(param("screen")); };
    window.addEventListener("hashchange", follow);
    window.addEventListener("popstate", follow);
    return () => { window.removeEventListener("hashchange", follow); window.removeEventListener("popstate", follow); };
  }, []);

  const values = useMemo(() => design ? valuesOf(design) : {}, [design]);
  const screen = design?.screens.find(s => s.id === screenId) || design?.screens[0];
  useEffect(() => { setState(""); }, [screen?.id]);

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
  function chooseScreen(id: string) { setScreenId(id); remember({ screen: id }); }
  function chooseVersion(v: Viewing | null, push = false) {
    setViewing(v); setOpen(null); setProblem(""); setSaving(false); remember({ version: v }, push);
    if (push) window.scrollTo({ top: 0 });
  }
  const openBoard = (v: Viewing) => (e: React.MouseEvent) => { e.preventDefault(); chooseVersion(v, true); };
  function chooseComponent(id: string) {
    if (!design) return;
    if (screen && !screen.uses.includes(id)) {
      const other = design.screens.find(s => s.uses.includes(id));
      if (other) chooseScreen(other.id);
    }
    setOpen(id);
    window.setTimeout(() => document.getElementById("card-" + id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
  }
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
  const options = [
    ...(draft ? [{ group: "Working", items: [{ value: "draft", label: draft.dirty ? `Draft · ${draft.changes.length} unsaved` : "Draft" }] }] : []),
    ...(design.versions.length ? [{ group: "Saved versions", items: design.versions.map(v => ({
      value: String(v.version), label: `v${v.version} · ${v.name}${v.version === live ? " · Live" : ""}${v.kind === "rebuild" ? " · Rebuild" : ""}` })) }] : []),
    ...(design.legacy.length ? [{ group: "Legacy canvases", items: design.legacy.map(l => ({
      value: `legacy:${l.document_id}:${l.version}`, label: `${l.document_name} · canvas v${l.version}` })) }] : []),
  ];
  const selected = viewing === null ? null : design.viewing === "draft" ? "draft" : String(design.viewing);
  function pick(value: string | null) {
    if (!value) return;
    if (value.startsWith("legacy:")) {
      const [, doc, v] = value.split(":");
      window.open(`#canvas/${encodeURIComponent(doc)}/${v}`, "_blank", "noopener");
      return;
    }
    chooseVersion(value === "draft" ? "draft" : Number(value));
  }

  const heading = <div className="heading design-heading">
    <div>
      {viewing !== null && <a className="design-back" href={listURL} onClick={e => { e.preventDefault(); chooseVersion(null, true); }}>← All versions</a>}
      <h1>Canvas</h1>
      <p>{design.screens.length} screens · {design.components.length} shared components
        {live ? ` · v${live} is live` : " · nothing saved yet"}</p>
    </div>
    <div className="design-version-tools">
      {viewing !== null && options.length > 0 && <Select size="sm" w={270} data={options} value={selected} onChange={pick} allowDeselect={false}
        aria-label="Choose a version" comboboxProps={{ withinPortal: true }} />}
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

  const bar = design.viewing === "draft" && draft ? <div className={"design-bar" + (draft.dirty ? " dirty" : "")}>
    <div className="design-bar-text">
      <b>Draft</b>{draft.kind === "rebuild" ? " · full rebuild" : draft.base_version ? ` · from v${draft.base_version}` : ""}
      {draft.dirty
        ? <> · {draft.changes.length} {draft.changes.length === 1 ? "change" : "changes"} not saved<ul>{draft.changes.slice(0, 4).map(c => <li key={c}>{c}</li>)}
            {draft.changes.length > 4 && <li>and {draft.changes.length - 4} more</li>}</ul></>
        : <> · same as {live ? `v${live}` : "nothing yet"}. Change a switch, or ask your agent, to start the next version.</>}
    </div>
    {draft.dirty && !saving && <div className="design-actions">
      <Button size="xs" onClick={() => setSaving(true)} disabled={busy}>Save as v{(live || 0) + 1}</Button>
      <Button size="xs" variant="default" disabled={busy} onClick={() => void act(() => discardDraft(project))}>Discard</Button>
    </div>}
    {saving && <SaveForm next={(live || 0) + 1} busy={busy} onCancel={() => setSaving(false)}
      onSave={async (name, note) => { if (await act(() => saveVersion(project, name, note), "live")) setSaving(false); }} />}
  </div> : design.version ? <div className="design-bar saved">
    <div className="design-bar-text">
      <b>v{design.version.version} · {design.version.name}</b>{design.version.version === live ? " · Live, builders use this" : " · Read-only"}
      <span> · {design.version.note} · {design.version.publisher}, {stamp(design.version.saved_at)}</span>
    </div>
    {draft && <Button size="xs" variant="default" onClick={() => chooseVersion("draft")}>{draft.dirty ? "Open the Draft" : "Edit in the Draft"}</Button>}
  </div> : null;

  if (!design.renderer || !screen) return <>
    {heading}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    {bar}
    <div className="design-empty">
      <h2>{draft?.kind === "rebuild" ? "Rebuild in progress" : "No screens yet"}</h2>
      <p>Run <b>Create Visuals</b> with your agent. It proposes shared components first, lays out screens from them,
        and puts them in the Draft here. Review the Draft, then save it as a version for builders to use.</p>
    </div>
  </>;

  const renderer = design.renderer;
  const onScreen = design.components.filter(c => screen.uses.includes(c.id));
  const screenName = (id: string) => design.screens.find(s => s.id === id)?.name || id;
  const match = (q: string, text: string) => !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase());
  const navComponents = design.components.filter(c => match(query, c.name + " " + c.id));
  const cards = onScreen.filter(c => match(sideQuery, c.name + " " + c.id));

  return <>
    {heading}
    {error && <Alert color="yellow" role="status" mb="md">Refresh failed; showing the last loaded board. {error}</Alert>}
    {problem && <Alert color="red" role="alert" mb="md">{problem}</Alert>}
    {bar}
    <div className="design-page">
      <nav className="design-panel design-nav" aria-label="Canvas navigator">
        <SegmentedControl fullWidth size="xs" radius="md" value={tab} onChange={v => { setTab(v as "screens" | "components"); setQuery(""); }}
          data={[{ value: "screens", label: `Screens ${design.screens.length}` }, { value: "components", label: `Components ${design.components.length}` }]} />
        {tab === "components" && design.components.length > 8 &&
          <TextInput size="xs" mt={8} placeholder="Find a component" value={query} onChange={e => setQuery(e.currentTarget.value)} aria-label="Find a component" />}
        <div className="design-nav-list">
          {tab === "screens" ? design.screens.map(s => <button key={s.id} className={s.id === screen.id ? "on" : ""} aria-current={s.id === screen.id || undefined}
            onClick={() => chooseScreen(s.id)}>
            <span><b>{s.name}{s.changed && <i className="design-dot" aria-label="Changed in the Draft" />}</b><small>{s.uses.length} components</small></span>
            <em>{s.version ? `v${s.version}` : "new"}</em></button>)
          : navComponents.map(c => <button key={c.id} className={(open === c.id ? "on " : "") + (screen.uses.includes(c.id) ? "" : "off")}
            onClick={() => chooseComponent(c.id)} title={c.job}>
            <span><b>{c.name}{c.changed && <i className="design-dot" aria-label="Changed in the Draft" />}</b>
              <small>{c.used_by.length} {c.used_by.length === 1 ? "screen" : "screens"}</small></span>
            <em>{c.version ? `v${c.version}` : "new"}</em></button>)}
        </div>
        <p className="design-nav-foot">Renderer v{renderer.version} · {renderer.change_note}</p>
      </nav>

      <section className="design-centre" aria-label={screen.name}>
        <header className="design-head">
          <div><h2>{screen.name}</h2><code>{screen.id} · {screen.version ? `v${screen.version}` : "new"}{screen.changed ? " · changed in Draft" : ""}</code></div>
          {screen.states.length > 1 && <SegmentedControl size="xs" radius="md"
            value={state || screen.states[0]} onChange={setState} data={screen.states.map(s => ({ value: s, label: s.replace(/-/g, " ") }))} />}
        </header>
        <RendererFrame key={renderer.url} className="design-screen" url={renderer.url} title={screen.name + " screen"} mode="screen"
          screen={screen.id} state={state || screen.states[0]} values={values} highlight={hover || open}
          onSelect={id => { if (screen.uses.includes(id)) chooseComponent(id); }} />
        <p className="design-foot">
          {screen.stories.join(", ") || "No stories listed"}
          {screen.history[0] && <> · v{screen.history[0].version}: {screen.history[0].change_note}</>}
        </p>
      </section>

      <aside className="design-side" aria-label="Components on this screen">
        <div className="design-side-head">
          <h3>On this screen · {onScreen.length}</h3>
          {onScreen.length > 6 && <TextInput size="xs" placeholder="Find" value={sideQuery} onChange={e => setSideQuery(e.currentTarget.value)} aria-label="Find a component on this screen" />}
        </div>
        <div className="design-side-list">
          {cards.map(c => <ComponentCard key={c.id} component={c} rendererUrl={renderer.url} values={values} editable={design.editable}
            open={open === c.id} toggle={() => setOpen(open === c.id ? null : c.id)} onHover={setHover}
            others={c.used_by.filter(id => id !== screen.id).map(screenName)}
            onChange={(field, value) => act(() => setValues(project, c.id, { [field]: value }))} busy={busy} />)}
          {!cards.length && <p className="design-none">No component matches “{sideQuery}”.</p>}
        </div>
      </aside>
    </div>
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

function SaveForm({ next, busy, onSave, onCancel }: { next: number; busy: boolean; onSave: (name: string, note: string) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [missing, setMissing] = useState("");
  return <form className="design-save" onSubmit={e => {
    e.preventDefault();
    if (!name.trim() || !note.trim()) { setMissing("Give the version a short name and a one-line reason."); return; }
    onSave(name.trim(), note.trim());
  }}>
    <TextInput size="xs" placeholder={`v${next} name, e.g. Softer controls`} value={name} maxLength={80} aria-label="Version name"
      onChange={e => { setName(e.currentTarget.value); setMissing(""); }} autoFocus />
    <TextInput size="xs" placeholder="Why? One line" value={note} maxLength={500} aria-label="Reason for this version"
      onChange={e => { setNote(e.currentTarget.value); setMissing(""); }} />
    <Button size="xs" type="submit" loading={busy}>Save v{next}</Button>
    <Button size="xs" variant="default" onClick={onCancel} disabled={busy}>Cancel</Button>
    {missing && <p className="design-error" role="alert">{missing}</p>}
  </form>;
}

function ComponentCard({ component: c, rendererUrl, values, editable, open, toggle, onHover, others, onChange, busy }: {
  component: DesignComponent; rendererUrl: string; values: Record<string, Record<string, FieldValue>>; editable: boolean;
  open: boolean; toggle: () => void; onHover: (id: string | null) => void; others: string[];
  onChange: (field: string, value: FieldValue) => Promise<boolean>; busy: boolean;
}) {
  const shared = c.used_by.length > 1;
  const changes = changesOf(c);
  return <article id={"card-" + c.id} className={"design-card" + (open ? " open" : "")}
    onMouseEnter={() => onHover(c.id)} onMouseLeave={() => onHover(null)}>
    <button className="design-card-head" onClick={toggle} aria-expanded={open}>
      <span className="design-card-name"><b>{c.name}</b>{c.changed && <i className="design-dot" aria-label="Changed in the Draft" />}
        <small>{c.version ? `v${c.version}` : "new"}</small></span>
      <span className={"design-share " + (shared ? "shared" : "only")}>{shared ? `Shared · ${c.used_by.length}` : "Only here"}</span>
    </button>
    {open && <RendererFrame className="design-preview" url={rendererUrl} title={c.name + " preview"} mode="preview" component={c.id} values={values} />}
    {open && <div className="design-card-body">
      <p className="design-job">{c.job}</p>
      {Object.entries(c.fields).map(([name, spec]) =>
        <FieldControl key={name} name={name} spec={spec} value={c.values[name]}
          changed={!!c.live_values && c.values[name] !== c.live_values[name]}
          disabled={busy || !editable} onChange={value => void onChange(name, value)} />)}
      {changes.length > 0 && <p className="design-info warn">Changed in the Draft: {changes.map(d => `${d.label} ${d.from} → ${d.to}`).join(" · ")}.
        <br />Saving the next version updates this screen{others.length ? " and " + others.join(", ") : ""}.</p>}
      {changes.length === 0 && <p className="design-info">{!editable ? "Read-only: this is a saved version. Switch to the Draft to change it."
        : others.length ? `Also used on ${others.join(", ")}. A change here changes them too.` : "Used only on this screen."}</p>}
      {c.history.length > 0 && <details className="design-history">
        <summary>History · {c.history.length} {c.history.length === 1 ? "version" : "versions"}</summary>
        {c.history.map(h => <p key={h.version}><b>v{h.version}</b> · {h.change_note}
          {h.diff.length > 0 && <> · {h.diff.map(d => `${d.label}: ${d.from ?? "—"} → ${d.to}`).join(", ")}</>}
          <small> · {h.publisher} · {stamp(h.published_at)}</small></p>)}
      </details>}
    </div>}
  </article>;
}

function FieldControl({ name, spec, value, changed, disabled, onChange }: {
  name: string; spec: FieldSpec; value: FieldValue | undefined; changed: boolean; disabled: boolean; onChange: (v: FieldValue) => void;
}) {
  const label = <span className={"design-field-label" + (changed ? " changed" : "")}>{spec.label}{spec.range && <> · {labelOf(spec, value)}</>}</span>;
  if (spec.options) {
    const data = spec.options.map(([v, l]) => ({ value: v, label: l }));
    return <div className="design-field">{label}{data.length <= 4
      ? <SegmentedControl fullWidth size="xs" radius="md" data={data} value={String(value)} disabled={disabled}
          onChange={v => v !== value && onChange(v)} aria-label={spec.label} />
      : <NativeSelect size="xs" data={data} value={String(value)} disabled={disabled} aria-label={spec.label}
          onChange={e => onChange(e.currentTarget.value)} />}</div>;
  }
  const r = spec.range!;
  return <RangeControl key={name + String(value)} label={label} spec={spec} value={Number(value)} disabled={disabled}
    onChange={onChange} min={r.min} max={r.max} step={r.step} />;
}

function RangeControl({ label, spec, value, disabled, onChange, min, max, step }: {
  label: JSX.Element; spec: FieldSpec; value: number; disabled: boolean; onChange: (v: number) => void; min: number; max: number; step: number;
}) {
  const [local, setLocal] = useState(value);
  return <div className="design-field">{label}
    <Slider size="sm" min={min} max={max} step={step} value={local} disabled={disabled} label={v => labelOf(spec, v)}
      onChange={setLocal} onChangeEnd={v => { if (v !== value) onChange(Number(v.toFixed(6))); }} aria-label={spec.label} />
  </div>;
}
