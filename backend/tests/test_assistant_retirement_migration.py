import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient
from psycopg import sql
from psycopg.types.json import Jsonb

from app.api import app
from app.db import MIGRATIONS, connect, migrate


class AssistantRetirementMigration(unittest.TestCase):
    def test_existing_board_history_survives_assistant_data_removal(self):
        database = "ab_test_" + uuid4().hex
        admin = psycopg.connect(host="db", dbname="postgres", user="agentboard",
                                password=Path("/run/secrets/db_password").read_text().strip(),
                                autocommit=True)
        self.addCleanup(admin.close)
        identifier = sql.Identifier(database)
        admin.execute(sql.SQL("CREATE DATABASE {}").format(identifier))
        self.addCleanup(admin.execute, sql.SQL("DROP DATABASE {}").format(identifier))
        self.enterContext(patch.dict(os.environ, AGENTBOARD_DATABASE=database))

        with TemporaryDirectory() as directory:
            legacy_migrations = Path(directory)
            for migration in MIGRATIONS.glob("*.sql"):
                if migration.name < "022_drop_assistant.sql":
                    (legacy_migrations / migration.name).write_bytes(migration.read_bytes())
            with patch("app.db.MIGRATIONS", legacy_migrations):
                migrate()

        conversation_id, run_id, request_id = uuid4(), uuid4(), uuid4()
        rows = [
            ("P-1", "projects", "P-1", {"name": "Existing project"}),
            ("D-1", "documents", "P-1", {"name": "Evidence", "project": "P-1", "content": "Verified ticket proof"}),
            ("AB-1", "tickets", "P-1", {"name": "Existing ticket", "project": "P-1", "output_documents": ["D-1"]}),
            ("RUN-1", "runs", "P-1", {"name": "Completed delivery", "project": "P-1", "ticket": "AB-1",
                                       "agent": "InApp Assistant", "status": "Completed", "mode": "Read only"}),
            ("RUN-2", "runs", "P-1", {"name": "Ordinary run", "project": "P-1", "ticket": "AB-1",
                                       "agent": "Codex", "status": "Completed", "mode": "Read only"}),
        ]
        with connect() as conn:
            for key, kind, project, data in rows:
                conn.execute("INSERT INTO records(id,kind,project,data) VALUES (%s,%s,%s,%s)",
                             (key, kind, project, Jsonb(data)))
            conn.execute("INSERT INTO assistant_conversations(id,project,title) VALUES (%s,'P-1','Private chat')",
                         (conversation_id,))
            conn.execute("""INSERT INTO assistant_runs(id,conversation_id,project,request_id,request_digest,
                            board_run_id,ticket_id,model,mode,status,message,evidence_document_id)
                            VALUES (%s,%s,'P-1',%s,'fixture','RUN-1','AB-1','fixture','Read only',
                                    'Completed','Private prompt','D-1')""", (run_id, conversation_id, request_id))
            conn.execute("""INSERT INTO assistant_messages(id,conversation_id,run_id,role,content)
                            VALUES (%s,%s,%s,'user','Private message')""", (uuid4(), conversation_id, run_id))
            before = conn.execute("SELECT id,kind,project,data,revision FROM records ORDER BY id").fetchall()

        with TestClient(app, base_url="http://localhost", headers={"X-AgentBoard-UI": "1"}) as client:
            with connect() as conn:
                self.assertFalse(conn.execute("""
                    SELECT tablename FROM pg_tables WHERE schemaname='public' AND starts_with(tablename, 'assistant_')
                """).fetchall())
                self.assertEqual(conn.execute("SELECT id,kind,project,data,revision FROM records ORDER BY id").fetchall(),
                                 before)
            workspace = client.get("/api/workspace?project=P-1").json()
            self.assertEqual(workspace["tickets"][0]["output_documents"], ["D-1"])
            self.assertEqual(workspace["documents"][0]["content"], "Verified ticket proof")
            self.assertEqual({run["id"] for run in workspace["runs"]}, {"RUN-1", "RUN-2"})
            self.assertNotIn("assistant_run_id", workspace["runs"][0])
            routes = client.get("/openapi.json").json()["paths"]
            self.assertFalse(any(path.startswith("/api/assistant/") for path in routes))
            self.assertIn(client.get("/api/assistant/config").status_code, (404, 405))

            result = client.patch("/api/runs/RUN-1", json={"revision": 1, "changes": {"note": "Historical note"}})
            self.assertEqual(result.status_code, 200, result.text)
            self.assertEqual(result.json()["agent"], "InApp Assistant")
            self.assertEqual(client.post("/api/runs", json={
                "name": "New retired run", "project": "P-1", "agent": "InApp Assistant",
                "status": "Queued", "mode": "Read only",
            }).status_code, 422)
