import { t } from "../../i18n";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { copyText } from "../../copy-text";
import { stamp } from "../../model";
import { type Design, type DesignComponent, type DesignScreen } from "./design-api";
import { RendererFrame } from "./RendererFrame";

import { LayerEditor, PreviewBar } from "./LayerEditor";
import type { Edits, Layer } from "./layer-edits";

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
  const [edits, update] = useState<Edits>({});
  const [original, setOriginal] = useState(false);
  const [layers, setLayers] = useState<Record<string, Layer[]>>({});
  const [instance, setInstance] = useState<string>();
  const preview = original ? undefined : edits;
  const setEdits: typeof update = action => { setOriginal(false); update(action); };
  function recordLayers(id: string, list: Layer[]) {
    setLayers(old => ({ ...old, [id]: list }));
  }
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
    const z = Math.max(0.08, Math.min(1, (box.width - 120) / plan.width, (box.height - 200) / plan.height));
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
    const narrow = box.width <= 900;
    const z = Math.max(0.08, Math.min(1, (box.width - (narrow ? 48 : 440)) / board.screen.width,
      ((narrow ? box.height * 0.45 : box.height) - 196) / board.screen.height));
    setView({ x: (box.width - (narrow ? 0 : 360)) / 2 - (board.x + board.screen.width / 2) * z, y: 120 - board.y * z, z });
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

  function selectScreen(id: string, component: string | null = null, layer?: string) { setInstance(layer); setSel({ type: "screen", id }); setPart(component); }
  function openComponent(id: string) { setTab("components"); setSel({ type: "component", id }); setPart(null); }
  function showOnScreen(screen: string, component: string) { setTab("screens"); selectScreen(screen, component); window.setTimeout(() => focus(screen), 30); }

  const categories = ["All", ...Array.from(new Set(design.components.map(c => c.category)))];
  const tiles = design.components.filter(c => (category === "All" || c.category === category)
    && (!query.trim() || (c.name + " " + c.id + " " + c.job).toLowerCase().includes(query.trim().toLowerCase())));
  const selectedScreen = sel?.type === "screen" ? design.screens.find(s => s.id === sel.id) : undefined;
  const selectedComponent = sel?.type === "component" ? design.components.find(c => c.id === sel.id) : undefined;

  const currentLayers = selectedScreen ? layers[JSON.stringify([selectedScreen.id, states[selectedScreen.id] || selectedScreen.states[0]])] : undefined;
  const active = currentLayers?.find(l => instance ? l.key === instance : l.component === part);
  const main = selectedComponent && layers[selectedComponent.id]?.find(l => l.component === selectedComponent.id);
  return <div className="cb" role="region" aria-label={t("Canvas")}>
    <div className={"cb-area" + (tab === "screens" ? " is-screens" : "")} ref={area}
      onMouseDown={e => {
        if (tab !== "screens" || (e.target as HTMLElement).closest(".cb-board")) return;
        drag.current = { x: e.clientX - view.x, y: e.clientY - view.y };
        area.current?.classList.add("is-dragging");
      }}
      onClick={e => { if (tab === "screens" && !(e.target as HTMLElement).closest(".cb-board")) { setSel(null); setPart(null); } }}>
      {tab === "screens" ? <div className="cb-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
        {plan.sections.map(s => <div key={s.title} hidden={!!selectedScreen} className="cb-section" style={{ top: s.y }}>{t(s.title)}<small>{t(s.sub)}</small></div>)}
        {plan.boards.map(({ screen: s, x, y }) => {
          const chosen = selectedScreen?.id === s.id;
          const state = states[s.id] || s.states[0];
          return <div key={s.id} className={"cb-board" + (chosen ? " is-selected" : "")} style={{ left: x, top: y, width: s.width }}>
            <div className="cb-label">
              <b>{s.name}</b><span className="cb-kind">{t(s.kind)}</span>
              <span>{s.version ? `v${s.version}` : t("new")}{s.changed ? t(" · changed in Draft") : ""}</span>
              {s.states.length > 1 && <span className="cb-states">{s.states.map(st =>
                <button key={st} className={st === state ? "on" : ""} onClick={e => { e.stopPropagation(); setStates(m => ({ ...m, [s.id]: st })); }}>
                  {st.replace(/-/g, " ")}</button>)}</span>}
            </div>
            <div className="cb-frame" style={{ width: s.width, height: s.height }}>
              <RendererFrame url={renderer.url} title={t("{name} screen", { name: s.name })} mode="screen" screen={s.id} state={state}
                edits={preview} onLayers={list => recordLayers(JSON.stringify([s.id, state]), list)}
                activeLayer={chosen && !hover ? active?.key : undefined} highlight={chosen ? hover || part : null} style={{ width: s.width, height: s.height }}
                onSelect={(id, key) => { if (s.uses.includes(id)) selectScreen(s.id, id, key); }} />
              {!chosen && <button className="cb-cover" aria-label={t("Inspect {name}", { name: s.name })} onClick={e => { e.stopPropagation(); selectScreen(s.id); focus(s.id); }} />}
            </div>
          </div>;
        })}
      </div> : <div className="cb-gallery">
        <div className="cb-gtools">
          <input className="cb-search" placeholder={t("Search components…")} value={query} onChange={e => setQuery(e.currentTarget.value)} aria-label={t("Search components")} />
          {categories.map(c => <button key={c} className={"cb-chip" + (c === category ? " on" : "")} onClick={() => setCategory(c)}>{c === "All" ? t("All") : c}</button>)}
        </div>
        <div className="cb-masonry">
          {tiles.map(c => <article key={c.id} className={"cb-tile" + (selectedComponent?.id === c.id ? " is-selected" : "")}
            role="button" tabIndex={0}
            onKeyDown={event => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                setSel({ type: "component", id: c.id });
              }
            }}
            onClick={() => setSel({ type: "component", id: c.id })}>
            <div className="cb-tile-stage">
              <RendererFrame url={renderer.url} title={t("{name} preview", { name: c.name })} mode="preview" component={c.id} eager edits={preview} onLayers={list => recordLayers(c.id, list)} style={{ height: 170 }} />
              <span className="cb-tile-cover" />
            </div>
            <div className="cb-tile-meta"><b>{c.name}{c.changed && <i className="design-dot" aria-label={t("Changed in the Draft")} />}</b>
              <span>{c.category} · v{c.version || t("new")} · {t(c.used_by.length === 1 ? "{count} screen" : "{count} screens", { count: c.used_by.length })}</span></div>
          </article>)}
          {!tiles.length && <p className="cb-none">{t("No component matches.")}</p>}
        </div>
      </div>}
    </div>

    <div className="cb-toolbar">
      {toolbar}
      <span className="cb-sep" />
      <div className="cb-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "screens"} className={tab === "screens" ? "on" : ""} onClick={() => { setTab("screens"); setSel(null); }}>
          {t("Screens")} {design.screens.length}</button>
        <button role="tab" aria-selected={tab === "components"} className={tab === "components" ? "on" : ""} onClick={() => { setTab("components"); setSel(null); }}>
          {t("Components")} {design.components.length}</button>
      </div>
      {tab === "screens" && <>
        <span className="cb-sep" />
        <button className="cb-tb" aria-label={t("Zoom out")} onClick={() => zoomAt(1 / 1.2, (area.current?.clientWidth || 0) / 2, (area.current?.clientHeight || 0) / 2)}>−</button>
        <span className="cb-zoom">{Math.round(view.z * 100)}%</span>
        <button className="cb-tb" aria-label={t("Zoom in")} onClick={() => zoomAt(1.2, (area.current?.clientWidth || 0) / 2, (area.current?.clientHeight || 0) / 2)}>+</button>
        <button className="cb-tb" onClick={fit}>{t("Fit")}</button>
      </>}
    </div>

    {Object.keys(edits).length ? <PreviewBar design={design} edits={edits} original={original}
      toggle={() => setOriginal(!original)} reset={() => setEdits({})} /> : status && <div className="cb-status">{status}</div>}

    {selectedScreen && <aside className="cb-inspector" aria-label={t("{name} details", { name: selectedScreen.name })}>
      <ScreenPanel screen={selectedScreen} design={design} part={part} onHover={setHover} onOpen={openComponent} onClose={() => setSel(null)}>
        {currentLayers && currentLayers.length > 0 ? <>
          <section><h4>{t("Layers")}</h4>
            <div className="ce-tree">{currentLayers.map(layer => {
              const item = design.components.find(c => c.id === layer.component);
              return item && <button key={layer.key} aria-pressed={active?.key === layer.key}
                style={{ paddingLeft: 10 + Math.min(8, layer.depth) * 14 }}
                onClick={() => selectScreen(selectedScreen.id, item.id, layer.key)}>
                  <span>◇ {item.name} · {layer.occurrence}</span>{edits[layer.key] && <small>{t("Override")}</small>}
                </button>;
            })}</div>
          </section>
          {active && <LayerEditor key={active.key} design={design} layer={active} edits={edits} setEdits={setEdits} />}
        </> : <p className="cb-note">{t("Layer editing requires tagged elements in a V2 renderer.")}</p>}
      </ScreenPanel>
    </aside>}
    {selectedComponent && <aside className="cb-inspector" aria-label={t("{name} details", { name: selectedComponent.name })}>
      <ComponentPanel component={selectedComponent} design={design} onClose={() => setSel(null)} screenName={screenName}
        onShow={screen => showOnScreen(screen, selectedComponent.id)} preview={preview}>
        {main ? <LayerEditor key={main.key} shared design={design} layer={main} edits={edits} setEdits={setEdits} />
          : <p className="cb-note">{t("Direct editing requires a tagged V2 component preview.")}</p>}
      </ComponentPanel>
    </aside>}
  </div>;
}

