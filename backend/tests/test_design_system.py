"""Screens built from shared components, with one Draft and saved board versions (Option A).

A component's look lives in the renderer code. People change it by giving its ID to Claude or Codex, which upload a new
renderer with a CMP- note; there are no switches."""
import base64
import unittest

from app.design_system import designs
from app.design_system.domain import Board, DesignRuleError, apply_renderer, draft_changes, parse_manifest, plan_save
from app.store import Problem
from tests import test_contracts as fixtures

BUTTON = {"id": "CMP-button", "name": "Button", "job": "One clear action."}
TABLE = {"id": "CMP-table", "name": "Table", "job": "Lists records."}


def manifest(components=None, screens=None):
    return {"components": components or [BUTTON, TABLE], "screens": screens or [
        {"id": "SCR-list", "name": "List", "stories": ["US-a"], "uses": ["CMP-button", "CMP-table"]},
        {"id": "SCR-edit", "name": "Edit", "uses": ["CMP-button"]}]}


FILES = {"renderer.html": base64.b64encode(b"<!doctype html><title>r</title>").decode()}
EMPTY = Board(None, {}, {})


def drafted(m=None):
    board = apply_renderer(parse_manifest(m or manifest()), EMPTY)
    board.renderer_version = 1
    return board


class Rules(unittest.TestCase):
    def test_manifest_rejects_unknown_components_and_switches(self):
        with self.assertRaisesRegex(DesignRuleError, "unknown components"):
            parse_manifest(manifest(screens=[{"id": "SCR-x", "name": "X", "uses": ["CMP-missing"]}]))
        old = {**BUTTON, "fields": {"shape": {"label": "Shape", "options": [["a", "A"], ["b", "B"]], "default": "a"}}}
        with self.assertRaisesRegex(DesignRuleError, "no switches"):
            parse_manifest(manifest(components=[old, TABLE]))

    def test_save_bumps_named_components_and_screens_using_them(self):
        first = plan_save(drafted(), None, {})
        self.assertEqual(sorted((b.id, b.version) for b in first.component_bumps), [("CMP-button", 1), ("CMP-table", 1)])
        live = first.board
        self.assertTrue(plan_save(live, live, {}).empty)
        # A code change named by its ID moves the component and every screen using it up a version.
        plan = plan_save(live, live, {"CMP-button": "Pill shape"})
        self.assertEqual([(b.id, b.version) for b in plan.component_bumps], [("CMP-button", 2)])
        self.assertEqual(sorted((b.id, b.version) for b in plan.screen_bumps), [("SCR-edit", 2), ("SCR-list", 2)])
        self.assertIn("Button v1 → v2", plan.screen_bumps[0].reasons)
        self.assertEqual(draft_changes(live, live, {"CMP-table": "Zebra rows"}), ["Table: Zebra rows"])
        # Renaming or recategorising a component is a change on its own.
        moved = drafted(manifest(components=[{**BUTTON, "category": "Actions"}, TABLE]))
        self.assertEqual(draft_changes(moved, live, {}), ["Button: category General → Actions"])

    def test_old_snapshots_with_switches_still_read(self):
        from app.design_system.domain import board_from
        board = board_from({"renderer_version": 1, "screens": [], "components": [
            {"id": "CMP-button", "name": "Button", "job": "x", "version": 3, "fields": [], "values": {"shape": "pill"}}]})
        self.assertEqual((board.components["CMP-button"].version, board.components["CMP-button"].category), (3, "General"))


