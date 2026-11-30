-- Components no longer have switches. A component's look lives in the renderer code; people change it by giving its ID
-- to Claude or Codex. Saved board snapshots keep their old "fields" and "values" keys, which are ignored.
ALTER TABLE design_components DROP COLUMN IF EXISTS fields;
ALTER TABLE design_components DROP COLUMN IF EXISTS "values";
ALTER TABLE design_component_versions DROP COLUMN IF EXISTS "values";
ALTER TABLE design_component_versions DROP COLUMN IF EXISTS diff;
