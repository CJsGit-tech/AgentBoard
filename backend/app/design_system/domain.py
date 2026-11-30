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
    id: str
    name: str
    job: str
    fields: dict[str, FieldSpec]
    version: int
    values: dict
    draft: dict | None = None
    removed: bool = False


@dataclass
class ScreenState:
    id: str
    name: str
    stories: list[str]
    states: list[str]
    uses: list[str]
    version: int
    removed: bool = False


@dataclass
class ComponentBump:
    id: str
    version: int
    values: dict
    diff: list[dict]
    note: str


@dataclass
class ScreenBump:
    id: str
    version: int
    note: str


@dataclass
class RendererPlan:
    """What publishing a renderer changes, computed before anything is stored."""
    components: dict[str, ComponentState] = field(default_factory=dict)
    screens: dict[str, ScreenState] = field(default_factory=dict)
    component_bumps: list[ComponentBump] = field(default_factory=list)
    screen_bumps: list[ScreenBump] = field(default_factory=list)
    removed_components: list[str] = field(default_factory=list)
    removed_screens: list[str] = field(default_factory=list)


def plan_renderer(manifest: Manifest, renderer_version: int, current_components: dict[str, ComponentState],
                  current_screens: dict[str, ScreenState], layout_notes: dict[str, str],
                  replacements: dict[str, dict]) -> RendererPlan:
    """Apply a new renderer manifest to the current design.

    Existing values are kept wherever the new fields still accept them. A value the new fields reject
    needs an explicit replacement from the agent; nothing is silently reset.
    """
    plan = RendererPlan()
    for screen_id in layout_notes:
        if screen_id not in {s.id for s in manifest.screens}:
            raise DesignRuleError(f"A layout note names {screen_id}, which is not in the manifest.")
    for component_id in replacements:
        if component_id not in {c.id for c in manifest.components}:
            raise DesignRuleError(f"A replacement names {component_id}, which is not in the manifest.")
    for spec in manifest.components:
        old = current_components.get(spec.id)
        given = replacements.get(spec.id, {})
        if given:
            check_values(spec.id, spec.fields, given)
        if old is None or old.removed:
            values = {name: given.get(name, f.default) for name, f in spec.fields.items()}
            version = (old.version + 1) if old else 1
            state = ComponentState(spec.id, spec.name, spec.job, spec.fields, version, values)
            plan.component_bumps.append(ComponentBump(spec.id, version, values, [],
                                                      f"Added in renderer v{renderer_version}"))
        else:
            values, rejected = {}, []
            for name, f in spec.fields.items():
                if name in given:
                    values[name] = given[name]
                elif name in old.values and accepts(f, old.values[name]):
                    values[name] = old.values[name]
                elif name in old.values:
                    rejected.append(name)
                else:
                    values[name] = f.default
            if rejected:
                raise DesignRuleError(
                    f"{spec.id}: the new renderer no longer accepts the current value of "
                    f"{', '.join(rejected)}. Send a replacement value for each.")
            draft = None
            if old.draft:
                kept = {k: v for k, v in old.draft.items() if k in spec.fields and accepts(spec.fields[k], v)}
                merged = {**values, **kept}
                draft = merged if merged != values else None
            state = ComponentState(spec.id, spec.name, spec.job, spec.fields, old.version, values, draft)
            if values != old.values:
                state.version = old.version + 1
                plan.component_bumps.append(ComponentBump(
                    spec.id, state.version, values, diff(spec.fields, old.values, values),
                    f"Fields changed in renderer v{renderer_version}"))
        plan.components[spec.id] = state
    plan.removed_components = [cid for cid, c in current_components.items()
                               if not c.removed and cid not in plan.components]

    bumped_components = {b.id: b for b in plan.component_bumps}
    for spec in manifest.screens:
        old = current_screens.get(spec.id)
        reasons = []
        if old is None or old.removed:
            version = (old.version + 1) if old else 1
            reasons.append(layout_notes.get(spec.id) or f"Added in renderer v{renderer_version}")
        else:
            version = old.version
            if spec.id in layout_notes:
                reasons.append(layout_notes[spec.id])
            elif (spec.name, spec.states, spec.uses) != (old.name, old.states, old.uses):
                reasons.append(f"Layout changed in renderer v{renderer_version}")
            changed = [cid for cid in spec.uses if cid in bumped_components and
                       not bumped_components[cid].note.startswith("Added")]
            for cid in changed:
                b = bumped_components[cid]
                reasons.append(f"{plan.components[cid].name} v{b.version - 1} → v{b.version}")
            if reasons:
                version += 1
        plan.screens[spec.id] = ScreenState(spec.id, spec.name, list(spec.stories), list(spec.states),
                                            list(spec.uses), version)
        if reasons:
            plan.screen_bumps.append(ScreenBump(spec.id, version, " · ".join(reasons)))
    plan.removed_screens = [sid for sid, s in current_screens.items()
                            if not s.removed and sid not in plan.screens]
    return plan


def plan_publish(component: ComponentState, screens: list[ScreenState], note: str):
    """Publishing a component's draft: the component and every screen that uses it move up one version."""
    note = (note or "").strip()
    if not note:
        raise DesignRuleError("Add a one-line reason before publishing.")
    if len(note) > 500:
        raise DesignRuleError("Keep the reason to one line (500 characters at most).")
    if not component.draft or component.draft == component.values:
        raise DesignRuleError(f"{component.id} has no draft changes to publish.")
    changes = diff(component.fields, component.values, component.draft)
    version = component.version + 1
    bump = ComponentBump(component.id, version, dict(component.draft), changes, note)
    screen_bumps = [ScreenBump(s.id, s.version + 1, f"{component.name} v{component.version} → v{version}: {note}")
                    for s in screens if not s.removed and component.id in s.uses]
    return bump, screen_bumps


def merge_draft(component: ComponentState, values: dict) -> dict | None:
    """A shared draft: the current values with these changes. None when it equals the published values."""
    check_values(component.id, component.fields, values)
    draft = {**(component.draft or component.values), **values}
    return None if draft == component.values else draft