class DesignFlow(unittest.TestCase):
    setUp = fixtures.WorkspaceIntegration.setUp
    create = fixtures.WorkspaceIntegration.create

    def test_draft_save_versions_and_next_round(self):
        project = self.create("projects", name="Design flow")["id"]
        base = f"/api/projects/{project}/design"
        empty = self.http.get(base).json()
        self.assertEqual((empty["viewing"], empty["draft"], empty["components"], empty["versions"]), ("draft", None, [], []))

        # A renderer lands in the Draft; nothing is live until saved.
        draft = designs.publish_renderer("Claude", project, FILES, manifest(), "First renderer")
        self.assertEqual((draft["viewing"], draft["live_version"], draft["draft"]["dirty"]), ("draft", None, True))
        self.assertNotIn("fields", draft["components"][0])
        self.assertEqual(draft["components"][0]["category"], "General")
        self.assertEqual({k: draft["screens"][0][k] for k in ("kind", "width", "height")}, {"kind": "Layout", "width": 1280, "height": 800})
        sized = manifest(components=[{**BUTTON, "category": "Actions"}, TABLE], screens=[
            {"id": "SCR-list", "name": "List", "stories": ["US-a"], "uses": ["CMP-button", "CMP-table"]},
            {"id": "SCR-edit", "name": "Edit", "uses": ["CMP-button"], "kind": "Drawer", "width": 390, "height": 760}])
        resized = designs.publish_renderer("Claude", project, FILES, sized, "Edit becomes a drawer")
        edit = next(s for s in resized["screens"] if s["id"] == "SCR-edit")
        self.assertEqual((edit["kind"], edit["width"], edit["height"]), ("Drawer", 390, 760))
        self.assertEqual(resized["components"][0]["category"], "Actions")
        designs.publish_renderer("Claude", project, FILES, manifest(), "Back to the first layout")
        self.assertEqual(self.http.post(base + "/draft/save", json={"name": " ", "note": "x"}).status_code, 422)
        v1 = self.http.post(base + "/draft/save", json={"name": "First board", "note": "Initial screens"}).json()
        self.assertEqual((v1["viewing"], v1["live_version"], v1["editable"], v1["draft"]["dirty"]), (1, 1, False, False))
        self.assertEqual(self.http.post(base + "/draft/save", json={"name": "Again", "note": "Nothing"}).status_code, 409)
        self.assertEqual(self.http.put(base + "/draft/components/CMP-button", json={"values": {"shape": "pill"}}).status_code, 404)

        # Claude changes CMP-button by its ID: a new renderer with a CMP- note. Builders still read v1.
        edited = designs.publish_renderer("Claude", project, FILES, manifest(), "Pill buttons",
                                          layout_notes={"CMP-button": "Pill shape"})
        button = next(c for c in edited["components"] if c["id"] == "CMP-button")
        self.assertTrue(button["changed"])
        self.assertEqual(edited["draft"]["changes"], ["Button: Pill shape"])
        self.assertEqual(self.http.get(base).json()["live_version"], 1)
        self.assertEqual(self.http.post(base + "/draft/start", json={"from_version": 1}).status_code, 409)

        v2 = self.http.post(base + "/draft/save", json={"name": "Softer controls", "note": "Pill buttons"}).json()
        screens = {s["id"]: s for s in v2["screens"]}
        self.assertEqual((v2["live_version"], screens["SCR-list"]["version"], screens["SCR-edit"]["version"]), (2, 2, 2))
        self.assertEqual(screens["SCR-list"]["history"][0]["components"], {"CMP-button": 2, "CMP-table": 1})
        button = next(c for c in v2["components"] if c["id"] == "CMP-button")
        self.assertEqual((button["version"], button["history"][0]["change_note"]), (2, "v2 · Softer controls: Pill buttons"))
        old = self.http.get(base + "?version=1").json()
        self.assertEqual(next(c for c in old["components"] if c["id"] == "CMP-button")["version"], 1)
        self.assertEqual([v["name"] for v in old["versions"]], ["Softer controls", "First board"])

        # Discard returns the Draft to Live; starting from v1 copies the old board and names what goes back.
        designs.publish_renderer("Claude", project, FILES, manifest(), "Zebra", layout_notes={"CMP-table": "Zebra rows"})
        discarded = self.http.post(base + "/draft/discard").json()
        self.assertFalse(discarded["draft"]["dirty"])
        started = self.http.post(base + "/draft/start", json={"from_version": 1}).json()
        self.assertEqual(started["draft"]["base_version"], 1)
        self.assertIn("Button: Back to v1", started["draft"]["changes"])
        self.http.post(base + "/draft/discard")

        # A full rebuild: new renderer into the Draft, saved as a rebuild version.
        fresh = self.http.post(base + "/draft/start", json={"fresh": True}).json()
        self.assertEqual(fresh["draft"]["kind"], "rebuild")
        designs.publish_renderer("Claude", project, FILES, manifest(
            components=[BUTTON], screens=[{"id": "SCR-edit", "name": "Edit", "uses": ["CMP-button"]}]), "Rebuild",
            layout_notes={"SCR-edit": "New layout"})
        v3 = designs.save_version("Claude", project, "Rebuild", "New art direction")
        self.assertEqual(([c["id"] for c in v3["components"]], [s["id"] for s in v3["screens"]]), (["CMP-button"], ["SCR-edit"]))
        self.assertEqual(v3["versions"][0]["kind"], "rebuild")
        self.assertEqual(next(s for s in v3["screens"])["history"][0]["change_note"], "New layout (v3)")
        with self.assertRaisesRegex(Problem, "Include renderer.html"):
            designs.publish_renderer("Claude", project, {"other.html": FILES["renderer.html"]}, manifest(), "Missing entry")

        served = self.http.get(v3["renderer"]["url"])
        self.assertEqual(served.status_code, 200)
        self.assertIn("sandbox allow-scripts", served.headers["content-security-policy"])
        activity = self.http.get(f"/api/projects/{project}/activity").json()
        self.assertTrue(any("saved v2 · Softer controls" in row["name"] for row in activity["items"]))
