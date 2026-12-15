CREATE TABLE qa_workspaces (
  project text PRIMARY KEY REFERENCES records(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  data jsonb NOT NULL
);
