"""Design system rules, free of storage and transport.

The renderer is code the agent builds: it draws every component and screen. AgentBoard records which components
and screens exist, which screens use which components, and their versions. A component's look lives in the code;
people change it by giving its ID to Claude or Codex, which edit the code and upload a new renderer into the Draft.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, model_validator

PROTOCOL = 1
ComponentId = Annotated[str, StringConstraints(pattern=r"^CMP-[a-z0-9][a-z0-9-]{0,62}$")]
ScreenId = Annotated[str, StringConstraints(pattern=r"^SCR-[a-z0-9][a-z0-9-]{0,62}$")]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class DesignRuleError(ValueError):
    """A request breaks a design rule. The message is safe to show to people and agents."""


class ComponentSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: ComponentId
    name: Label
    job: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
    category: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)] = "General"


class ScreenSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: ScreenId
    name: Label
    stories: list[Annotated[str, StringConstraints(min_length=1, max_length=120)]] = Field(default_factory=list, max_length=20)
    states: list[Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")]] = Field(
        default_factory=lambda: ["default"], min_length=1, max_length=12)
    uses: list[ComponentId] = Field(min_length=1, max_length=40)
    kind: Literal["Layout", "Form", "Drawer", "Modal", "Overlay"] = "Layout"
    width: int = Field(default=1280, ge=240, le=3840)
    height: int = Field(default=800, ge=240, le=4000)


class Manifest(BaseModel):
    """What the agent sends with a renderer: its components and screen layouts."""
    model_config = ConfigDict(extra="forbid")
    protocol: Literal[1] = PROTOCOL
    entry: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.html$")] = "renderer.html"
    components: list[ComponentSpec] = Field(min_length=1, max_length=80)
    screens: list[ScreenSpec] = Field(min_length=1, max_length=80)

    @model_validator(mode="after")
    def consistent(self):
        ids = [c.id for c in self.components]
        if len(set(ids)) != len(ids):
            raise ValueError("Each component ID appears once.")
        screens = [s.id for s in self.screens]
        if len(set(screens)) != len(screens):
            raise ValueError("Each screen ID appears once.")
        known = set(ids)
        for screen in self.screens:
            if len(set(screen.uses)) != len(screen.uses) or len(set(screen.states)) != len(screen.states):
                raise ValueError(f"{screen.id} lists a component or state twice.")
            missing = [c for c in screen.uses if c not in known]
            if missing:
                raise ValueError(f"{screen.id} uses unknown components: {', '.join(missing)}.")
        return self


def parse_manifest(data) -> Manifest:
    if isinstance(data, dict) and any(isinstance(c, dict) and "fields" in c for c in data.get("components") or []):
        raise DesignRuleError("Components have no switches: remove \"fields\" from the manifest and draw each "
                              "component's look in the renderer code.")
    try:
        return Manifest.model_validate(data)
    except ValidationError as err:
        raise DesignRuleError("Invalid renderer manifest: " + "; ".join(
            f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in err.errors())) from err


@dataclass
class ComponentState:
    """A component in a board. version = its version in the last saved board (0 = never saved)."""
    id: str
    name: str
    job: str
    version: int
    removed: bool = False
    category: str = "General"

    def identity(self):
        return (self.name, self.job, self.category)


@dataclass
class ScreenState:
    id: str
    name: str
    stories: list[str]
    states: list[str]
    uses: list[str]
    version: int
    removed: bool = False
    kind: str = "Layout"
    width: int = 1280
    height: int = 800

    def identity(self):
        return (self.name, self.stories, self.states, self.uses, self.kind, self.width, self.height)


@dataclass
class Board:
    """One board: the working Draft, or a saved version."""
    renderer_version: int | None
    components: dict[str, ComponentState]
    screens: dict[str, ScreenState]


def snapshot(board: Board) -> dict:
    return {
        "renderer_version": board.renderer_version,
        "components": [{"id": c.id, "name": c.name, "job": c.job, "version": c.version, "category": c.category}
                       for c in board.components.values()],
        "screens": [{"id": s.id, "name": s.name, "stories": s.stories, "states": s.states, "uses": s.uses,
                     "version": s.version, "kind": s.kind, "width": s.width, "height": s.height}
                    for s in board.screens.values()],
    }


def board_from(snap: dict) -> Board:
    return Board(
        snap["renderer_version"],
        # Versions saved before switches were removed still carry "fields" and "values"; they are ignored.
        {c["id"]: ComponentState(c["id"], c["name"], c["job"], c["version"], category=c.get("category", "General"))
         for c in snap["components"]},
        {s["id"]: ScreenState(s["id"], s["name"], s["stories"], s["states"], s["uses"], s["version"],
                              kind=s.get("kind", "Layout"), width=s.get("width", 1280), height=s.get("height", 800))
         for s in snap["screens"]})


def apply_renderer(manifest: Manifest, draft: Board) -> Board:
    """Put a new renderer into the Draft. Components and screens keep their versions; saving moves them up."""
    components = {}
    for spec in manifest.components:
        old = draft.components.get(spec.id)
        components[spec.id] = ComponentState(spec.id, spec.name, spec.job, old.version if old else 0, category=spec.category)
    screens = {}
    for spec in manifest.screens:
        old = draft.screens.get(spec.id)
        screens[spec.id] = ScreenState(spec.id, spec.name, list(spec.stories), list(spec.states), list(spec.uses),
                                       old.version if old else 0, kind=spec.kind, width=spec.width, height=spec.height)
    return Board(draft.renderer_version, components, screens)


@dataclass
class ComponentBump:
    id: str
    version: int


@dataclass
class ScreenBump:
    id: str
    version: int
    reasons: list[str]


@dataclass
class SavePlan:
    board: Board
    component_bumps: list[ComponentBump]
    screen_bumps: list[ScreenBump]
    removed_components: list[str]
    removed_screens: list[str]

    @property
    def empty(self):
        return not (self.component_bumps or self.screen_bumps or self.removed_components or self.removed_screens)


def plan_save(draft: Board, live: Board | None, screen_notes: dict[str, str]) -> SavePlan:
    """What saving the Draft as a new version changes. Each changed component and affected screen moves up one version.

    Notes are keyed by ID: a SCR- note says a screen's drawing changed; a CMP- note says a component's code changed.
    A component's look lives in the code, so the agent that changed it names it with a CMP- note."""
    if draft.renderer_version is None or not draft.screens:
        raise DesignRuleError("The Draft has no renderer yet. Publish one before saving a version.")
    live = live or Board(None, {}, {})
    components, bumps = {}, []
    for cid, c in draft.components.items():
        before = live.components.get(cid)
        version = before.version if before else 0
        if before is None or c.identity() != before.identity() or cid in screen_notes:
            version += 1
            bumps.append(ComponentBump(cid, version))
        components[cid] = ComponentState(c.id, c.name, c.job, version, category=c.category)
    bumped = {b.id for b in bumps}
    screens, screen_bumps = {}, []
    for sid, s in draft.screens.items():
        before = live.screens.get(sid)
        reasons = []
        if before is None:
            reasons.append(screen_notes.get(sid) or "New screen")
        else:
            if sid in screen_notes:
                reasons.append(screen_notes[sid])
            elif s.identity() != before.identity():
                reasons.append("Layout changed")
            for cid in s.uses:
                if cid in bumped:
                    old = live.components.get(cid)
                    reasons.append(f"{components[cid].name} v{old.version} → v{components[cid].version}" if old
                                   else f"Added {components[cid].name}")
        version = (before.version if before else 0) + (1 if reasons else 0)
        screens[sid] = ScreenState(s.id, s.name, s.stories, s.states, s.uses, version, kind=s.kind, width=s.width, height=s.height)
        if reasons:
            screen_bumps.append(ScreenBump(sid, version, reasons))
    plan = SavePlan(Board(draft.renderer_version, components, screens), bumps, screen_bumps,
                    [cid for cid in live.components if cid not in draft.components],
                    [sid for sid in live.screens if sid not in draft.screens])
    return plan


