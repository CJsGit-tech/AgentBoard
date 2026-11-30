import { Alert, Button, Loader, NativeSelect, SegmentedControl, Slider, TextInput } from "@mantine/core";
import { useCallback, useEffect, useMemo, useState } from "react";
import { errorText, stamp } from "../../model";
import {
  type Design, type DesignComponent, type FieldSpec, type FieldValue,
  changeDraft, discardDraft, draftChanges, labelOf, publishComponent, readDesign, shownValues,
} from "./design-api";
import { RendererFrame } from "./RendererFrame";
import "./design.css";

/** Screens built from shared components: navigator · screen · that screen's component cards. */
export function DesignPage({ project }: { project: string }) {
  const [design, setDesign] = useState<Design | null>(null);
  const [error, setError] = useState("");
  const [screenId, setScreenId] = useState(() => new URLSearchParams(location.hash.split("?")[1] || "").get("screen") || "");
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [state, setState] = useState("");
  const [tab, setTab] = useState<"screens" | "components">("screens");
  const [query, setQuery] = useState("");
  const [sideQuery, setSideQuery] = useState("");

  const load = useCallback(async () => {
    try {
      setDesign(await readDesign(project));
      setError("");
    } catch (e) {
      setError(errorText(e));
    }
  }, [project]);

  useEffect(() => {
    void load();
    // Agents publish through MCP; keep the page current without a manual reload.
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const follow = () => {
      const id = new URLSearchParams(location.hash.split("?")[1] || "").get("screen");
      if (id) setScreenId(id);
    };
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);

  const values = useMemo(() => design ? shownValues(design) : {}, [design]);
  const screen = design?.screens.find(s => s.id === screenId) || design?.screens[0];
  useEffect(() => { setState(""); }, [screen?.id]);

  function chooseScreen(id: string) {
    setScreenId(id);
    const hash = location.hash.split("?")[0] + "?screen=" + encodeURIComponent(id);
    history.replaceState(history.state, "", hash);
  }
  function chooseComponent(id: string) {
    if (!design) return;
    if (screen && !screen.uses.includes(id)) {
      const other = design.screens.find(s => s.uses.includes(id));
      if (other) chooseScreen(other.id);
    }
    setOpen(id);
    window.setTimeout(() => document.getElementById("card-" + id)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
  }

  if (error && !design) return <Alert color="red" role="alert">Could not load the design. {error} <button className="link" onClick={load}>Retry</button></Alert>;
  if (!design) return <div className="design-loading"><Loader size="sm" /> Loading design…</div>;
  if (!design.renderer || !screen) return <div className="design-empty">
    <h2>No screens yet</h2>
    <p>Run <b>Create Visuals</b> with your agent. It builds shared components first, lays out screens from them,
      and publishes them here. After that you can adjust every component on this page without a rebuild.</p>
  </div>;

  const renderer = design.renderer;
  const onScreen = design.components.filter(c => screen.uses.includes(c.id));
  const screenName = (id: string) => design.screens.find(s => s.id === id)?.name || id;
  const match = (q: string, text: string) => !q.trim() || text.toLowerCase().includes(q.trim().toLowerCase());
  const navComponents = design.components.filter(c => match(query, c.name + " " + c.id));
  const cards = onScreen.filter(c => match(sideQuery, c.name + " " + c.id));
  const drafts = design.components.filter(c => c.draft).length;

  return <>
    <div className="heading design-heading">
      <div>
        <h1>Design</h1>
        <p>{design.screens.length} screens · {design.components.length} shared components · renderer v{renderer.version}
          {drafts > 0 && <> · <span className="design-draft-count">{drafts} unpublished {drafts === 1 ? "draft" : "drafts"}</span></>}</p>
      </div>
    </div>
    <div className="design-page">
      {error && <Alert color="yellow" role="status" className="design-alert">Refresh failed; showing the last loaded design. {error}</Alert>}
      <nav className="design-panel design-nav" aria-label="Design navigator">
        <SegmentedControl fullWidth size="xs" radius="md" value={tab} onChange={v => { setTab(v as "screens" | "components"); setQuery(""); }}
          data={[{ value: "screens", label: `Screens ${design.screens.length}` }, { value: "components", label: `Components ${design.components.length}` }]} />
        {tab === "components" && design.components.length > 8 &&
          <TextInput size="xs" mt={8} placeholder="Find a component" value={query} onChange={e => setQuery(e.currentTarget.value)} aria-label="Find a component" />}
        <div className="design-nav-list">
          {tab === "screens" ? design.screens.map(s => <button key={s.id} className={s.id === screen.id ? "on" : ""} aria-current={s.id === screen.id || undefined}
            onClick={() => chooseScreen(s.id)}>
            <span>{s.name}<small>{s.uses.length} components</small></span><em>v{s.version}</em></button>)
          : navComponents.map(c => <button key={c.id} className={(open === c.id ? "on " : "") + (screen.uses.includes(c.id) ? "" : "off")}
            onClick={() => chooseComponent(c.id)} title={c.job}>
            <span>{c.name}{c.draft && <i className="design-dot" aria-label="Unpublished draft" />}
              <small>{c.used_by.length} {c.used_by.length === 1 ? "screen" : "screens"}</small></span><em>v{c.version}</em></button>)}
        </div>
        <p className="design-nav-foot">Renderer v{renderer.version} · {renderer.change_note}</p>
      </nav>

      <section className="design-centre" aria-label={screen.name}>
        <header className="design-head">
          <div><h2>{screen.name}</h2><code>{screen.id} · v{screen.version}</code></div>
          {screen.states.length > 1 && <SegmentedControl size="xs" radius="md"
            value={state || screen.states[0]} onChange={setState} data={screen.states.map(s => ({ value: s, label: s.replace(/-/g, " ") }))} />}
        </header>
        <RendererFrame className="design-screen" url={renderer.url} title={screen.name + " screen"} mode="screen"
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
          {cards.map(c => <ComponentCard key={c.id} project={project} component={c} rendererUrl={renderer.url} values={values}
            open={open === c.id} toggle={() => setOpen(open === c.id ? null : c.id)}
            onHover={setHover} others={c.used_by.filter(id => id !== screen.id).map(screenName)} onSaved={setDesign} />)}
          {!cards.length && <p className="design-none">No component matches “{sideQuery}”.</p>}
        </div>
      </aside>
    </div>
  </>;
}

function ComponentCard({ project, component: c, rendererUrl, values, open, toggle, onHover, others, onSaved }: {
  project: string; component: DesignComponent; rendererUrl: string; values: Record<string, Record<string, FieldValue>>;
  open: boolean; toggle: () => void; onHover: (id: string | null) => void; others: string[]; onSaved: (d: Design) => void;
}) {
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const shown = c.draft || c.values;
  const changes = draftChanges(c);
  const shared = c.used_by.length > 1;

  async function run(action: () => Promise<Design>) {
    setBusy(true);
    setProblem("");
    try { onSaved(await action()); return true; } catch (e) { setProblem(errorText(e)); return false; } finally { setBusy(false); }
  }
  const set = (field: string, value: FieldValue) => run(() => changeDraft(project, c, { [field]: value }));
  async function publish() {
    if (!note.trim()) { setProblem("Add a one-line reason first."); return; }
    if (await run(() => publishComponent(project, c, note.trim()))) setNote("");
  }

  return <article id={"card-" + c.id} className={"design-card" + (open ? " open" : "")}
    onMouseEnter={() => onHover(c.id)} onMouseLeave={() => onHover(null)}>
    <button className="design-card-head" onClick={toggle} aria-expanded={open}>
      <span className="design-card-name"><b>{c.name}</b>{c.draft && <i className="design-dot" aria-label="Unpublished draft" />}<small>v{c.version}</small></span>
      <span className={"design-share " + (shared ? "shared" : "only")}>{shared ? `Shared · ${c.used_by.length}` : "Only here"}</span>
    </button>
    {open && <RendererFrame className="design-preview" url={rendererUrl} title={c.name + " preview"} mode="preview" component={c.id} values={values} />}
    {open && <div className="design-card-body">
      <p className="design-job">{c.job}</p>
      {Object.entries(c.fields).map(([name, spec]) =>
        <FieldControl key={name} name={name} spec={spec} value={shown[name]} changed={c.draft?.[name] !== undefined && c.draft[name] !== c.values[name]}
          disabled={busy} onChange={value => void set(name, value)} />)}
      {changes.length ? <>
        <p className="design-info warn">Draft: {changes.map(d => `${d.label} ${d.from} → ${d.to}`).join(" · ")}.<br />
          Publishing updates this screen{others.length ? " and " + others.join(", ") : ""}.</p>
        <TextInput size="xs" mt={8} placeholder="Why? One line" value={note} maxLength={500}
          onChange={e => { setNote(e.currentTarget.value); setProblem(""); }} aria-label={`Reason for publishing ${c.name}`} />
        <div className="design-actions">
          <Button size="xs" onClick={publish} loading={busy}>Publish v{c.version + 1}</Button>
          <Button size="xs" variant="default" disabled={busy} onClick={() => void run(() => discardDraft(project, c))}>Discard</Button>
        </div>
      </> : <p className="design-info">{others.length ? `Also used on ${others.join(", ")}. A change here changes them too.` : "Used only on this screen."}</p>}
      {problem && <p className="design-error" role="alert">{problem}</p>}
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
  return <RangeControl key={name + String(value)} label={label} spec={spec} value={Number(value)} disabled={disabled} onChange={onChange} min={r.min} max={r.max} step={r.step} />;
}

function RangeControl({ label, spec, value, disabled, onChange, min, max, step }: {
  label: JSX.Element; spec: FieldSpec; value: number; disabled: boolean; onChange: (v: number) => void; min: number; max: number; step: number;
}) {
  const [local, setLocal] = useState(value);
  return <div className="design-field">{label}
    <Slider size="sm" min={min} max={max} step={step} value={local} disabled={disabled} label={v => labelOf(spec, v)}
      onChange={setLocal} onChangeEnd={v => { if (v !== value) onChange(Number(v.toFixed(6))); }}
      aria-label={spec.label} />
  </div>;
}

