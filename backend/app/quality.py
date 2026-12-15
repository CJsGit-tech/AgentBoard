"""Project-scoped, revision guarded checklist snapshots shared by UI and MCP."""
from copy import deepcopy
from datetime import datetime, timezone
from uuid import uuid4

from psycopg.types.json import Jsonb
from pydantic import BaseModel, ConfigDict, Field
from typing import Literal

from .db import connect
from .models import Name
from .store import Problem


class Check(BaseModel):
    model_config = ConfigDict(extra="forbid")
    feature: Name
    name: Name
    expect: Name
    mode: Literal["Agent", "Human", "Both"]
    prerequisite: str = Field(default="", max_length=500)


def initial():
    return {"templates": [{"id": "default", "name": "Core checks", "items": [
        dict(feature="Core journey", name="Open the product", expect="The main view loads without errors",
             prerequisite="Target build installed", mode="Agent"),
        dict(feature="Core journey", name="Complete the primary task", expect="The expected change survives reopening",
             prerequisite="Disposable test data available", mode="Both")
    ]}], "runs": []}


def uid():
    return uuid4().hex[:12]


def require(condition, message):
    if not condition:
        raise Problem(422, message)


def label(action, name):
    value = action.get(name)
    require(isinstance(value, str) and 0 < len(value.strip()) <= 500, f"Enter a valid {name}.")
    return value.strip()


def find(rows, key):
    for row in rows:
        if row["id"] == key:
            return row
    raise Problem(404, "Unknown checklist, template or check.")


def verified(run):
    return not run.get("impact") and bool(run["items"]) and all(
        item["ready"] and all(item[side] in ("Pass", "N/A") for side in ("agent", "human"))
        for item in run["items"]
    )


def make_check(spec):
    ready = not spec["prerequisite"].strip()
    return dict(spec, id=uid(), ready=ready,
                agent="N/A" if spec["mode"] == "Human" else "Pending",
                human="N/A" if spec["mode"] == "Agent" else "Pending",
                agentNote="", humanNote="")


