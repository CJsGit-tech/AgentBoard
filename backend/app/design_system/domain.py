"""Design system rules, free of storage and transport.

A project's design has two parts kept apart:
- the renderer: code the agent builds, describing components, their switchable fields and screen layouts;
- the values: the current setting of every field, held by AgentBoard and changed without a rebuild.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, ValidationError, model_validator

PROTOCOL = 1
ComponentId = Annotated[str, StringConstraints(pattern=r"^CMP-[a-z0-9][a-z0-9-]{0,62}$")]
ScreenId = Annotated[str, StringConstraints(pattern=r"^SCR-[a-z0-9][a-z0-9-]{0,62}$")]
FieldName = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]{0,31}$")]
Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Note = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Value = str | int | float


class DesignRuleError(ValueError):
    """A request breaks a design rule. The message is safe to show to people and agents."""


class Range(BaseModel):
    model_config = ConfigDict(extra="forbid")
    min: float
    max: float
    step: float = Field(gt=0)

    @model_validator(mode="after")
    def ordered(self):
        if self.min >= self.max:
            raise ValueError("A range needs min below max.")
        return self


class FieldSpec(BaseModel):
    """One switch on a component: pick one option, or a number in a range."""
    model_config = ConfigDict(extra="forbid")
    label: Label
    options: list[tuple[Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.-]{1,40}$")], Label]] | None = Field(
        default=None, min_length=2, max_length=12)
    range: Range | None = None
    default: Value

    @model_validator(mode="after")
    def one_kind(self):
        if (self.options is None) == (self.range is None):
            raise ValueError("A field has either options or a range.")
        if self.options is not None and len({value for value, _ in self.options}) != len(self.options):
            raise ValueError("Option values must be unique.")
        if not accepts(self, self.default):
            raise ValueError("The default must be one of the field's values.")
        return self


class ComponentSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: ComponentId
    name: Label
    job: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
    fields: dict[FieldName, FieldSpec] = Field(min_length=1, max_length=12)


class ScreenSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: ScreenId
    name: Label
    stories: list[Annotated[str, StringConstraints(min_length=1, max_length=120)]] = Field(default_factory=list, max_length=20)
    states: list[Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9-]{0,39}$")]] = Field(
        default_factory=lambda: ["default"], min_length=1, max_length=12)
    uses: list[ComponentId] = Field(min_length=1, max_length=40)


class Manifest(BaseModel):
    """What the agent sends with a renderer: components with defaults, and screen layouts."""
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
    try:
        return Manifest.model_validate(data)
    except ValidationError as err:
        raise DesignRuleError("Invalid renderer manifest: " + "; ".join(
            f"{'.'.join(map(str, e['loc']))}: {e['msg']}" for e in err.errors())) from err


def accepts(spec: FieldSpec, value) -> bool:
    if spec.options is not None:
        return isinstance(value, str) and value in {v for v, _ in spec.options}
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        return False
    r = spec.range
    if value < r.min - 1e-9 or value > r.max + 1e-9:
        return False
    steps = (value - r.min) / r.step
    return abs(steps - round(steps)) < 1e-6


def label_of(spec: FieldSpec, value) -> str:
    if spec.options is not None:
        return next((text for v, text in spec.options if v == value), str(value))
    return f"{value:g}" if isinstance(value, float) else str(value)


def check_values(component_id: str, fields: dict[str, FieldSpec], values: dict) -> dict:
    """Validate a partial set of values against a component's fields."""
    if not isinstance(values, dict) or not values:
        raise DesignRuleError("Send at least one field value.")
    unknown = [name for name in values if name not in fields]
    if unknown:
        raise DesignRuleError(f"{component_id} has no field {', '.join(unknown)}.")
    for name, value in values.items():
        if not accepts(fields[name], value):
            raise DesignRuleError(f"{component_id}.{name} does not accept {value!r}.")
    return dict(values)


def diff(fields: dict[str, FieldSpec], before: dict, after: dict) -> list[dict]:
    """Readable changes between two value sets, in field order."""
    out = []
    for name, spec in fields.items():
        if name in after and before.get(name) != after[name]:
            out.append({"field": name, "label": spec.label,
                        "from": None if name not in before else label_of(spec, before[name]),
                        "to": label_of(spec, after[name])})
    return out


@dataclass
class ComponentState:
    """A component in a board. version = its version in the last saved board (0 = never saved)."""
    id: str
    name: str
    job: str
    fields: dict[str, FieldSpec]
    version: int
    values: dict
    removed: bool = False

    def identity(self):
        return (self.name, self.job, [(k, v.model_dump()) for k, v in self.fields.items()], self.values)


