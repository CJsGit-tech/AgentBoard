export type Layer = { palette?: { color?: string; backgroundColor?: string }; component: string; key: string; occurrence: number; depth: number; text: boolean };
export type Attribute = "text" | "color" | "backgroundColor" | "width" | "height" | "borderRadius" | "padding" | "fontSize" | "translate";
export type Appearance = Partial<Record<Attribute, string>>;
export type Edits = Record<string, Appearance>;

export function updateEdit(edits: Edits, key: string, property?: Attribute, value?: string): Edits {
  const next = { ...edits };
  const props: Appearance = { ...edits[key] };
  if (property && value !== undefined) props[property] = value;
  else if (property) delete props[property];
  if (property && Object.keys(props).length) next[key] = props;
  else delete next[key];
  return next;
}

export function readLayers(raw: unknown): Layer[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(x => x && typeof x.component === "string" && typeof x.key === "string"
    && Number.isInteger(x.depth) && x.depth >= 0 && Number.isInteger(x.occurrence) && x.occurrence > 0
    && typeof x.text === "boolean").map(({ component, key, depth, occurrence, text, palette }) => {
      const layer: Layer = { component, key, depth, occurrence, text };
      if (palette) {
        layer.palette = {};
        for (const name of ["color", "backgroundColor"] as const) {
          if (typeof palette[name] === "string" && /^#[a-f0-9]{6}$/i.test(palette[name])) layer.palette[name] = palette[name];
        }
      }
      return layer;
    });
}
