"""HTTP adapter for the design system. People change values here; agents publish renderers through MCP."""
from typing import Annotated, Any

from fastapi import APIRouter, Path
from pydantic import BaseModel, ConfigDict, Field

from . import designs as service

router = APIRouter(prefix="/api/projects/{project}/design")
ProjectId = Annotated[str, Path(pattern=r"^[a-zA-Z0-9_-]{1,128}$")]
ComponentId = Annotated[str, Path(pattern=r"^CMP-[a-z0-9][a-z0-9-]{0,62}$")]


class Expected(BaseModel):
    model_config = ConfigDict(extra="forbid")
    version: Annotated[int, Field(strict=True, gt=0)]


class Draft(Expected):
    values: dict[str, Any] = Field(min_length=1, max_length=12)


class Publish(Expected):
    change_note: Annotated[str, Field(min_length=1, max_length=500)]


@router.get("")
def read_design(project: ProjectId):
    return service.design(project)


@router.put("/components/{component}/draft")
def change_draft(project: ProjectId, component: ComponentId, payload: Draft):
    return service.set_draft("Human", project, component, payload.version, payload.values)


@router.post("/components/{component}/discard")
def discard_draft(project: ProjectId, component: ComponentId, payload: Expected):
    return service.discard_draft("Human", project, component, payload.version)


@router.post("/components/{component}/publish")
def publish_component(project: ProjectId, component: ComponentId, payload: Publish):
    return service.publish_component("Human", project, component, payload.version, payload.change_note)
