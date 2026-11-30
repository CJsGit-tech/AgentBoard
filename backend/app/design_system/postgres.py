"""PostgreSQL adapter for the design storage port."""
from __future__ import annotations

from contextlib import contextmanager
from uuid import UUID

from psycopg.types.json import Jsonb

from ..db import connect
from ..store import get_row
from .domain import Board, ComponentBump, ComponentState, FieldSpec, ScreenState, board_from


def _fields(raw: list) -> dict[str, FieldSpec]:
    # Stored as an ordered list: JSONB objects do not keep key order, and field order is part of the design.
    return {item["name"]: FieldSpec.model_validate(item["spec"]) for item in raw}


def _version_meta(r) -> dict:
    return {"version": r["version"], "name": r["name"], "note": r["note"], "kind": r["kind"],
            "renderer_version": r["renderer_version"], "publisher": r["publisher"],
            "saved_at": r["saved_at"].isoformat(),
            "screen_count": len(r["snapshot"]["screens"]), "component_count": len(r["snapshot"]["components"])}


class PostgresUnit:
    def __init__(self, conn, project: str):
        self.conn, self.project = conn, project
        self._name = get_row(conn, "projects", project)["data"]["name"]

    def project_name(self):
        return self._name

    # ---- Draft ---------------------------------------------------------------------------------------
    def draft_meta(self):
        r = self.conn.execute("SELECT * FROM design_drafts WHERE project=%s", (self.project,)).fetchone()
        if not r:
            return None
        return {"renderer_version": r["renderer_version"], "base_version": r["base_version"], "kind": r["kind"],
                "screen_notes": r["screen_notes"], "updated_by": r["updated_by"],
                "updated_at": r["updated_at"].isoformat()}

    def draft_board(self):
        meta = self.draft_meta()
        components = {r["id"]: ComponentState(r["id"], r["name"], r["job"], _fields(r["fields"]), r["version"], r["values"])
                      for r in self.conn.execute("""SELECT * FROM design_components WHERE project=%s AND NOT removed
                                                    ORDER BY position, id""", (self.project,))}
        screens = {r["id"]: ScreenState(r["id"], r["name"], r["stories"], r["states"], r["uses"], r["version"])
                   for r in self.conn.execute("""SELECT * FROM design_screens WHERE project=%s AND NOT removed
                                                 ORDER BY position, id""", (self.project,))}
        return Board(meta["renderer_version"] if meta else None, components, screens)

    def write_draft(self, board: Board):
        self.conn.execute("UPDATE design_components SET removed=true WHERE project=%s", (self.project,))
        self.conn.execute("UPDATE design_screens SET removed=true WHERE project=%s", (self.project,))
        for position, c in enumerate(board.components.values()):
            self.conn.execute("""INSERT INTO design_components(project,id,name,job,fields,version,"values",position,removed)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,false)
                ON CONFLICT (project,id) DO UPDATE SET name=EXCLUDED.name, job=EXCLUDED.job, fields=EXCLUDED.fields,
                  version=EXCLUDED.version, "values"=EXCLUDED."values", position=EXCLUDED.position, removed=false""",
                (self.project, c.id, c.name, c.job, Jsonb([{"name": k, "spec": v.model_dump()} for k, v in c.fields.items()]),
                 c.version, Jsonb(c.values), position))
        for position, s in enumerate(board.screens.values()):
            self.conn.execute("""INSERT INTO design_screens(project,id,name,stories,states,uses,version,position,removed)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,false)
                ON CONFLICT (project,id) DO UPDATE SET name=EXCLUDED.name, stories=EXCLUDED.stories,
                  states=EXCLUDED.states, uses=EXCLUDED.uses, version=EXCLUDED.version,
                  position=EXCLUDED.position, removed=false""",
                (self.project, s.id, s.name, Jsonb(s.stories), Jsonb(s.states), Jsonb(s.uses), s.version, position))

    def set_component_values(self, component_id, values):
        self.conn.execute("""UPDATE design_components SET "values"=%s WHERE project=%s AND id=%s""",
                          (Jsonb(values), self.project, component_id))

    def set_draft_meta(self, *, renderer_version, base_version, kind, screen_notes, actor):
        self.conn.execute("""INSERT INTO design_drafts(project,renderer_version,base_version,kind,screen_notes,updated_by,updated_at)
            VALUES (%s,%s,%s,%s,%s,%s,now())
            ON CONFLICT (project) DO UPDATE SET renderer_version=EXCLUDED.renderer_version,
              base_version=EXCLUDED.base_version, kind=EXCLUDED.kind, screen_notes=EXCLUDED.screen_notes,
              updated_by=EXCLUDED.updated_by, updated_at=now()""",
            (self.project, renderer_version, base_version, kind, Jsonb(screen_notes), actor))

    def touch_draft(self, actor):
        self.conn.execute("UPDATE design_drafts SET updated_by=%s, updated_at=now() WHERE project=%s", (actor, self.project))

    # ---- Saved versions ------------------------------------------------------------------------------
    def versions(self):
        """Saved versions, newest first, each with what changed since the version before it."""
        out, before = [], {"components": {}, "screens": {}}
        for r in self.conn.execute("SELECT * FROM design_versions WHERE project=%s ORDER BY version", (self.project,)):
            now = {kind: {item["id"]: item["version"] for item in r["snapshot"][kind]} for kind in ("components", "screens")}
            meta = _version_meta(r)
            for kind in ("components", "screens"):
                meta["changed_" + kind] = sum(1 for k, v in now[kind].items() if before[kind].get(k) != v)
            out.append(meta)
            before = now
        return out[::-1]

    def saved(self, version):
        r = self.conn.execute("SELECT * FROM design_versions WHERE project=%s AND version=%s",
                              (self.project, version)).fetchone()
        return (_version_meta(r), board_from(r["snapshot"])) if r else None

    def add_version(self, version, name, note, kind, snapshot, actor):
        self.conn.execute("""INSERT INTO design_versions(project,version,name,note,kind,renderer_version,snapshot,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                          (self.project, version, name, note, kind, snapshot["renderer_version"], Jsonb(snapshot), actor))

    def add_component_version(self, bump: ComponentBump, note, actor):
        self.conn.execute("""INSERT INTO design_component_versions(project,id,version,"values",diff,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s)
                             ON CONFLICT (project,id,version) DO NOTHING""",
                          (self.project, bump.id, bump.version, Jsonb(bump.values), Jsonb(bump.diff), note, actor))

    def add_screen_version(self, screen_id, version, renderer_version, components, note, actor):
        self.conn.execute("""INSERT INTO design_screen_versions(project,id,version,renderer_version,components,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s)
                             ON CONFLICT (project,id,version) DO NOTHING""",
                          (self.project, screen_id, version, renderer_version, Jsonb(components), note, actor))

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

    # ---- Renderer code and legacy canvases ------------------------------------------------------------
    def renderer(self, version):
        return self.conn.execute("""SELECT version, asset_key, digest, entry, change_note, publisher, published_at
                                    FROM design_renderers WHERE project=%s AND version=%s""",
                                 (self.project, version)).fetchone()

    def latest_renderer_version(self):
        return self.conn.execute("SELECT COALESCE(MAX(version),0) AS v FROM design_renderers WHERE project=%s",
                                 (self.project,)).fetchone()["v"]

    def add_renderer(self, version, asset_key: UUID, digest, entry, manifest, note, actor, files):
        self.conn.execute("""INSERT INTO design_renderers(project,version,asset_key,digest,entry,manifest,change_note,publisher)
                             VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                          (self.project, version, asset_key, digest, entry, Jsonb(manifest), note, actor))
        with self.conn.cursor() as cursor:
            cursor.executemany("INSERT INTO design_renderer_files(asset_key,path,content) VALUES (%s,%s,%s)",
                               [(asset_key, path, data) for path, data in files.items()])

    def legacy_canvases(self):
        return [{"document_id": r["document_id"], "document_name": r["name"], "version": r["version"],
                 "change_note": r["change_note"], "published_at": r["published_at"].isoformat(),
                 "screen_count": r["screen_count"]}
                for r in self.conn.execute("""SELECT v.document_id, d.data->>'name' AS name, v.version, v.change_note,
                                                     v.published_at, v.screen_count
                                              FROM canvas_versions v JOIN records d ON d.id=v.document_id
                                              WHERE d.project=%s AND NOT d.deleted
                                              ORDER BY v.published_at DESC""", (self.project,))]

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
