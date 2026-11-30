"""Screens built from shared components, with one Draft and saved board versions (Option A)."""
import base64
import unittest

from app.design_system import designs
from app.design_system.domain import (Board, DesignRuleError, apply_renderer, draft_changes, parse_manifest,
                                      plan_save, set_values)
from app.store import Problem
from tests import test_contracts as fixtures

BUTTON = {"id": "CMP-button", "name": "Button", "job": "One clear action.",
          "fields": {"shape": {"label": "Shape", "options": [["rounded", "Rounded"], ["pill", "Pill"]], "default": "rounded"},
                     "glow": {"label": "Glow", "range": {"min": 0, "max": 1, "step": 0.1}, "default": 0.5}}}
TABLE = {"id": "CMP-table", "name": "Table", "job": "Lists records.",
         "fields": {"density": {"label": "Density", "options": [["compact", "Compact"], ["comfy", "Comfy"]], "default": "comfy"}}}


def manifest(components=None, screens=None):
    return {"components": components or [BUTTON, TABLE], "screens": screens or [
        {"id": "SCR-list", "name": "List", "stories": ["US-a"], "uses": ["CMP-button", "CMP-table"]},
        {"id": "SCR-edit", "name": "Edit", "uses": ["CMP-button"]}]}


FILES = {"renderer.html": base64.b64encode(b"<!doctype html><title>r</title>").decode()}
EMPTY = Board(None, {}, {})


def drafted(m=None):
    board = apply_renderer(parse_manifest(m or manifest()), EMPTY, {})
    board.renderer_version = 1
    return board


class Rules(unittest.TestCase):
    def test_manifest_rejects_unknown_component_and_bad_default(self):
        with self.assertRaisesRegex(DesignRuleError, "unknown components"):
            parse_manifest(manifest(screens=[{"id": "SCR-x", "name": "X", "uses": ["CMP-missing"]}]))
        bad = {**BUTTON, "fields": {"shape": {**BUTTON["fields"]["shape"], "default": "square"}}}
        with self.assertRaisesRegex(DesignRuleError, "default"):
            parse_manifest(manifest(components=[bad, TABLE]))

    def test_values_follow_the_fields(self):
        board = drafted()
        self.assertEqual(set_values(board, "CMP-button", {"glow": 0.7}), {"shape": "rounded", "glow": 0.7})
        for bad in ({"glow": 0.75}, {"glow": 2}, {"glow": True}, {"shape": "square"}, {"size": 1}):
            with self.assertRaises(DesignRuleError):
                set_values(board, "CMP-button", bad)

    def test_save_bumps_changed_components_and_screens_using_them(self):
        first = plan_save(drafted(), None, {})
        self.assertEqual(sorted((b.id, b.version) for b in first.component_bumps), [("CMP-button", 1), ("CMP-table", 1)])
        live = first.board
        draft = drafted()
        draft.components["CMP-button"].values = {"shape": "pill", "glow": 0.5}
        self.assertEqual(draft_changes(draft, live, {}), ["Button: Shape Rounded → Pill"])
        plan = plan_save(draft, live, {})
        self.assertEqual([(b.id, b.version) for b in plan.component_bumps], [("CMP-button", 2)])
        self.assertEqual(sorted((b.id, b.version) for b in plan.screen_bumps), [("SCR-edit", 2), ("SCR-list", 2)])
        self.assertIn("Button v1 → v2", plan.screen_bumps[0].reasons)
        self.assertTrue(plan_save(live, live, {}).empty)

    def test_new_renderer_keeps_values_and_demands_replacements(self):
        draft = drafted()
        draft.components["CMP-button"].values = {"shape": "pill", "glow": 0.5}
        narrowed = {**BUTTON, "fields": {"shape": {"label": "Shape", "options": [["rounded", "Rounded"], ["square", "Square"]],
                                                   "default": "rounded"}, "glow": BUTTON["fields"]["glow"]}}
        with self.assertRaisesRegex(DesignRuleError, "replacement"):
            apply_renderer(parse_manifest(manifest(components=[narrowed, TABLE])), draft, {})
        board = apply_renderer(parse_manifest(manifest(components=[narrowed, TABLE])), draft, {"CMP-button": {"shape": "square"}})
        self.assertEqual(board.components["CMP-button"].values, {"shape": "square", "glow": 0.5})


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
        self.assertEqual(list(draft["components"][0]["fields"]), ["shape", "glow"])
        self.assertEqual(self.http.post(base + "/draft/save", json={"name": " ", "note": "x"}).status_code, 422)
        v1 = self.http.post(base + "/draft/save", json={"name": "First board", "note": "Initial screens"}).json()
        self.assertEqual((v1["viewing"], v1["live_version"], v1["editable"], v1["draft"]["dirty"]), (1, 1, False, False))
        self.assertEqual(self.http.post(base + "/draft/save", json={"name": "Again", "note": "Nothing"}).status_code, 409)

        # Switches edit the Draft only; builders still read v1.
        self.assertEqual(self.http.put(base + "/draft/components/CMP-button", json={"values": {"shape": "oval"}}).status_code, 422)
        edited = self.http.put(base + "/draft/components/CMP-button", json={"values": {"shape": "pill"}}).json()
        button = next(c for c in edited["components"] if c["id"] == "CMP-button")
        self.assertEqual((button["changed"], button["live_values"]["shape"]), (True, "rounded"))
        self.assertEqual(edited["draft"]["changes"], ["Button: Shape Rounded → Pill"])
        live = self.http.get(base).json()
        self.assertEqual(next(c for c in live["components"] if c["id"] == "CMP-button")["values"]["shape"], "rounded")
        self.assertEqual(self.http.post(base + "/draft/start", json={"from_version": 1}).status_code, 409)

        v2 = self.http.post(base + "/draft/save", json={"name": "Softer controls", "note": "Pill buttons"}).json()
        screens = {s["id"]: s for s in v2["screens"]}
        self.assertEqual((v2["live_version"], screens["SCR-list"]["version"], screens["SCR-edit"]["version"]), (2, 2, 2))
        self.assertEqual(screens["SCR-list"]["history"][0]["components"], {"CMP-button": 2, "CMP-table": 1})
        old = self.http.get(base + "?version=1").json()
        self.assertEqual(next(c for c in old["components"] if c["id"] == "CMP-button")["values"]["shape"], "rounded")
        self.assertEqual([v["name"] for v in old["versions"]], ["Softer controls", "First board"])

        # Discard returns the Draft to Live; start from v1 copies the old board into the Draft.
        self.http.put(base + "/draft/components/CMP-table", json={"values": {"density": "compact"}})
        discarded = self.http.post(base + "/draft/discard").json()
        self.assertFalse(discarded["draft"]["dirty"])
        started = self.http.post(base + "/draft/start", json={"from_version": 1}).json()
        self.assertEqual((started["draft"]["base_version"], started["draft"]["changes"]), (1, ["Button: Shape Pill → Rounded"]))
        self.http.post(base + "/draft/discard")

        # A full rebuild: new renderer into the Draft, saved as a rebuild version; values carry over.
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
