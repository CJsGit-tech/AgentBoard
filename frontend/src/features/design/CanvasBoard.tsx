import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { stamp } from "../../model";
import { type Design, type DesignComponent, type DesignScreen } from "./design-api";
import { RendererFrame } from "./RendererFrame";

type Selection = { type: "screen"; id: string } | { type: "component"; id: string } | null;
const GROUPS: [string, string, DesignScreen["kind"][]][] = [
  ["Layouts", "Pages and page sections", ["Layout"]],
  ["Forms", "Data entry and validation", ["Form"]],
  ["Drawers & modals", "Overlays on top of a page", ["Drawer", "Modal", "Overlay"]],
];
const GAP = 110, SECTION = 120, ROW_GAP = 190;

/** Where each screen sits on the canvas: one row per group, in manifest order. */
function layout(screens: DesignScreen[]) {
  const boards: { screen: DesignScreen; x: number; y: number }[] = [];
  const sections: { title: string; sub: string; y: number }[] = [];
  let y = 0, width = 0;
  for (const [title, sub, kinds] of GROUPS) {
    const row = screens.filter(s => kinds.includes(s.kind));
    if (!row.length) continue;
    sections.push({ title, sub, y });
    let x = 0, tallest = 0;
    for (const screen of row) {
      boards.push({ screen, x, y: y + SECTION });
      x += screen.width + GAP;
      tallest = Math.max(tallest, screen.height);
    }
    width = Math.max(width, x - GAP);
    y += SECTION + tallest + ROW_GAP;
  }
  return { boards, sections, width, height: Math.max(0, y - ROW_GAP) };
}

/**
 * One version, full window: Screens are artboards on a pannable canvas; Components are a gallery.
 * Every artboard and tile is drawn live by the project's renderer.
 */
