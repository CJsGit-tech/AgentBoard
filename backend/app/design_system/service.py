"""Design system use cases, shared by the HTTP routes and the MCP tools."""
from __future__ import annotations

from uuid import uuid4

from ..canvas import unpack
from ..store import Problem
from .domain import (PROTOCOL, ComponentState, DesignRuleError, merge_draft, parse_manifest,
                     plan_publish, plan_renderer)
from .ports import DesignStore, DesignUnit

HISTORY = 20


class DesignService:
    def __init__(self, store: DesignStore):
        self.store = store

    # ---- reads -------------------------------------------------------------------------------------
    def design(self, project: str) -> dict:
        """design.json: what the page shows and what an agent reads before changing code."""
        with self.store.unit(project, write=False) as unit:
            return self._view(project, unit)

    def _view(self, project: str, unit: DesignUnit) -> dict:
        renderer = unit.renderer()
        components = {k: c for k, c in unit.components().items() if not c.removed}
        screens = {k: s for k, s in unit.screens().items() if not s.removed}
        c_hist, s_hist = unit.component_history(HISTORY), unit.screen_history(HISTORY)
        return {
            "protocol": PROTOCOL,
            "project": project,
            "project_name": unit.project_name(),
            "renderer": None if not renderer else {
                "version": renderer["version"], "entry": renderer["entry"],
                "url": f"/canvas-content/{renderer['asset_key']}/{renderer['entry']}",
                "digest": renderer["digest"], "change_note": renderer["change_note"],
                "publisher": renderer["publisher"], "published_at": renderer["published_at"].isoformat()},
            "components": [{
                "id": c.id, "name": c.name, "job": c.job, "version": c.version,
                "fields": {name: f.model_dump(exclude_none=True) for name, f in c.fields.items()},
                "values": c.values, "draft": c.draft,
                "used_by": [s.id for s in screens.values() if c.id in s.uses],
                "history": c_hist.get(c.id, []),
            } for c in components.values()],
            "screens": [{
                "id": s.id, "name": s.name, "version": s.version, "stories": s.stories, "states": s.states,
                "uses": s.uses, "history": s_hist.get(s.id, []),
            } for s in screens.values()],
        }

    # ---- writes ------------------------------------------------------------------------------------
    def publish_renderer(self, actor: str, project: str, files: dict[str, str], manifest: dict,
                         change_note: str, layout_notes: dict[str, str] | None = None,
                         replacements: dict[str, dict] | None = None) -> dict:
        """Publish new component code and screen layouts. Values are kept; screens bump only when they change."""
        note = (change_note or "").strip()
        if not note:
            raise Problem(422, "Add a one-line reason for this renderer.")
        try:
            parsed = parse_manifest(manifest)
        except DesignRuleError as err:
            raise Problem(422, str(err)) from err
        contents, digest = unpack(files, parsed.entry)
        with self.store.unit(project, write=True) as unit:
            current = unit.renderer()
            version = (current["version"] + 1) if current else 1
            try:
                plan = plan_renderer(parsed, version, unit.components(), unit.screens(),
                                     {k: v.strip() for k, v in (layout_notes or {}).items() if v and v.strip()},
                                     replacements or {})
            except DesignRuleError as err:
                raise Problem(422, str(err)) from err
            unit.add_renderer(version, uuid4(), digest, parsed.entry, parsed.model_dump(), note, actor, contents)
            for position, state in enumerate(plan.components.values()):
                unit.save_component(state, position)
            for bump in plan.component_bumps:
                unit.add_component_version(bump, actor)
            for cid in plan.removed_components:
                unit.remove_component(cid)
            for position, state in enumerate(plan.screens.values()):
                unit.save_screen(state, position)
            for bump in plan.screen_bumps:
                screen = plan.screens[bump.id]
                unit.add_screen_version(bump.id, bump.version, version,
                                        {cid: plan.components[cid].version for cid in screen.uses}, bump.note, actor)
            for sid in plan.removed_screens:
                unit.remove_screen(sid)
            changes = [["Renderer", current["version"] if current else None, version]]
            changes += [[f"{plan.components[b.id].name} (component)", b.version - 1 or None, b.version]
                        for b in plan.component_bumps]
            changes += [[f"{plan.screens[b.id].name} (screen)", b.version - 1 or None, b.version]
                        for b in plan.screen_bumps]
            changes += [[cid + " (component)", "active", "removed"] for cid in plan.removed_components]
            changes += [[sid + " (screen)", "active", "removed"] for sid in plan.removed_screens]
            unit.log(actor, f"Design · renderer v{version}: {note}", changes)
            return self._view(project, unit)

    def set_draft(self, actor: str, project: str, component_id: str, version: int, values: dict) -> dict:
        """Change the shared draft of one component. Every screen previews it until it is published."""
        with self.store.unit(project, write=True) as unit:
            component = self._component(unit, component_id, version)
            try:
                draft = merge_draft(component, values)
            except DesignRuleError as err:
                raise Problem(422, str(err)) from err
            unit.set_draft(component_id, draft, actor)
            return self._view(project, unit)

    def discard_draft(self, actor: str, project: str, component_id: str, version: int) -> dict:
        with self.store.unit(project, write=True) as unit:
            self._component(unit, component_id, version)
            unit.set_draft(component_id, None, actor)
            return self._view(project, unit)

    def publish_component(self, actor: str, project: str, component_id: str, version: int, change_note: str) -> dict:
        """Publish a component's draft: it and every screen that uses it move up one version."""
        with self.store.unit(project, write=True) as unit:
            component = self._component(unit, component_id, version)
            screens = list(unit.screens().values())
            renderer = unit.renderer()
            try:
                bump, screen_bumps = plan_publish(component, screens, change_note)
            except DesignRuleError as err:
                raise Problem(422, str(err)) from err
            unit.add_component_version(bump, actor)
            unit.set_draft(component_id, None, actor)
            versions = {cid: c.version for cid, c in unit.components().items()}
            by_id = {s.id: s for s in screens}
            for sb in screen_bumps:
                unit.set_screen_version(sb.id, sb.version)
                unit.add_screen_version(sb.id, sb.version, renderer["version"],
                                        {cid: versions[cid] for cid in by_id[sb.id].uses}, sb.note, actor)
            changes = [[f"{component.name} (component)", component.version, bump.version]]
            changes += [[f"{by_id[sb.id].name} (screen)", sb.version - 1, sb.version] for sb in screen_bumps]
            changes += [[d["label"], d["from"], d["to"]] for d in bump.diff]
            unit.log(actor, f"Design · {component.name} v{bump.version}: {bump.note}", changes)
            return self._view(project, unit)

    @staticmethod
    def _component(unit: DesignUnit, component_id: str, version: int) -> ComponentState:
        component = unit.components().get(component_id)
        if component is None or component.removed:
            raise Problem(404, f"Could not find component {component_id}.")
        if component.version != version:
            raise Problem(409, f"{component_id} is now v{component.version}. Reload and try again.")
        return component
