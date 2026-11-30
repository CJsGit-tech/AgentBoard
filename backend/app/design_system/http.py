"""HTTP adapter for the design system. People edit the Draft and save versions here; agents upload renderers via MCP."""
from typing import Annotated, Any

from fastapi import APIRouter, Path, Query
from pydantic import BaseModel, ConfigDict, Field

from . import designs as service

router = APIRouter(prefix="/api/projects/{project}/design")
ProjectId = Annotated[str, Path(pattern=r"^[a-zA-Z0-9_-]{1,128}$")]
ComponentId = Annotated[str, Path(pattern=r"^CMP-[a-z0-9][a-z0-9-]{0,62}$")]


class Values(BaseModel):
    model_config = ConfigDict(extra="forbid")
    values: dict[str, Any] = Field(min_length=1, max_length=12)


class Save(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: Annotated[str, Field(min_length=1, max_length=80)]
    note: Annotated[str, Field(min_length=1, max_length=500)]


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid")
    from_version: Annotated[int, Field(strict=True, gt=0)] | None = None
    fresh: bool = False


@router.get("")
def read_design(project: ProjectId, version: Annotated[str, Query(pattern=r"^(draft|live|[1-9][0-9]{0,8})$")] = "live"):
    return service.design(project, version)


@router.put("/draft/components/{component}")
def change_values(project: ProjectId, component: ComponentId, payload: Values):
    return service.set_values("Human", project, component, payload.values)


@router.post("/draft/save")
def save_version(project: ProjectId, payload: Save):
    return service.save_version("Human", project, payload.name, payload.note)


@router.post("/draft/discard")
def discard_draft(project: ProjectId):
    return service.discard_draft("Human", project)


@router.post("/draft/start")
def start_draft(project: ProjectId, payload: Start):
    return service.start_draft("Human", project, payload.from_version, payload.fresh)
