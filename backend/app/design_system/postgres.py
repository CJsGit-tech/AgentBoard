"""PostgreSQL adapter for the design storage port."""
from __future__ import annotations

from contextlib import contextmanager
from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import connect
from ..store import get_row
from .domain import ComponentBump, ComponentState, FieldSpec, ScreenState


def _fields(raw: list) -> dict[str, FieldSpec]:
    # Stored as an ordered list: JSONB objects do not keep key order, and field order is part of the design.
    return {item["name"]: FieldSpec.model_validate(item["spec"]) for item in raw}


class PostgresUnit:
    def __init__(self, conn, project: str):
        self.conn, self.project = conn, project
        self._name = get_row(conn, "projects", project)["data"]["name"]

    def project_name(self):
        return self._name

    def components(self):
        rows = self.conn.execute("""SELECT * FROM design_components WHERE project=%s
                                    ORDER BY removed, position, id""", (self.project,))
        return {r["id"]: ComponentState(r["id"], r["name"], r["job"], _fields(r["fields"]), r["version"],
                                        r["values"], r["draft"], r["removed"]) for r in rows}

    def screens(self):
        rows = self.conn.execute("""SELECT * FROM design_screens WHERE project=%s
                                    ORDER BY removed, position, id""", (self.project,))
        return {r["id"]: ScreenState(r["id"], r["name"], r["stories"], r["states"], r["uses"], r["version"],
                                     r["removed"]) for r in rows}

    def renderer(self):
        return self.conn.execute("""SELECT version, asset_key, digest, entry, change_note, publisher, published_at
                                    FROM design_renderers WHERE project=%s ORDER BY version DESC LIMIT 1""",
                                 (self.project,)).fetchone()

    def component_history(self, limit):
        out: dict[str, list[dict]] = {}
        for r in self.conn.execute("""SELECT * FROM (SELECT v.*, row_number() OVER (PARTITION BY id ORDER BY version DESC) AS n
                                      FROM design_component_versions v WHERE project=%s) t WHERE n<=%s
                                      ORDER BY id, version DESC""", (self.project, limit)):
            out.setdefault(r["id"], []).append({
                "version": r["version"], "values": r["values"], "diff": r["diff"], "change_note": r["change_note"],
                "publisher": r["publisher"], "published_at": r["published_at"].isoformat()})
        return out

    def screen_history(self, limit):
        out: dict[str, list[dict]] = {}
        for r in self.conn.execute("""SELECT * FROM (SELECT v.*, row_number() OVER (PARTITION BY id ORDER BY version DESC) AS n
                                      FROM design_screen_versions v WHERE project=%s) t WHERE n<=%s
                                      ORDER BY id, version DESC""", (self.project, limit)):
            out.setdefault(r["id"], []).append({
                "version": r["version"], "renderer_version": r["renderer_version"], "components": r["components"],
                "change_note": r["change_note"], "publisher": r["publisher"],
                "published_at": r["published_at"].isoformat()})
        return out

    def add_renderer(self, version, asset_key: UUID, digest, entry, manifest, note, actor, files):
        self.conn.execute("""INSERT INTO design_renderers(project,version,asset_key,digest,entry,manifest,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                          (self.project, version, asset_key, digest, entry, Jsonb(manifest), note, actor))
        with self.conn.cursor() as cursor:
            cursor.executemany("INSERT INTO design_renderer_files(asset_key,path,content) VALUES (%s,%s,%s)",
                               [(asset_key, path, data) for path, data in files.items()])

    def save_component(self, state: ComponentState, position):
        self.conn.execute("""INSERT INTO design_components(project,id,name,job,fields,version,"values",draft,position,removed)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,false)
            ON CONFLICT (project,id) DO UPDATE SET name=EXCLUDED.name, job=EXCLUDED.job, fields=EXCLUDED.fields,
              version=EXCLUDED.version, "values"=EXCLUDED."values", draft=EXCLUDED.draft,
              position=EXCLUDED.position, removed=false""",
            (self.project, state.id, state.name, state.job,
             Jsonb([{"name": k, "spec": v.model_dump()} for k, v in state.fields.items()]), state.version, Jsonb(state.values),
             Jsonb(state.draft) if state.draft else None, position))

    def add_component_version(self, bump: ComponentBump, actor):
        self.conn.execute("""INSERT INTO design_component_versions(project,id,version,"values",diff,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                          (self.project, bump.id, bump.version, Jsonb(bump.values), Jsonb(bump.diff), bump.note, actor))
        self.conn.execute("""UPDATE design_components SET version=%s, "values"=%s WHERE project=%s AND id=%s""",
                          (bump.version, Jsonb(bump.values), self.project, bump.id))

    def remove_component(self, component_id):
        self.conn.execute("UPDATE design_components SET removed=true, draft=NULL WHERE project=%s AND id=%s",
                          (self.project, component_id))

    def save_screen(self, state: ScreenState, position):
        self.conn.execute("""INSERT INTO design_screens(project,id,name,stories,states,uses,version,position,removed)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,false)
            ON CONFLICT (project,id) DO UPDATE SET name=EXCLUDED.name, stories=EXCLUDED.stories,
              states=EXCLUDED.states, uses=EXCLUDED.uses, version=EXCLUDED.version,
              position=EXCLUDED.position, removed=false""",
            (self.project, state.id, state.name, Jsonb(state.stories), Jsonb(state.states), Jsonb(state.uses),
             state.version, position))

    def set_screen_version(self, screen_id, version):
        self.conn.execute("UPDATE design_screens SET version=%s WHERE project=%s AND id=%s",
                          (version, self.project, screen_id))

    def add_screen_version(self, screen_id, version, renderer_version, components, note, actor):
        self.conn.execute("""INSERT INTO design_screen_versions(project,id,version,renderer_version,components,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                          (self.project, screen_id, version, renderer_version, Jsonb(components), note, actor))

    def remove_screen(self, screen_id):
        self.conn.execute("UPDATE design_screens SET removed=true WHERE project=%s AND id=%s", (self.project, screen_id))

    def set_draft(self, component_id, draft, actor):
        self.conn.execute("""UPDATE design_components SET draft=%s, draft_by=%s, draft_at=CASE WHEN %s THEN now() END
                             WHERE project=%s AND id=%s""",
                          (Jsonb(draft) if draft else None, actor if draft else None, draft is not None,
                           self.project, component_id))

    def log(self, actor, name, changes):
        # Activity drives the workspace refresh signal, so every design write is recorded here.
        self.conn.execute("""INSERT INTO activity(project,actor,action,kind,record,name,changes)
                             VALUES (%s,%s,'Updated','projects',%s,%s,%s)""",
                          (self.project, actor, self.project, name, Jsonb(changes)))


class PostgresDesignStore:
    @contextmanager
    def unit(self, project, *, write):
        with connect() as conn:
            if write:
                # One writer per project design at a time.
                conn.execute("SELECT pg_advisory_xact_lock(625017, hashtext(%s))", (project,))
            else:
                conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
            yield PostgresUnit(conn, project)
