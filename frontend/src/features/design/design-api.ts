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
  draft: Record<string, FieldValue> | null;
  used_by: string[];
  history: ComponentVersion[];
};
export type ScreenVersion = {
  version: number; renderer_version: number; components: Record<string, number>;
  change_note: string; publisher: string; published_at: string;
};
export type DesignScreen = {
  id: string; name: string; version: number; stories: string[]; states: string[]; uses: string[];
  history: ScreenVersion[];
};
export type Design = {
  protocol: number;
  project: string;
  project_name: string;
  renderer: null | { version: number; entry: string; url: string; digest: string; change_note: string; publisher: string; published_at: string };
  components: DesignComponent[];
  screens: DesignScreen[];
};

const base = (project: string) => `projects/${encodeURIComponent(project)}/design`;
const component = (project: string, id: string) => `${base(project)}/components/${encodeURIComponent(id)}`;

export const readDesign = (project: string) => request<Design>(base(project));
export const changeDraft = (project: string, c: DesignComponent, values: Record<string, FieldValue>) =>
  request<Design>(component(project, c.id) + "/draft", "PUT", { version: c.version, values });
export const discardDraft = (project: string, c: DesignComponent) =>
  request<Design>(component(project, c.id) + "/discard", "POST", { version: c.version });
export const publishComponent = (project: string, c: DesignComponent, change_note: string) =>
  request<Design>(component(project, c.id) + "/publish", "POST", { version: c.version, change_note });

/** What every screen shows: the shared draft when there is one, otherwise the published values. */
export function shownValues(design: Design): Record<string, Record<string, FieldValue>> {
  return Object.fromEntries(design.components.map(c => [c.id, c.draft || c.values]));
}

export function draftChanges(c: DesignComponent): Change[] {
  if (!c.draft) return [];
  return Object.entries(c.fields).flatMap(([name, spec]) =>
    c.draft![name] !== c.values[name] ? [{ field: name, label: spec.label, from: labelOf(spec, c.values[name]), to: labelOf(spec, c.draft![name]) }] : []);
}

export function labelOf(spec: FieldSpec, value: FieldValue | undefined): string {
  if (value === undefined) return "—";
  if (spec.options) return spec.options.find(([v]) => v === value)?.[1] ?? String(value);
  return String(Math.round(Number(value) * 1000) / 1000);
}
