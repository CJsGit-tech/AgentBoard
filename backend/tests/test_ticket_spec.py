import os
import unittest
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import psycopg
from psycopg import sql
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api import app
from app.models import Ticket
from app.reviews import fields
from app.ticket_spec import done_when, type_label

STORY = """### 3. See my score and go again
`US-scoring-see-result` · **Must** · scoring

**Done when**
- The result shows the total score and its three parts.
- One action starts a new run from the beginning.

### 4. Know at once how good my hit was
`US-course-hit-feedback` · **Should**

**Done when**
- Every hit gives immediate feedback.
"""

E2E = {"id": "real-run", "text": "A real run ends on the result screen.", "proves": "the parts connect", "level": "e2e",
       "steps": [{"action": "click CMP-button", "then": "SCR-hud"}, {"action": "hook endRun()", "then": "SCR-result"}],
       "expect": "CMP-result-card is visible"}


def ticket(**values):
    return Ticket.model_validate(dict(name="Result screen", project="P", milestone="M", **values))


class TicketSpecRules(unittest.TestCase):
    def test_spec_fields_are_optional_for_older_tickets(self):
        self.assertEqual(ticket().outcome, "")
        self.assertIsNone(ticket().spec)

    def test_level_needs_something_to_prove(self):
        with self.assertRaisesRegex(ValidationError, "proves"):
            ticket(criteria=[{"id": "a", "text": "Shows the score.", "level": "unit"}])

    def test_one_end_to_end_test_per_ticket(self):
        ticket(criteria=[E2E])
        with self.assertRaisesRegex(ValidationError, "at most one end-to-end"):
            ticket(criteria=[E2E, {**E2E, "id": "second"}])

    def test_update_names_what_it_changes(self):
        with self.assertRaisesRegex(ValidationError, "spec.updates"):
            ticket(work_type="UPDATE")
        ticket(work_type="UPDATE", spec={"updates": {"target": "Design Profile", "after": "Canvas v2 is Live"}})

    def test_type_labels(self):
        self.assertEqual(type_label({"work_type": "BUILD", "execution_role": "FE"}), "FE")
        self.assertEqual(type_label({"work_type": "BUILD", "execution_role": "BE"}), "BE")
        self.assertEqual(type_label({"work_type": "BUILD"}), "Build")
        self.assertEqual(type_label({"work_type": "BUG", "execution_role": "FE"}), "Bug")
        self.assertEqual(type_label({"work_type": "UPDATE"}), "Update")

    def test_done_when_lines_come_from_the_story_only(self):
        found = done_when(["US-scoring-see-result", "US-missing"], STORY)
        self.assertEqual(found, {"US-scoring-see-result": [
            "The result shows the total score and its three parts.", "One action starts a new run from the beginning."]})

    def test_old_ticket_review_fields_do_not_change(self):
        old = {"name": "Result screen", "description": "", "documents": [], "tags": [], "work_type": "BUILD", "execution_role": "FE",
               "criteria": [{"id": "a", "text": "x", "evidence_required": False, "design": None}]}
        saved = ticket(work_type="BUILD", execution_role="FE", criteria=[{"id": "a", "text": "x"}]).model_dump()
        self.assertEqual(fields("tickets", old), fields("tickets", saved))

    def test_last_run_is_not_scope(self):
        base = ticket(criteria=[E2E]).model_dump()
        ran = ticket(criteria=[{**E2E, "last_run": {"status": "passed", "at": "2026-11-30T12:00:00Z"}}]).model_dump()
        self.assertEqual(fields("tickets", base), fields("tickets", ran))


class TicketSpecIntegration(unittest.TestCase):
    def setUp(self):
        self.dbname = "ab_test_" + uuid4().hex
        self.admin = psycopg.connect(host="db", dbname="postgres", user="agentboard",
                                     password=Path("/run/secrets/db_password").read_text().strip(), autocommit=True)
        self.addCleanup(self.admin.close)
        identifier = sql.Identifier(self.dbname)
        self.admin.execute(sql.SQL("CREATE DATABASE {}").format(identifier))
        self.addCleanup(self.admin.execute, sql.SQL("DROP DATABASE {}").format(identifier))
        self.enterContext(patch.dict(os.environ, AGENTBOARD_DATABASE=self.dbname))
        self.http = self.enterContext(TestClient(app, base_url="http://localhost", headers={"X-AgentBoard-UI": "1"}))

    def create(self, kind, **values):
        result = self.http.post(f"/api/{kind}", json=values)
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def test_spec_reads_story_lines_and_hides_evidence(self):
        project = self.create("projects", name="Ghost game")["id"]
        milestone = self.create("milestones", name="M1", project=project)["id"]
        self.create("documents", name="Tag Catalog", project=project,
                    content="## scoring\nLabel: Scoring\nMeaning: Score\nState: Active")
        self.create("documents", name="User Experiences", project=project, document_type="user-story",
                    content=STORY, tags=["scoring"])
        role = self.create("roles", name="Frontend Programmer", project=project)["id"]
        made = self.create("tickets", name="Result screen", project=project, milestone=milestone, role=role,
                           work_type="BUILD", execution_role="FE", tags=["scoring"],
                           outcome="After a run, the player sees the score and can go again.",
                           check=["Play a run.", "The result shows the score."], run="npm run check FPS-07",
                           spec={"serves": ["US-scoring-see-result"],
                                 "design": {"canvas": 2, "screen": "SCR-result", "parts": ["CMP-result-card"]},
                                 "out_of_scope": ["personal best"]},
                           criteria=[{**E2E, "evidence_required": True}])
        spec = self.http.get(f"/api/tickets/{made['id']}/spec").json()
        self.assertEqual(spec["type"], "FE")
        self.assertEqual(spec["owner"], "Frontend Programmer")
        self.assertEqual(spec["run"], "npm run check FPS-07")
        self.assertEqual(spec["done_when"]["US-scoring-see-result"][1], "One action starts a new run from the beginning.")
        self.assertEqual(spec["criteria"][0]["steps"][1], {"action": "hook endRun()", "then": "SCR-result"})
        self.assertNotIn("evidence", spec["criteria"][0])
        self.assertNotIn("stale", spec)