function ScreenPanel({ screen: s, design, part, onHover, onOpen, onClose, children }: {
  children: React.ReactNode;
  screen: DesignScreen; design: Design; part: string | null; onHover: (id: string | null) => void; onOpen: (id: string) => void; onClose: () => void;
}) {
  const used = design.components.filter(c => s.uses.includes(c.id));
  return <>
    <header className="cb-ihead"><div className="cb-over">{t(s.kind)} · {s.version ? `v${s.version}` : t("new")}<button className="cb-x" aria-label={t("Close")} onClick={onClose}>×</button></div>
      <h3>{s.name}</h3><CopyId id={s.id} text={targetLine(design, "Screen", s.id, s.name)} /></header>
    <div className="cb-ibody">
      {children}
      <dl className="cb-kv">
        <dt>{t("Stories")}</dt><dd>{s.stories.join(", ") || "—"}</dd>
        <dt>{t("Size")}</dt><dd>{s.width} × {s.height}</dd>
        <dt>{t("States")}</dt><dd>{s.states.map(x => x.replace(/-/g, " ")).join(" · ")}</dd>
        <dt>{t("Last change")}</dt><dd>{s.changed ? t("Changed in the Draft") : s.history[0]?.change_note || "—"}</dd>
      </dl>
      <section><h4>{t("Built from {count} components", { count: used.length })}</h4>
        <div className="cb-pills">{used.map(c => <button key={c.id} className={"cb-pill" + (part === c.id ? " on" : "")}
          onMouseEnter={() => onHover(c.id)} onMouseLeave={() => onHover(null)} onClick={() => onOpen(c.id)}>
          {c.name}{c.changed && <i className="design-dot" />}</button>)}</div>
        <p className="cb-note">{t("Hover to outline it on the screen. Click a part on the screen, or a name here, to open it.")}</p></section>
      {s.history.length > 0 && <section><h4>{t("History")}</h4>{s.history.slice(0, 6).map(h =>
        <p key={h.version} className="cb-hist"><b>v{h.version}</b> · {h.change_note} <small>· {stamp(h.published_at)}</small></p>)}</section>}
    </div>
  </>;
}

