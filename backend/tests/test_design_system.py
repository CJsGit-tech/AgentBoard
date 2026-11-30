"""Screens built from shared, versioned components: rules and the HTTP/service flow."""
import base64
import unittest

from app.design_system import designs
from app.design_system.domain import (ComponentState, DesignRuleError, FieldSpec, ScreenState, merge_draft,
                                      parse_manifest, plan_publish, plan_renderer)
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


class Rules(unittest.TestCase):
    def test_manifest_rejects_unknown_component_and_bad_default(self):
        with self.assertRaisesRegex(DesignRuleError, "unknown components"):
            parse_manifest(manifest(screens=[{"id": "SCR-x", "name": "X", "uses": ["CMP-missing"]}]))
        bad = {**BUTTON, "fields": {"shape": {**BUTTON["fields"]["shape"], "default": "square"}}}
        with self.assertRaisesRegex(DesignRuleError, "default"):
            parse_manifest(manifest(components=[bad, TABLE]))

    def test_range_values_follow_the_step(self):
        spec = FieldSpec.model_validate(BUTTON["fields"]["glow"])
        state = ComponentState("CMP-button", "Button", "", {"glow": spec}, 1, {"glow": 0.5})
        self.assertEqual(merge_draft(state, {"glow": 0.7}), {"glow": 0.7})
        self.assertIsNone(merge_draft(state, {"glow": 0.5}))
        for bad in (0.75, 2, True, "0.7"):
            with self.assertRaises(DesignRuleError):
                merge_draft(state, {"glow": bad})

    def test_publish_bumps_component_and_every_screen_using_it(self):
        spec = {"shape": FieldSpec.model_validate(BUTTON["fields"]["shape"])}
        button = ComponentState("CMP-button", "Button", "", spec, 2, {"shape": "rounded"}, {"shape": "pill"})
        screens = [ScreenState("SCR-a", "A", [], ["default"], ["CMP-button"], 4),
                   ScreenState("SCR-b", "B", [], ["default"], ["CMP-table"], 1)]
        with self.assertRaisesRegex(DesignRuleError, "reason"):
            plan_publish(button, screens, "  ")
        bump, screen_bumps = plan_publish(button, screens, "Softer look")
        self.assertEqual((bump.version, bump.diff), (3, [{"field": "shape", "label": "Shape", "from": "Rounded", "to": "Pill"}]))
        self.assertEqual([(s.id, s.version) for s in screen_bumps], [("SCR-a", 5)])
        self.assertIn("Button v2 → v3: Softer look", screen_bumps[0].note)

    def test_new_renderer_keeps_values_and_demands_replacements(self):
        first = plan_renderer(parse_manifest(manifest()), 1, {}, {}, {}, {})
        components = {k: v for k, v in first.components.items()}
        components["CMP-button"].values = {"shape": "pill", "glow": 0.5}
        screens = first.screens
        narrowed = {**BUTTON, "fields": {"shape": {"label": "Shape", "options": [["rounded", "Rounded"], ["square", "Square"]],
                                                   "default": "rounded"}, "glow": BUTTON["fields"]["glow"]}}
        with self.assertRaisesRegex(DesignRuleError, "replacement"):
            plan_renderer(parse_manifest(manifest(components=[narrowed, TABLE])), 2, components, screens, {}, {})
        plan = plan_renderer(parse_manifest(manifest(components=[narrowed, TABLE])), 2, components, screens,
                             {}, {"CMP-button": {"shape": "square"}})
        self.assertEqual(plan.components["CMP-button"].values, {"shape": "square", "glow": 0.5})
        self.assertEqual(sorted((b.id, b.version) for b in plan.screen_bumps), [("SCR-edit", 2), ("SCR-list", 2)])
        unchanged = plan_renderer(parse_manifest(manifest()), 2, first.components, first.screens, {"SCR-edit": "Moved Save"}, {})
        self.assertEqual([(b.id, b.version, b.note) for b in unchanged.screen_bumps], [("SCR-edit", 2, "Moved Save")])


