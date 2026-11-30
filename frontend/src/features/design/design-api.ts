import { request } from "../../model";

export type ComponentVersion = { version: number; change_note: string; publisher: string; published_at: string };
export type DesignComponent = {
  id: string; name: string; job: string; version: number; category: string;
  changed: boolean;
  used_by: string[];
  history: ComponentVersion[];
};
export type ScreenVersion = {
  version: number; renderer_version: number; components: Record<string, number>;
  change_note: string; publisher: string; published_at: string;
};
export type ScreenKind = "Layout" | "Form" | "Drawer" | "Modal" | "Overlay";
export type DesignScreen = {
  id: string; name: string; version: number; stories: string[]; states: string[]; uses: string[];
  kind: ScreenKind; width: number; height: number;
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
export const saveVersion = (project: string, name: string, note: string) =>
  request<Design>(`${base(project)}/draft/save`, "POST", { name, note });
export const discardDraft = (project: string) => request<Design>(`${base(project)}/draft/discard`, "POST");
export const startDraft = (project: string, start: { from_version: number } | { fresh: true }) =>
  request<Design>(`${base(project)}/draft/start`, "POST", start);

