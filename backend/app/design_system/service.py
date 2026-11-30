"""Design system use cases, shared by the HTTP routes and the MCP tools.

Option A: every change goes to one Draft. Builders only use saved board versions; saving is a deliberate step.
"""
from __future__ import annotations

from uuid import uuid4

from ..canvas import unpack
from ..store import Problem
from .domain import (PROTOCOL, Board, DesignRuleError, apply_renderer, check_save_text, draft_changes,
                     parse_manifest, plan_save, set_values, snapshot)
from .ports import DesignStore, DesignUnit

HISTORY = 20
EMPTY = Board(None, {}, {})


def _problem(err: DesignRuleError, status=422):
    return Problem(status, str(err))


class DesignService:
    def __init__(self, store: DesignStore):
        self.store = store

    # ---- reads -------------------------------------------------------------------------------------
    def design(self, project: str, version: str | int = "live") -> dict:
        """One board as design.json: the Draft, the Live (latest saved) version, or any saved version."""
        with self.store.unit(project, write=False) as unit:
            return self._view(unit, project, version)

    def _view(self, unit: DesignUnit, project: str, which: str | int) -> dict:
        versions = unit.versions()
        live = versions[0]["version"] if versions else None
        live_board = unit.saved(live)[1] if live else None
        meta = unit.draft_meta()
        draft_board = unit.draft_board() if meta else EMPTY
        changes = draft_changes(draft_board, live_board, meta["screen_notes"]) if meta else []

        if which == "live":
            which = live if live else "draft"
        if which == "draft":
            board, editable, saved_meta = draft_board, True, None
        else:
            try:
                number = int(which)
            except (TypeError, ValueError) as err:
                raise Problem(422, "Choose draft, live or a saved version number.") from err
            found = unit.saved(number)
            if not found:
                raise Problem(404, f"Version {number} does not exist.")
            saved_meta, board = found
            which, editable = number, False

        live_c = live_board.components if live_board else {}
        live_s = live_board.screens if live_board else {}
        renderer = unit.renderer(board.renderer_version) if board.renderer_version else None
        c_hist, s_hist = unit.component_history(HISTORY), unit.screen_history(HISTORY)
        changed_components = {cid for cid, c in board.components.items()
                              if editable and (cid not in live_c or c.identity() != live_c[cid].identity())}
        changed_screens = {sid for sid, s in board.screens.items() if editable and (
            sid not in live_s or s.identity() != live_s[sid].identity() or sid in (meta or {}).get("screen_notes", {})
            or any(cid in changed_components for cid in s.uses))}
        return {
            "protocol": PROTOCOL,
            "project": project,
            "project_name": unit.project_name(),
            "viewing": which,
            "editable": editable,
            "live_version": live,
            "version": saved_meta,
            "versions": versions,
            "legacy": unit.legacy_canvases(),
            "draft": None if not meta else {
                "base_version": meta["base_version"], "kind": meta["kind"], "renderer_version": meta["renderer_version"],
                "changes": changes, "dirty": bool(changes), "updated_by": meta["updated_by"], "updated_at": meta["updated_at"],
                "component_count": len(draft_board.components),
                "changed_components": sum(1 for cid, c in draft_board.components.items()
                                          if cid not in live_c or c.identity() != live_c[cid].identity())},
            "renderer": None if not renderer else {
                "version": renderer["version"], "entry": renderer["entry"],
                "url": f"/canvas-content/{renderer['asset_key']}/{renderer['entry']}",
                "digest": renderer["digest"], "change_note": renderer["change_note"],
                "publisher": renderer["publisher"], "published_at": renderer["published_at"].isoformat()},
            "components": [{
                "id": c.id, "name": c.name, "job": c.job, "version": c.version,
                "fields": {name: f.model_dump(exclude_none=True) for name, f in c.fields.items()},
                "values": c.values,
                "live_values": live_c[c.id].values if c.id in changed_components and c.id in live_c else None,
                "changed": c.id in changed_components,
                "used_by": [s.id for s in board.screens.values() if c.id in s.uses],
                "history": [h for h in c_hist.get(c.id, []) if editable or h["version"] <= c.version],
            } for c in board.components.values()],
            "screens": [{
                "id": s.id, "name": s.name, "version": s.version, "stories": s.stories, "states": s.states,
                "uses": s.uses, "changed": s.id in changed_screens,
                "history": [h for h in s_hist.get(s.id, []) if editable or h["version"] <= s.version],
            } for s in board.screens.values()],
        }

    # ---- Draft writes ------------------------------------------------------------------------------
    def publish_renderer(self, actor: str, project: str, files: dict[str, str], manifest: dict,
                         change_note: str, layout_notes: dict[str, str] | None = None,
                         replacements: dict[str, dict] | None = None) -> dict:
        """Upload new component code and screen layouts into the Draft. Values are kept; nothing goes live."""
        note = (change_note or "").strip()
        if not note:
            raise Problem(422, "Add a one-line reason for this renderer.")
        try:
            parsed = parse_manifest(manifest)
        except DesignRuleError as err:
            raise _problem(err) from err
        contents, digest = unpack(files, parsed.entry)
        notes = {k: v.strip() for k, v in (layout_notes or {}).items() if isinstance(v, str) and v.strip()}
        unknown = [k for k in notes if k not in {s.id for s in parsed.screens}]
        if unknown:
            raise Problem(422, f"A layout note names {', '.join(unknown)}, which is not in the manifest.")
        with self.store.unit(project, write=True) as unit:
            meta = unit.draft_meta()
            try:
                board = apply_renderer(parsed, unit.draft_board() if meta else EMPTY, replacements or {})
            except DesignRuleError as err:
                raise _problem(err) from err
            version = unit.latest_renderer_version() + 1
            board.renderer_version = version
            unit.add_renderer(version, uuid4(), digest, parsed.entry, parsed.model_dump(), note, actor, contents)
            unit.write_draft(board)
            versions = unit.versions()
            kept = {k: v for k, v in (meta or {}).get("screen_notes", {}).items() if k in board.screens}
            unit.set_draft_meta(renderer_version=version,
                                base_version=meta["base_version"] if meta else (versions[0]["version"] if versions else None),
                                kind=meta["kind"] if meta else "minor", screen_notes={**kept, **notes}, actor=actor)
            unit.log(actor, f"Design · Draft: renderer v{version} — {note}", [["Draft renderer", meta and meta["renderer_version"], version]])
            return self._view(unit, project, "draft")

    def set_values(self, actor: str, project: str, component_id: str, values: dict) -> dict:
        """Change one component's switches in the Draft. Every Draft screen shows it; nothing goes live."""
        with self.store.unit(project, write=True) as unit:
            if not unit.draft_meta():
                raise Problem(409, "There is no Draft yet. Publish a renderer first.")
            try:
                merged = set_values(unit.draft_board(), component_id, values)
            except DesignRuleError as err:
                raise _problem(err) from err
            unit.set_component_values(component_id, merged)
            unit.touch_draft(actor)
            return self._view(unit, project, "draft")

    def save_version(self, actor: str, project: str, name: str, note: str) -> dict:
        """Freeze the Draft as the next saved version. It becomes Live; builders use it from now on."""
        try:
            name, note = check_save_text(name, note)
        except DesignRuleError as err:
            raise _problem(err) from err
        with self.store.unit(project, write=True) as unit:
            meta = unit.draft_meta()
            if not meta:
                raise Problem(409, "There is no Draft to save.")
            versions = unit.versions()
            live = versions[0]["version"] if versions else None
            live_board = unit.saved(live)[1] if live else None
            try:
                plan = plan_save(unit.draft_board(), live_board, meta["screen_notes"])
            except DesignRuleError as err:
                raise _problem(err) from err
            if plan.empty and live_board and live_board.renderer_version == plan.board.renderer_version:
                raise Problem(409, "The Draft has no changes to save.")
            version = (live or 0) + 1
            label = f"v{version} · {name}: {note}"
            unit.add_version(version, name, note, meta["kind"], snapshot(plan.board), actor)
            for bump in plan.component_bumps:
                unit.add_component_version(bump, label, actor)
            for bump in plan.screen_bumps:
                screen = plan.board.screens[bump.id]
                unit.add_screen_version(bump.id, bump.version, plan.board.renderer_version,
                                        {cid: plan.board.components[cid].version for cid in screen.uses},
                                        " · ".join(bump.reasons) + f" (v{version})", actor)
            unit.write_draft(plan.board)
            unit.set_draft_meta(renderer_version=plan.board.renderer_version, base_version=version, kind="minor",
                                screen_notes={}, actor=actor)
            changes = [["Saved version", live, version]]
            changes += [[plan.board.components[b.id].name + " (component)", b.version - 1 or None, b.version]
                        for b in plan.component_bumps]
            changes += [[plan.board.screens[b.id].name + " (screen)", b.version - 1 or None, b.version]
                        for b in plan.screen_bumps]
            unit.log(actor, f"Design · saved {label}", changes)
            return self._view(unit, project, version)

    def discard_draft(self, actor: str, project: str) -> dict:
        """Throw away unsaved changes: the Draft returns to Live (or empties before the first save)."""
        with self.store.unit(project, write=True) as unit:
            if not unit.draft_meta():
                raise Problem(409, "There is no Draft to discard.")
            versions = unit.versions()
            live = versions[0]["version"] if versions else None
            board = unit.saved(live)[1] if live else EMPTY
            unit.write_draft(board)
            unit.set_draft_meta(renderer_version=board.renderer_version, base_version=live, kind="minor",
                                screen_notes={}, actor=actor)
            unit.log(actor, "Design · Draft discarded", [["Draft", "unsaved changes", f"v{live}" if live else "empty"]])
            return self._view(unit, project, "draft")

    def start_draft(self, actor: str, project: str, from_version: int | None = None, fresh: bool = False) -> dict:
        """Start the next round: copy a saved version into the Draft (minor changes), or mark a full rebuild."""
        if fresh == (from_version is not None):
            raise Problem(422, "Choose either a version to start from, or a fresh rebuild.")
        with self.store.unit(project, write=True) as unit:
            meta = unit.draft_meta()
            versions = unit.versions()
            live = versions[0]["version"] if versions else None
            live_board = unit.saved(live)[1] if live else None
            if meta and draft_changes(unit.draft_board(), live_board, meta["screen_notes"]):
                raise Problem(409, "The Draft has unsaved changes. Save or discard them first.")
            if fresh:
                board = unit.draft_board() if meta else EMPTY
                unit.set_draft_meta(renderer_version=board.renderer_version, base_version=live, kind="rebuild",
                                    screen_notes={}, actor=actor)
                unit.log(actor, "Design · Draft started: full rebuild", [["Draft", None, "rebuild"]])
            else:
                found = unit.saved(from_version)
                if not found:
                    raise Problem(404, f"Version {from_version} does not exist.")
                board = found[1]
                unit.write_draft(board)
                unit.set_draft_meta(renderer_version=board.renderer_version, base_version=from_version, kind="minor",
                                    screen_notes={}, actor=actor)
                unit.log(actor, f"Design · Draft started from v{from_version}", [["Draft", None, f"from v{from_version}"]])
            return self._view(unit, project, "draft")