class DesignFlow(unittest.TestCase):
    setUp = fixtures.WorkspaceIntegration.setUp
    create = fixtures.WorkspaceIntegration.create

    def test_renderer_values_drafts_and_exact_screen_versions(self):
        project = self.create("projects", name="Design flow")["id"]
        empty = self.http.get(f"/api/projects/{project}/design").json()
        self.assertEqual((empty["renderer"], empty["components"], empty["screens"]), (None, [], []))

        design = designs.publish_renderer("Claude", project, FILES, manifest(), "First renderer")
        self.assertEqual(design["renderer"]["version"], 1)
        self.assertTrue(design["renderer"]["url"].endswith("/renderer.html"))
        button = next(c for c in design["components"] if c["id"] == "CMP-button")
        self.assertEqual(list(button["fields"]), ["shape", "glow"])
        self.assertEqual((button["version"], button["values"], button["used_by"]),
                         (1, {"shape": "rounded", "glow": 0.5}, ["SCR-list", "SCR-edit"]))

        base = f"/api/projects/{project}/design/components/CMP-button"
        self.assertEqual(self.http.put(base + "/draft", json={"version": 1, "values": {"shape": "oval"}}).status_code, 422)
        self.assertEqual(self.http.put(base + "/draft", json={"version": 9, "values": {"shape": "pill"}}).status_code, 409)
        drafted = self.http.put(base + "/draft", json={"version": 1, "values": {"shape": "pill"}}).json()
        self.assertEqual(next(c for c in drafted["components"] if c["id"] == "CMP-button")["draft"],
                         {"shape": "pill", "glow": 0.5})
        self.assertEqual(self.http.post(base + "/publish", json={"version": 1, "change_note": " "}).status_code, 422)
        published = self.http.post(base + "/publish", json={"version": 1, "change_note": "Softer look"}).json()
        button = next(c for c in published["components"] if c["id"] == "CMP-button")
        self.assertEqual((button["version"], button["values"]["shape"], button["draft"]), (2, "pill", None))
        self.assertEqual(button["history"][0]["diff"], [{"field": "shape", "label": "Shape", "from": "Rounded", "to": "Pill"}])
        screens = {s["id"]: s for s in published["screens"]}
        self.assertEqual({k: s["version"] for k, s in screens.items()}, {"SCR-list": 2, "SCR-edit": 2})
        self.assertEqual(screens["SCR-list"]["history"][0]["components"], {"CMP-button": 2, "CMP-table": 1})
        self.assertEqual(screens["SCR-list"]["history"][0]["renderer_version"], 1)

        table = f"/api/projects/{project}/design/components/CMP-table"
        self.http.put(table + "/draft", json={"version": 1, "values": {"density": "compact"}})
        discarded = self.http.post(table + "/discard", json={"version": 1}).json()
        self.assertIsNone(next(c for c in discarded["components"] if c["id"] == "CMP-table")["draft"])

        # A second renderer that only redraws SCR-edit bumps only SCR-edit; values stay.
        second = designs.publish_renderer("Claude", project, FILES, manifest(), "Move Save",
                                          layout_notes={"SCR-edit": "Save moved to the footer"})
        screens = {s["id"]: s for s in second["screens"]}
        self.assertEqual((second["renderer"]["version"], screens["SCR-list"]["version"], screens["SCR-edit"]["version"]), (2, 2, 3))
        self.assertEqual(screens["SCR-edit"]["history"][0]["renderer_version"], 2)
        self.assertEqual(next(c for c in second["components"] if c["id"] == "CMP-button")["values"]["shape"], "pill")

        # Dropping a screen and a component marks them removed; the page no longer lists them.
        third = designs.publish_renderer("Claude", project, FILES, manifest(
            components=[BUTTON], screens=[{"id": "SCR-edit", "name": "Edit", "uses": ["CMP-button"]}]), "Trim")
        self.assertEqual(([c["id"] for c in third["components"]], [s["id"] for s in third["screens"]]),
                         (["CMP-button"], ["SCR-edit"]))
        with self.assertRaisesRegex(Problem, "Include renderer.html"):
            designs.publish_renderer("Claude", project, {"other.html": FILES["renderer.html"]}, manifest(), "Missing entry")

        asset = third["renderer"]["url"]
        served = self.http.get(asset)
        self.assertEqual(served.status_code, 200)
        self.assertIn("sandbox allow-scripts", served.headers["content-security-policy"])
        activity = self.http.get(f"/api/projects/{project}/activity").json()
        self.assertTrue(any("Design · Button v2: Softer look" in row["name"] for row in activity["items"]))
