-- Screens built from shared, versioned components. AgentBoard holds the component values.
CREATE TABLE design_renderers (
    project text NOT NULL REFERENCES records(id) ON DELETE CASCADE,
    version integer NOT NULL CHECK (version > 0),
    asset_key uuid NOT NULL UNIQUE,
    digest text NOT NULL,
    entry text NOT NULL,
    manifest jsonb NOT NULL,
    change_note text NOT NULL,
    publisher text NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project, version)
);
CREATE TABLE design_renderer_files (
    asset_key uuid NOT NULL REFERENCES design_renderers(asset_key) ON DELETE CASCADE,
    path text NOT NULL,
    content bytea NOT NULL,
    PRIMARY KEY (asset_key, path)
);
CREATE TABLE design_components (
    project text NOT NULL REFERENCES records(id) ON DELETE CASCADE,
    id text NOT NULL,
    name text NOT NULL,
    job text NOT NULL,
    fields jsonb NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    "values" jsonb NOT NULL,
    draft jsonb,
    draft_by text,
    draft_at timestamptz,
    position integer NOT NULL DEFAULT 0,
    removed boolean NOT NULL DEFAULT false,
    PRIMARY KEY (project, id)
);
CREATE TABLE design_component_versions (
    project text NOT NULL,
    id text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    "values" jsonb NOT NULL,
    diff jsonb NOT NULL,
    change_note text NOT NULL,
    publisher text NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project, id, version),
    FOREIGN KEY (project, id) REFERENCES design_components(project, id) ON DELETE CASCADE
);
CREATE TABLE design_screens (
    project text NOT NULL REFERENCES records(id) ON DELETE CASCADE,
    id text NOT NULL,
    name text NOT NULL,
    stories jsonb NOT NULL,
    states jsonb NOT NULL,
    uses jsonb NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    position integer NOT NULL DEFAULT 0,
    removed boolean NOT NULL DEFAULT false,
    PRIMARY KEY (project, id)
);
CREATE TABLE design_screen_versions (
    project text NOT NULL,
    id text NOT NULL,
    version integer NOT NULL CHECK (version > 0),
    renderer_version integer NOT NULL,
    components jsonb NOT NULL,
    change_note text NOT NULL,
    publisher text NOT NULL,
    published_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (project, id, version),
    FOREIGN KEY (project, id) REFERENCES design_screens(project, id) ON DELETE CASCADE
);