export function CanvasBoard({ design, toolbar, status, initialScreen }: {
  design: Design; toolbar: React.ReactNode; status: React.ReactNode; initialScreen?: string;
}) {
  const renderer = design.renderer!;
  const [tab, setTab] = useState<"screens" | "components">("screens");
  const [view, setView] = useState({ x: 60, y: 110, z: 0.4 });
  const [sel, setSel] = useState<Selection>(initialScreen ? { type: "screen", id: initialScreen } : null);
  const [part, setPart] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [states, setStates] = useState<Record<string, string>>({});
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const plan = useMemo(() => layout(design.screens), [design.screens]);
  const screenName = (id: string) => design.screens.find(s => s.id === id)?.name || id;

  function fit() {
    const box = area.current?.getBoundingClientRect();
    if (!box || !plan.width) return;
    const z = Math.min(1, (box.width - 120) / plan.width, (box.height - 200) / plan.height);
    setView({ x: Math.max(40, (box.width - plan.width * z) / 2), y: 110, z });
  }
  useLayoutEffect(() => { fit(); }, [plan.width, plan.height]);
  function zoomAt(f: number, cx: number, cy: number) {
    setView(v => {
      const z = Math.min(2, Math.max(0.08, v.z * f));
      return { x: cx - (cx - v.x) * (z / v.z), y: cy - (cy - v.y) * (z / v.z), z };
    });
  }
  function focus(id: string) {
    const board = plan.boards.find(b => b.screen.id === id);
    const box = area.current?.getBoundingClientRect();
    if (!board || !box) return;
    const z = Math.min(0.8, (box.width - 520) / board.screen.width, (box.height - 220) / board.screen.height);
    setView({ x: (box.width - 360) / 2 - (board.x + board.screen.width / 2) * z, y: 120 - board.y * z, z });
  }
  useEffect(() => { if (initialScreen) window.setTimeout(() => focus(initialScreen), 50); }, []);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    function wheel(e: WheelEvent) {
      if (tab !== "screens") return;
      e.preventDefault();
      const r = el!.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(e.deltaY < 0 ? 1.1 : 1 / 1.1, e.clientX - r.left, e.clientY - r.top);
      else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    }
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [tab]);
  useEffect(() => {
    // Read the drag start now: the state update runs later, after mouseup may have cleared it.
    const move = (e: MouseEvent) => {
      const start = drag.current;
      if (!start) return;
      const x = e.clientX - start.x, y = e.clientY - start.y;
      setView(v => ({ ...v, x, y }));
    };
    const up = () => { drag.current = null; area.current?.classList.remove("is-dragging"); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setSel(null); setPart(null); } };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  function selectScreen(id: string, component: string | null = null) { setSel({ type: "screen", id }); setPart(component); }
  function openComponent(id: string) { setTab("components"); setSel({ type: "component", id }); setPart(null); }
  function showOnScreen(screen: string, component: string) { setTab("screens"); selectScreen(screen, component); window.setTimeout(() => focus(screen), 30); }

  const categories = ["All", ...Array.from(new Set(design.components.map(c => c.category)))];
  const tiles = design.components.filter(c => (category === "All" || c.category === category)
    && (!query.trim() || (c.name + " " + c.id + " " + c.job).toLowerCase().includes(query.trim().toLowerCase())));
  const selectedScreen = sel?.type === "screen" ? design.screens.find(s => s.id === sel.id) : undefined;
  const selectedComponent = sel?.type === "component" ? design.components.find(c => c.id === sel.id) : undefined;

  return <div className="cb" role="region" aria-label="Canvas">
    <div className={"cb-area" + (tab === "screens" ? " is-screens" : "")} ref={area}
      onMouseDown={e => {
        if (tab !== "screens" || (e.target as HTMLElement).closest(".cb-board")) return;
        drag.current = { x: e.clientX - view.x, y: e.clientY - view.y };
        area.current?.classList.add("is-dragging");
      }}
      onClick={e => { if (tab === "screens" && !(e.target as HTMLElement).closest(".cb-board")) { setSel(null); setPart(null); } }}>
      {tab === "screens" ? <div className="cb-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
        {plan.sections.map(s => <div key={s.title} className="cb-section" style={{ top: s.y }}>{s.title}<small>{s.sub}</small></div>)}
        {plan.boards.map(({ screen: s, x, y }) => {
          const chosen = selectedScreen?.id === s.id;
          const state = states[s.id] || s.states[0];
          return <div key={s.id} className={"cb-board" + (chosen ? " is-selected" : "")} style={{ left: x, top: y, width: s.width }}>
            <div className="cb-label">
              <b>{s.name}</b><span className="cb-kind">{s.kind}</span>
              <span>{s.version ? `v${s.version}` : "new"}{s.changed ? " · changed in Draft" : ""}</span>
              {s.states.length > 1 && <span className="cb-states">{s.states.map(st =>
                <button key={st} className={st === state ? "on" : ""} onClick={e => { e.stopPropagation(); setStates(m => ({ ...m, [s.id]: st })); }}>
                  {st.replace(/-/g, " ")}</button>)}</span>}
            </div>
            <div className="cb-frame" style={{ width: s.width, height: s.height }}>
              <RendererFrame url={renderer.url} title={`${s.name} screen`} mode="screen" screen={s.id} state={state}
                highlight={chosen ? hover || part : null} style={{ width: s.width, height: s.height }}
                onSelect={id => { if (s.uses.includes(id)) selectScreen(s.id, id); }} />
              {!chosen && <button className="cb-cover" aria-label={`Inspect ${s.name}`} onClick={e => { e.stopPropagation(); selectScreen(s.id); }} />}
            </div>
          </div>;
        })}
      </div> : <div className="cb-gallery">
        <div className="cb-gtools">
          <input className="cb-search" placeholder="Search components…" value={query} onChange={e => setQuery(e.currentTarget.value)} aria-label="Search components" />
          {categories.map(c => <button key={c} className={"cb-chip" + (c === category ? " on" : "")} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
        <div className="cb-masonry">
          {tiles.map(c => <article key={c.id} className={"cb-tile" + (selectedComponent?.id === c.id ? " is-selected" : "")}
            onClick={() => setSel({ type: "component", id: c.id })}>
            <div className="cb-tile-stage">
              <RendererFrame url={renderer.url} title={`${c.name} preview`} mode="preview" component={c.id} eager style={{ height: 170 }} />
              <span className="cb-tile-cover" />
            </div>
            <div className="cb-tile-meta"><b>{c.name}{c.changed && <i className="design-dot" aria-label="Changed in the Draft" />}</b>
              <span>{c.category} · v{c.version || "new"} · {c.used_by.length} {c.used_by.length === 1 ? "screen" : "screens"}</span></div>
          </article>)}
          {!tiles.length && <p className="cb-none">No component matches.</p>}
        </div>
      </div>}
    </div>

    <div className="cb-toolbar">
      {toolbar}
      <span className="cb-sep" />
      <div className="cb-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "screens"} className={tab === "screens" ? "on" : ""} onClick={() => { setTab("screens"); setSel(null); }}>
          Screens {design.screens.length}</button>
        <button role="tab" aria-selected={tab === "components"} className={tab === "components" ? "on" : ""} onClick={() => { setTab("components"); setSel(null); }}>
          Components {design.components.length}</button>
      </div>
      {tab === "screens" && <>
        <span className="cb-sep" />
        <button className="cb-tb" aria-label="Zoom out" onClick={() => zoomAt(1 / 1.2, (area.current?.clientWidth || 0) / 2, (area.current?.clientHeight || 0) / 2)}>−</button>
        <span className="cb-zoom">{Math.round(view.z * 100)}%</span>
        <button className="cb-tb" aria-label="Zoom in" onClick={() => zoomAt(1.2, (area.current?.clientWidth || 0) / 2, (area.current?.clientHeight || 0) / 2)}>+</button>
        <button className="cb-tb" onClick={fit}>Fit</button>
      </>}
    </div>

    {status && <div className="cb-status">{status}</div>}

    {selectedScreen && <aside className="cb-inspector" aria-label={`${selectedScreen.name} details`}>
      <ScreenPanel screen={selectedScreen} design={design} part={part} onHover={setHover} onOpen={openComponent} onClose={() => setSel(null)} />
    </aside>}
    {selectedComponent && <aside className="cb-inspector" aria-label={`${selectedComponent.name} details`}>
      <ComponentPanel component={selectedComponent} design={design} onClose={() => setSel(null)} screenName={screenName}
        onShow={screen => showOnScreen(screen, selectedComponent.id)} />
    </aside>}
  </div>;
}

function ScreenPanel({ screen: s, design, part, onHover, onOpen, onClose }: {
  screen: DesignScreen; design: Design; part: string | null; onHover: (id: string | null) => void; onOpen: (id: string) => void; onClose: () => void;
}) {
  const used = design.components.filter(c => s.uses.includes(c.id));
  return <>
    <header className="cb-ihead"><div className="cb-over">{s.kind} · {s.version ? `v${s.version}` : "new"}<button className="cb-x" aria-label="Close" onClick={onClose}>×</button></div>
      <h3>{s.name}</h3><CopyId id={s.id} text={targetLine(design, "Screen", s.id, s.name)} /></header>
    <div className="cb-ibody">
      <dl className="cb-kv">
        <dt>Stories</dt><dd>{s.stories.join(", ") || "—"}</dd>
        <dt>Size</dt><dd>{s.width} × {s.height}</dd>
        <dt>States</dt><dd>{s.states.map(x => x.replace(/-/g, " ")).join(" · ")}</dd>
        <dt>Last change</dt><dd>{s.changed ? "Changed in the Draft" : s.history[0]?.change_note || "—"}</dd>
      </dl>
      <section><h4>Built from {used.length} components</h4>
        <div className="cb-pills">{used.map(c => <button key={c.id} className={"cb-pill" + (part === c.id ? " on" : "")}
          onMouseEnter={() => onHover(c.id)} onMouseLeave={() => onHover(null)} onClick={() => onOpen(c.id)}>
          {c.name}{c.changed && <i className="design-dot" />}</button>)}</div>
        <p className="cb-note">Hover to outline it on the screen. Click a part on the screen, or a name here, to open it.</p></section>
      {s.history.length > 0 && <section><h4>History</h4>{s.history.slice(0, 6).map(h =>
        <p key={h.version} className="cb-hist"><b>v{h.version}</b> · {h.change_note} <small>· {stamp(h.published_at)}</small></p>)}</section>}
    </div>
  </>;
}

/** Fallback for browsers that refuse the Clipboard API. */
function copyBySelection(text: string) {
  const box = document.createElement("textarea");
  box.value = text; box.setAttribute("readonly", ""); box.style.position = "fixed"; box.style.opacity = "0";
  document.body.appendChild(box); box.select();
  try { return document.execCommand("copy"); } catch { return false; } finally { box.remove(); }
}

/** Copy an ID to paste into Claude or Codex: "CMP-wraith: make the eyes red." */
/** The line people paste into Claude or Codex: which project and board, and which part, by ID and name. */
export function targetLine(design: Design, kind: "Component" | "Screen", id: string, name: string) {
  const board = design.viewing === "draft" ? "Draft" : `v${design.viewing}`;
  return `Targeting Canvas ${design.project_name} (${design.project} · ${board}), ${kind} ${id} / ${name}: `;
}

function CopyId({ id, text }: { id: string; text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = copyBySelection(text); }
    if (ok) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
  }
  return <button className="cb-copyid" onClick={() => void copy()} title={`Copies: ${text.trim()}`}>
    <code>{id}</code><span>{copied ? "Copied" : "Copy ID"}</span></button>;
}

function ComponentPanel({ component: c, design, onClose, onShow, screenName }: {
  component: DesignComponent; design: Design; onClose: () => void;
  onShow: (screen: string) => void; screenName: (id: string) => string;
}) {
  return <>
    <header className="cb-ihead"><div className="cb-over">{c.category} · {c.version ? `v${c.version}` : "new"}<button className="cb-x" aria-label="Close" onClick={onClose}>×</button></div>
      <h3>{c.name}</h3><CopyId id={c.id} text={targetLine(design, "Component", c.id, c.name)} /></header>
    <div className="cb-ibody">
      <RendererFrame url={design.renderer!.url} title={`${c.name} states`} mode="preview" component={c.id} eager className="cb-ipreview" />
      <p className="cb-note">{c.job}</p>
      {c.changed && <p className="design-info warn">Changed in the Draft.</p>}
      <p className="cb-note">To change it, click Copy ID, paste into Claude or Codex and add what you want, e.g. “…{c.id} / {c.name}: make it taller.” Every screen that uses it updates.</p>
      <section><h4>Used on {c.used_by.length} {c.used_by.length === 1 ? "screen" : "screens"}</h4>
        <div className="cb-pills">{c.used_by.map(id => <button key={id} className="cb-pill" onClick={() => onShow(id)}>{screenName(id)} →</button>)}</div></section>
      {c.history.length > 0 && <section><h4>History</h4>{c.history.slice(0, 6).map(h =>
        <p key={h.version} className="cb-hist"><b>v{h.version}</b> · {h.change_note}</p>)}</section>}
    </div>
  </>;
}