/** Copy an ID to paste into Claude or Codex: "CMP-wraith: make the eyes red." */
/** The line people paste into Claude or Codex: which project and board, and which part, by ID and name. */
function targetLine(design: Design, kind: "Component" | "Screen", id: string, name: string) {
  const board = design.viewing === "draft" ? "Draft" : `v${design.viewing}`;
  return `Targeting Canvas ${design.project_name} (${design.project} · ${board}), ${kind} ${id} / ${name}: `;
}

function CopyId({ id, text }: { id: string; text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    if (await copyText(text)) { setCopied(true); window.setTimeout(() => setCopied(false), 1500); }
  }
  return <button className="cb-copyid" onClick={() => void copy()} title={t("Copies: {text}", { text: text.trim() })}>
    <code>{id}</code><span>{copied ? t("Copied") : t("Copy ID")}</span></button>;
}

function ComponentPanel({ component: c, design, onClose, onShow, screenName, preview, children }: {
  preview?: Edits; children: React.ReactNode;
  component: DesignComponent; design: Design; onClose: () => void;
  onShow: (screen: string) => void; screenName: (id: string) => string;
}) {
  return <>
    <header className="cb-ihead"><div className="cb-over">{c.category} · {c.version ? `v${c.version}` : t("new")}<button className="cb-x" aria-label={t("Close")} onClick={onClose}>×</button></div>
      <h3>{c.name}</h3><CopyId id={c.id} text={targetLine(design, "Component", c.id, c.name)} /></header>
    <div className="cb-ibody">
      <RendererFrame url={design.renderer!.url} title={t("{name} states", { name: c.name })} mode="preview" component={c.id} eager edits={preview} className="cb-ipreview" />
      {children}
      <p className="cb-note">{c.job}</p>
      {c.changed && <p className="design-info warn">{t("Changed in the Draft.")}</p>}
      <p className="cb-note">{t("To change it, click Copy ID, paste into Claude or Codex and add what you want, e.g. “…{id} / {name}: make it taller.” Every screen that uses it updates.", { id: c.id, name: c.name })}</p>
      <section><h4>{t(c.used_by.length === 1 ? "Used on {count} screen" : "Used on {count} screens", { count: c.used_by.length })}</h4>
        <div className="cb-pills">{c.used_by.map(id => <button key={id} className="cb-pill" onClick={() => onShow(id)}>{screenName(id)} →</button>)}</div></section>
      {c.history.length > 0 && <section><h4>{t("History")}</h4>{c.history.slice(0, 6).map(h =>
        <p key={h.version} className="cb-hist"><b>v{h.version}</b> · {h.change_note}</p>)}</section>}
    </div>
  </>;
}