def apply(data, a, actor, *, human=False):
    op = a.get("type")
    runs = data["runs"]
    templates = data["templates"]
    if not human and op not in ("check", "impact"):
        raise Problem(403, "Requires a human in Review.")
    if op == "template":
        items = a.get("items")
        require(isinstance(items, list) and 1 <= len(items) <= 300, "Add 1–300 checks.")
        try:
            checks = [Check.model_validate(i).model_dump() for i in items]
        except ValueError as err:
            raise Problem(422, "Each check needs a feature, action, expected result and verifier.") from err
        name = label(a, "name")
        require(not any(t["name"].casefold() == name.casefold() for t in templates), "Use a new template name.")
        templates.append(dict(id=uid(), name=name, items=checks))
        return
    if op == "start":
        template = find(templates, a.get("template"))
        kind = a.get("kind")
        require(kind in ("Feature", "Release"), "Choose a run type.")
        links = a.get("links", [])
        require(isinstance(links, list) and all(isinstance(i, str) for i in links)
                and len(set(links)) == len(links), "Invalid feature selection.")
        require((kind == "Release") == bool(links), "Select the feature runs for this release.")
        version = label(a, "version")
        for key in links:
            feature = find(runs, key)
            require(feature["kind"] == "Feature" and feature["version"] == version,
                    "Link feature runs for this version.")
        checks = deepcopy(template["items"])
        if kind == "Release":
            checks.append(dict(feature="Release", name="Compare approved design and current build",
                               expect="Visual style, controls and plugin interactions match the approved design",
                               prerequisite="Approved reference and candidate build available", mode="Both"))
        runs.insert(0, dict(id=uid(), kind=kind, version=version, time=label(a, "time"),
                            name=template["name"], links=links, approved=None, impact=None,
                            items=[make_check(i) for i in checks], history=[], rollback=""))
        return

    run = find(runs, a.get("run"))
    require(not run["approved"] and not any(r["approved"] and run["id"] in r["links"] for r in runs),
            "This approved snapshot is locked. Start a new run.")
    note = a.get("note", "")
    require(isinstance(note, str) and len(note) <= 4000, "Limit notes to 4,000 characters.")
    now = datetime.now(timezone.utc).isoformat()
    event = {"actor": actor, "at": now, "type": op, "note": note}
    if op == "approve":
        require(run["kind"] == "Release" and run["links"] and verified(run)
                and all(verified(find(runs, key)) for key in run["links"]),
                "Finish all release and feature checks first.")
        run["approved"] = now
    elif op == "rollback":
        require(run["kind"] == "Release", "Select a release.")
        run["rollback"] = note
    elif op in ("impact", "confirm"):
        keys = a.get("items")
        require(isinstance(keys, list) and keys and all(isinstance(k,str) for k in keys)
                and set(keys) <= {i["id"] for i in run["items"]}, "Select affected checks.")
        event["items"] = keys
        if op == "impact":
            require(note.strip() and not run["impact"], "Provide a reason or resolve the pending impact review.")
            run["impact"] = {"items": keys, "note": note}
        else:
            require(run["impact"], "No pending review.")
            for item in run["items"]:
                if item["id"] in keys:
                    for side in ("agent", "human"):
                        if item[side] == "Pass":
                            item[side] = "Recheck"
            run["impact"] = None
    elif op in ("preflight", "retry"):
        ready = a.get("ready")
        require(isinstance(ready, list) and all(isinstance(k,str) for k in ready), "Invalid prerequisites.")
        event["ready"] = ready
        event["items"] = []
        for item in run["items"]:
            if op != "retry" and not item["prerequisite"].strip():
                continue
            if op == "retry" and "Skipped" not in (item["agent"], item["human"]):
                continue
            event["items"].append(item["id"])
            item["ready"] = not item["prerequisite"].strip() or item["prerequisite"] in ready
            for side in ("agent", "human"):
                if item[side] in ("Pending", "Recheck", "Skipped"):
                    item[side] = "Pending" if item["ready"] else "Skipped"
                    item[side+"Note"] = "" if item["ready"] else item["prerequisite"]
    elif op == "check":
        item = find(run["items"], a.get("item"))
        side = "human" if human else "agent"
        status = a.get("status")
        require(item["ready"] and item[side] not in ("N/A", "Skipped"), "Check prerequisites and assignment first.")
        require(status in ("Pass", "Fail", "Skipped"), "Unknown result.")
        require(note.strip() or (human and status == "Pass"), "Add feedback, evidence or a skip reason.")
        item[side], item[side+"Note"] = status, note
        event.update(item=item["id"], side=side, status=status)
    else:
        raise Problem(422, "Unknown action.")
    run["history"].append(event)


def workspace(project, revision=None, action=None, *, actor="Human", human=False):
    with connect() as conn:
        record = conn.execute("SELECT id FROM records WHERE id=%s AND kind='projects' AND NOT deleted FOR UPDATE",
                              (project,)).fetchone()
        if not record:
            raise Problem(404, "Project unavailable.")
        row = conn.execute("SELECT revision,data FROM qa_workspaces WHERE project=%s", (project,)).fetchone()
        current, data = (row["revision"], row["data"]) if row else (0, initial())
        if action is not None:
            if revision != current:
                raise Problem(409, "The checklist changed. Refresh and review before retrying.")
            apply(data, action, actor, human=human)
            current += 1
            conn.execute("""INSERT INTO qa_workspaces(project,revision,data) VALUES (%s,%s,%s)
                ON CONFLICT(project) DO UPDATE SET revision=EXCLUDED.revision, data=EXCLUDED.data""",
                         (project, current, Jsonb(data)))
            conn.execute("""INSERT INTO activity(project,actor,action,kind,record,name,changes)
                           VALUES (%s,%s,'Updated','projects',%s,%s,%s)""",
                         (project,actor,project,"QA · "+action["type"],Jsonb([["QA revision",current-1,current]])))
        return dict(data, revision=current)
