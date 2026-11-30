-- Option A: all changes go to one Draft; builders only use saved board versions.
CREATE TABLE design_versions (
    project text NOT NULL REFERENCES records(id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version > 0),
    name text NOT NULL,
    note text NOT NULL,
    kind text NOT NULL CHECK (kind IN ('minor', 'rebuild')),
    renderer_version integer NOT NULL,
    snapshot jsonb NOT NULL,
    publisher text NOT NULL,
    saved_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project, version)
);
CREATE TABLE design_drafts (
    project text PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,
    renderer_version integer,
    base_version integer,
    kind text NOT NULL DEFAULT 'minor' CHECK (kind IN ('minor', 'rebuild')),
    screen_notes jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_by text,
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- Working components and screens now carry the version they had in the last saved board (0 = never saved).
ALTER TABLE design_components DROP CONSTRAINT design_components_version_check;
ALTER TABLE design_components ADD CONSTRAINT design_components_version_check CHECK (version >= 0);
ALTER TABLE design_screens DROP CONSTRAINT design_screens_version_check;
ALTER TABLE design_screens ADD CONSTRAINT design_screens_version_check CHECK (version >= 0);

-- Keep what is published today as v1 of each project's board.
WITH latest AS (
    SELECT DISTINCT ON (project) project, version FROM design_renderers ORDER BY project, version DESC
)
INSERT INTO design_versions (project, version, name, note, kind, renderer_version, snapshot, publisher)
SELECT l.project, 1, 'Current design', 'Saved when board versions were introduced', 'minor', l.version,
       jsonb_build_object(
           'renderer_version', l.version,
           'components', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'job', c.job,
                                     'version', c.version, 'fields', c.fields, 'values', c."values") ORDER BY c.position)
                                   FROM design_components c WHERE c.project = l.project AND NOT c.removed), '[]'::jsonb),
           'screens', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'stories', s.stories,
                                  'states', s.states, 'uses', s.uses, 'version', s.version) ORDER BY s.position)
                                FROM design_screens s WHERE s.project = l.project AND NOT s.removed), '[]'::jsonb)),
       'AgentBoard'
FROM latest l;

INSERT INTO design_drafts (project, renderer_version, base_version, updated_by)
SELECT project, renderer_version, 1, 'AgentBoard' FROM design_versions;

-- An unpublished switch change becomes a change in the Draft.
UPDATE design_components SET "values" = "values" || draft WHERE draft IS NOT NULL;
ALTER TABLE design_components DROP COLUMN draft, DROP COLUMN draft_by, DROP COLUMN draft_at;
