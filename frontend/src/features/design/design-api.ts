import { request } from "../../model";

export type FieldValue = string | number;
export type FieldSpec = {
  label: string;
  options?: [string, string][];
  range?: { min: number; max: number; step: number };
  default: FieldValue;
};
export type Change = { field: string; label: string; from: string | null; to: string };
export type ComponentVersion = {
  version: number; values: Record<string, FieldValue>; diff: Change[];
  change_note: string; publisher: string; published_at: string;
};
export type DesignComponent = {
  id: string; name: string; job: string; version: number;
  fields: Record<string, FieldSpec>;
  values: Record<string, FieldValue>;
  live_values: Record<string, FieldValue> | null;
  changed: boolean;
  used_by: string[];
  history: ComponentVersion[];
};
export type ScreenVersion = {
  version: number; renderer_version: number; components: Record<string, number>;
  change_note: string; publisher: string; published_at: string;
};
export type DesignScreen = {
  id: string; name: string; version: number; stories: string[]; states: string[]; uses: string[];
  changed: boolean; history: ScreenVersion[];
};
export type SavedVersion = {
  version: number; name: string; note: string; kind: "minor" | "rebuild";
  renderer_version: number; publisher: string; saved_at: string; screen_count: number; component_count: number;
  changed_components: number; changed_screens: number;
};
export type LegacyCanvas = {
  document_id: string; document_name: string; version: number; change_note: string | null; published_at: string;
  screen_count: number | null;
};
export type Design = {
  protocol: number;
  project: string;
  project_name: string;
  viewing: "draft" | number;
  editable: boolean;
  live_version: number | null;
  version: SavedVersion | null;
  versions: SavedVersion[];
  legacy: LegacyCanvas[];
  draft: null | {
    base_version: number | null; kind: "minor" | "rebuild"; renderer_version: number | null;
    changes: string[]; dirty: boolean; updated_by: string | null; updated_at: string;
    component_count: number; changed_components: number;
  };
  renderer: null | { version: number; entry: string; url: string; digest: string; change_note: string; publisher: string; published_at: string };
  components: DesignComponent[];
  screens: DesignScreen[];
};
export type Viewing = "live" | "draft" | number;

const base = (project: string) => `projects/${encodeURIComponent(project)}/design`;

export const readDesign = (project: string, version: Viewing) => request<Design>(`${base(project)}?version=${version}`);
export const setValues = (project: string, component: string, values: Record<string, FieldValue>) =>
  request<Design>(`${base(project)}/draft/components/${encodeURIComponent(component)}`, "PUT", { values });
export const saveVersion = (project: string, name: string, note: string) =>
  request<Design>(`${base(project)}/draft/save`, "POST", { name, note });
export const discardDraft = (project: string) => request<Design>(`${base(project)}/draft/discard`, "POST");
export const startDraft = (project: string, start: { from_version: number } | { fresh: true }) =>
  request<Design>(`${base(project)}/draft/start`, "POST", start);

export function valuesOf(design: Design): Record<string, Record<string, FieldValue>> {
  return Object.fromEntries(design.components.map(c => [c.id, c.values]));
}

export function labelOf(spec: FieldSpec, value: FieldValue | undefined): string {
  if (value === undefined) return "—";
  if (spec.options) return spec.options.find(([v]) => v === value)?.[1] ?? String(value);
  return String(Math.round(Number(value) * 1000) / 1000);
}

export function changesOf(c: DesignComponent): Change[] {
  if (!c.live_values) return [];
  return Object.entries(c.fields).flatMap(([name, spec]) => c.values[name] !== c.live_values![name]
    ? [{ field: name, label: spec.label, from: labelOf(spec, c.live_values![name]), to: labelOf(spec, c.values[name]) }] : []);
}
