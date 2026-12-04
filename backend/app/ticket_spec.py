"""The slim ticket spec agents build and test from: no whole documents, only what the ticket points at."""
from .db import connect
from .store import get_row, public

TYPE_LABELS = {"BUG": "Bug", "UPDATE": "Update"}


def type_label(ticket: dict) -> str:
    """FE, BE, Bug or Update; older Build tickets without an execution role read as Build."""
    if ticket.get("work_type") in TYPE_LABELS:
        return TYPE_LABELS[ticket["work_type"]]
    if ticket.get("work_type") == "BUILD":
        return ticket.get("execution_role") or "Build"
    return "Unclassified"


def done_when(stories: list[str], content: str) -> dict[str, list[str]]:
    """Pull each story's 'Done when' bullets out of a User Experiences document."""
    found, lines = {}, content.splitlines()
    for story in stories:
        start = next((i for i, line in enumerate(lines) if f"`{story}`" in line), None)
        if start is None:
            continue
        bullets, inside = [], False
        for line in lines[start + 1:]:
            if line.startswith("#"):
                break
            if line.strip().lower().startswith("**done when"):
                inside = True
                continue
            if inside and line.startswith("- "):
                bullets.append(line[2:].strip())
            elif inside and bullets and line.strip():
                break
        found[story] = bullets
    return found


def _strip(criterion: dict) -> dict:
    keep = ("id", "text", "proves", "level", "verification_method", "start", "steps", "expect", "test", "last_run")
    return {key: criterion[key] for key in keep if criterion.get(key) not in (None, "", [], {})}


def ticket_spec(key: str) -> dict:
    with connect() as conn:
        ticket = public(get_row(conn, "tickets", key))
        project = ticket["project"]
        role = conn.execute("SELECT data->>'name' AS name FROM records WHERE id=%s AND kind='roles' AND NOT deleted",
                            (ticket.get("role") or "",)).fetchone()
        spec = dict(ticket.get("spec") or {})
        serves = spec.get("serves") or []
        stories = {}
        if serves:
            for row in conn.execute("""SELECT data->>'content' AS content FROM records WHERE kind='documents'
                    AND project=%s AND NOT deleted AND data->>'document_type'='user-story'""", (project,)):
                stories.update({k: v for k, v in done_when(serves, row["content"] or "").items() if k not in stories})
        live = conn.execute("SELECT MAX(version) AS v FROM design_versions WHERE project=%s", (project,)).fetchone()["v"]

    result = {
        "ticket": ticket["id"], "name": ticket["name"], "status": ticket.get("status"),
        "type": type_label(ticket),
        "owner": role["name"] if role else (ticket.get("execution_role") or ""),
        "outcome": ticket.get("outcome", ""), "check": ticket.get("check", []), "run": ticket.get("run", ""),
        **{k: v for k, v in spec.items() if v not in (None, "", [], {})},
        "criteria": [_strip(c) for c in ticket.get("criteria", [])],
        "revision": ticket["revision"], "record_path": ticket["record_path"],
    }
    if serves:
        result["done_when"] = {story: stories.get(story, []) for story in serves}
    pinned = (spec.get("design") or {}).get("canvas")
    if pinned and live and pinned < live:
        result["stale"] = f"Pinned to Canvas v{pinned}, but v{live} is Live. Check the design before building."
    if ticket.get("description"):
        result["description"] = ticket["description"]
    return result