def draft_changes(draft: Board, live: Board | None, screen_notes: dict[str, str]) -> list[str]:
    """Readable list of what the Draft would change if saved now."""
    if draft.renderer_version is None:
        return []
    try:
        plan = plan_save(draft, live, screen_notes)
    except DesignRuleError:
        return []
    lines = []
    for b in plan.component_bumps:
        name = plan.board.components[b.id].name
        before = live.components.get(b.id) if live else None
        if before is None:
            lines.append(f"New component: {name}")
        else:
            now = plan.board.components[b.id]
            parts = [screen_notes[b.id]] if b.id in screen_notes else []
            if now.category != before.category:
                parts.append(f"category {before.category} → {now.category}")
            if (now.name, now.job) != (before.name, before.job):
                parts.append("name or job changed")
            lines.append(f"{name}: " + ", ".join(parts or ["updated"]))
    for sid in plan.removed_components:
        lines.append(f"Removed component: {live.components[sid].name}")
    for b in plan.screen_bumps:
        before = live.screens.get(b.id) if live else None
        if before is None:
            lines.append(f"New screen: {plan.board.screens[b.id].name}")
        elif b.id in screen_notes or b.reasons[0] == "Layout changed":
            lines.append(f"{plan.board.screens[b.id].name}: {b.reasons[0]}")
    for sid in plan.removed_screens:
        lines.append(f"Removed screen: {live.screens[sid].name}")
    if live and draft.renderer_version != live.renderer_version and not lines:
        lines.append("New renderer code")
    return lines


def check_save_text(name: str, note: str) -> tuple[str, str]:
    name, note = (name or "").strip(), (note or "").strip()
    if not name or not note:
        raise DesignRuleError("Give the version a short name and a one-line reason.")
    if len(name) > 80 or len(note) > 500:
        raise DesignRuleError("Keep the name under 80 characters and the reason to one line.")
    return name, note
