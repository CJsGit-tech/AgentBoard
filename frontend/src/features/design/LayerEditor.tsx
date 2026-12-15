import { t } from "../../i18n";
import { useState } from "react";
import type { Design } from "./design-api";
import { copyText } from "../../copy-text";
import { updateEdit, type Attribute, type Edits, type Layer } from "./layer-edits";

type Controls = {
  edits: Edits;
  setEdits: React.Dispatch<React.SetStateAction<Edits>>;
};

export function LayerEditor({ layer, design, shared = false, edits, setEdits }: Controls & {
  layer: Layer; design: Design; shared?: boolean;
}) {
  const component = design.components.find(c => c.id === layer.component);
  const [mode, setMode] = useState(shared ? "main" : "instance");
  if (!component) return null;
  const target = mode === "main" ? component.id : layer.key;
  const current = edits[target] || {};
  const inherited = mode === "main" ? {} : edits[component.id] || {};
  const set = (property?: Attribute, value?: string) => setEdits(old => updateEdit(old, target, property, value));
  const pixels = (name: Attribute, label: string, min = 0) => <label>{label}
    <input type="number" min={min} max={9999} placeholder={inherited[name]?.replace("px", "") || t("Auto")}
      value={current[name]?.replace("px", "") ?? ""}
      onChange={e => {
        const n = e.currentTarget.valueAsNumber;
        if (!e.currentTarget.value) set(name);
        else if (Number.isInteger(n) && n >= min && n <= 9999) set(name, n + "px");
      }} />
  </label>;
  const pos = (current.translate || inherited.translate || "0px 0px").replaceAll("px", "").split(" ");
  const paints = { ...layer.palette, ...inherited, ...current };
  return <section className="ce">
    <h4>{component.name} {t("· Preview")}</h4>
    {!shared && <div className="ce-switch">
      <button aria-pressed={mode === "instance"} onClick={() => setMode("instance")}>{t("This instance")}</button>
      <button aria-pressed={mode === "main"} onClick={() => setMode("main")}>{t("Main component")}</button>
    </div>}
    <p className="cb-note">{mode === "main"
      ? t("Affects {count} screens. Local overrides take priority.", { count: component.used_by.length })
      : t("Only this instance changes. Clear a field to inherit the main value.")}</p>
    <p className="cb-note">{t("Preview only. Copy edits to your agent to apply them to the Draft.")}</p>
    {layer.text && <label>{t("Text")}<input type="text" maxLength={300} placeholder={inherited.text || t("Original text")}
      value={current.text ?? ""} onChange={e => set("text", e.target.value || undefined)}/></label>}
    <div className="ce-fields">
      {(["backgroundColor", "color"] as const).map(name => <div key={name}>
        <label>{name === "color" ? t("Foreground") : t("Background")}
          <input type="color" value={paints[name] || "#808080"}
            className={paints[name] ? "" : "ce-empty"} title={paints[name] || t("No solid fill. Choose a color to override.")}
            onChange={e => set(name, e.target.value)} />
        </label>
        {current[name] && <button onClick={() => set(name)}>{t("Reset")} {name === "color" ? t("foreground") : t("background")}</button>}
      </div>)}
      {pixels("width", t("Width (px)"), 1)}{pixels("height", t("Height (px)"), 1)}
      {pixels("borderRadius", t("Radius (px)"))}{pixels("padding", t("Padding (px)"))}
      {pixels("fontSize", t("Font (px)"), 1)}
      <div><span>{t("Offset X / Y (px)")}</span><div className="ce-fields">
        {pos.map((v, i) => <input key={i} type="number" min="-9999" max="9999" aria-label={i ? t("Y offset") : t("X offset")}
          value={v} onChange={e => {
            if (!e.target.value) return set("translate");
            const n = e.target.valueAsNumber;
            if (Number.isInteger(n) && Math.abs(n) <= 9999)
              set("translate", pos.map((v, j) => (j === i ? n : v) + "px").join(" "));
          }}/>)}
      </div></div>
    </div>
    {Object.keys(current).length > 0 && <button className="cb-pill" onClick={() => set()}>{t("Reset")} {mode === "main" ? t("main edits") : t("overrides")}</button>}

  </section>;
}

export function PreviewBar({ design, edits, original, toggle, reset }: {
  design: Design; edits: Edits; original: boolean; toggle: () => void; reset: () => void;
}) {
  const [message, setMessage] = useState("");
  async function handoff() {
    const text = "Targeting Canvas " + design.project_name + " (" + design.project + " · " + design.viewing
      + "), renderer " + design.renderer?.digest + ". Apply these preview edits in the Draft. Keys are main component IDs or "
      + "[screen, component, instance, state, occurrence]. Preserve other overrides.\n" + JSON.stringify(edits, null, 2);
    setMessage(await copyText(text) ? t("Copied") : t("Copy failed"));
    window.setTimeout(() => setMessage(""), 1600);
  }
  return <div className="ce-bar">
    <strong>{original ? t("Original") : t("Local preview")}</strong>
    <button onClick={toggle}>{original ? t("Show edits") : t("Compare original")}</button>
    <button onClick={handoff}>{message || t("Copy edits")}</button>
    <button onClick={reset}>{t("Clear preview")}</button>
  </div>;
}