@dataclass
class ScreenState:
    id: str
    name: str
    stories: list[str]
    states: list[str]
    uses: list[str]
    version: int
    removed: bool = False

    def identity(self):
        return (self.name, self.stories, self.states, self.uses)


@dataclass
class Board:
    """One board: the working Draft, or a saved version."""
    renderer_version: int | None
    components: dict[str, ComponentState]
    screens: dict[str, ScreenState]


def snapshot(board: Board) -> dict:
    return {
        "renderer_version": board.renderer_version,
        "components": [{"id": c.id, "name": c.name, "job": c.job, "version": c.version,
                        "fields": [{"name": k, "spec": v.model_dump()} for k, v in c.fields.items()],
                        "values": c.values} for c in board.components.values()],
        "screens": [{"id": s.id, "name": s.name, "stories": s.stories, "states": s.states, "uses": s.uses,
                     "version": s.version} for s in board.screens.values()],
    }


def board_from(snap: dict) -> Board:
    return Board(
        snap["renderer_version"],
        {c["id"]: ComponentState(c["id"], c["name"], c["job"],
                                 {f["name"]: FieldSpec.model_validate(f["spec"]) for f in c["fields"]},
                                 c["version"], c["values"]) for c in snap["components"]},
        {s["id"]: ScreenState(s["id"], s["name"], s["stories"], s["states"], s["uses"], s["version"])
         for s in snap["screens"]})


def apply_renderer(manifest: Manifest, draft: Board, replacements: dict[str, dict]) -> Board:
    """Put a new renderer into the Draft. Existing values are kept wherever the new fields still accept them.

    A value the new fields reject needs an explicit replacement from the agent; nothing is silently reset.
    """
    for component_id in replacements:
        if component_id not in {c.id for c in manifest.components}:
            raise DesignRuleError(f"A replacement names {component_id}, which is not in the manifest.")
    components = {}
    for spec in manifest.components:
        old = draft.components.get(spec.id)
        given = replacements.get(spec.id, {})
        if given:
            check_values(spec.id, spec.fields, given)
        values, rejected = {}, []
        for name, f in spec.fields.items():
            if name in given:
                values[name] = given[name]
            elif old and name in old.values and accepts(f, old.values[name]):
                values[name] = old.values[name]
            elif old and name in old.values:
                rejected.append(name)
            else:
                values[name] = f.default
        if rejected:
            raise DesignRuleError(
                f"{spec.id}: the new renderer no longer accepts the current value of "
                f"{', '.join(rejected)}. Send a replacement value for each.")
        components[spec.id] = ComponentState(spec.id, spec.name, spec.job, spec.fields,
                                             old.version if old else 0, values)
    screens = {}
    for spec in manifest.screens:
        old = draft.screens.get(spec.id)
        screens[spec.id] = ScreenState(spec.id, spec.name, list(spec.stories), list(spec.states), list(spec.uses),
                                       old.version if old else 0)
    return Board(draft.renderer_version, components, screens)


def set_values(board: Board, component_id: str, values: dict) -> dict:
    component = board.components.get(component_id)
    if component is None:
        raise DesignRuleError(f"Could not find component {component_id} in the Draft.")
    check_values(component.id, component.fields, values)
    return {**component.values, **values}


@dataclass
class ComponentBump:
    id: str
    version: int
    values: dict
    diff: list[dict]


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
    """What saving the Draft as a new version changes. Each changed component and affected screen moves up one version."""
    if draft.renderer_version is None or not draft.screens:
        raise DesignRuleError("The Draft has no renderer yet. Publish one before saving a version.")
    live = live or Board(None, {}, {})
    components, bumps = {}, []
    for cid, c in draft.components.items():
        before = live.components.get(cid)
        version = before.version if before else 0
        if before is None or c.identity() != before.identity():
            version += 1
            bumps.append(ComponentBump(cid, version, dict(c.values),
                                       diff(c.fields, before.values if before else {}, c.values)))
        components[cid] = ComponentState(c.id, c.name, c.job, c.fields, version, dict(c.values))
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
        screens[sid] = ScreenState(s.id, s.name, s.stories, s.states, s.uses, version)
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
        elif b.diff:
            lines.append(f"{name}: " + ", ".join(f"{d['label']} {d['from']} → {d['to']}" for d in b.diff))
        else:
            lines.append(f"{name}: fields changed")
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
