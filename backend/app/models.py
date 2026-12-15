from datetime import date, datetime, timezone
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Kind = Literal["projects", "milestones", "tickets", "roles", "documents", "runs"]
DocumentType = Literal[
    "unclassified", "product-vision", "user-story", "architecture-topic",
    "design-topic", "design-canvas", "screen-inventory", "review-report", "review-evidence",
]
WorkType = Literal["UNCLASSIFIED", "BUILD", "BUG", "UPDATE"]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]
Text = Annotated[str, StringConstraints(max_length=100_000)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    name: Name


Percent = Annotated[int, Field(ge=0, le=100)]
# Design Profile V5 decision D: per-project KPI targets with agreed defaults.
KPI_TARGET_DEFAULTS = {"target_completion": 100, "target_evidence": 90, "target_run_success": 95, "target_median_hours": 4.0}


class Project(Record):
    description: Text = ""
    checkout_path: Annotated[str, StringConstraints(strip_whitespace=True, max_length=4096)] = ""
    target_completion: Percent = Field(default=100, description="Completion target, percent of tickets done.")
    target_evidence: Percent = Field(default=90, description="Evidence coverage target, percent of done tickets with an Output link.")
    target_run_success: Percent = Field(default=95, description="Run success target, percent of finished runs that completed.")
    target_median_hours: Annotated[float, Field(ge=0.25, le=720)] = Field(
        default=4.0, description="Upper target for median hours from filing to last update of done tickets.")


class Milestone(Record):
    description: Text = ""
    project: Name


class Role(Milestone):
    skills: Text = ""
    instructions: Text = ""


TagId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9]+(-[a-z0-9]+)*$", max_length=120)]

class TaggedRecord(Record):
    tags: list[TagId] = Field(default_factory=list, max_length=200)

    @field_validator("tags")
    @classmethod
    def unique_tags(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("Use each tag once.")
        return values


class Document(TaggedRecord):
    project: Name
    document_type: DocumentType = "unclassified"
    description: Text = ""
    content: Annotated[str, StringConstraints(min_length=1, max_length=100_000)]
    source_documents: list[Name] = Field(default_factory=list, max_length=200, description="Source documents this document depends on, in the same project.")

    @field_validator("content")
    @classmethod
    def nonblank_content(cls, value):
        if not value.strip():
            raise ValueError("Document content must contain text.")
        return value

    @field_validator("source_documents")
    @classmethod
    def unique_sources(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("List each source document once.")
        return values


CriterionId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9][a-z0-9_-]{0,79}$")]
ProofStatus = Literal["unverified", "verified", "superseded"]
PreviewDigest = Annotated[str, StringConstraints(pattern=r"^[a-f0-9]{64}$")]


class CriterionTarget(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    document_id: Name


class CriterionDesign(CriterionTarget):
    version: int = Field(gt=0)


class ReportProof(CriterionTarget):
    kind: Literal["report"]
    revision: int = Field(gt=0)
    section_line: int | None = Field(default=None, ge=0)
    status: ProofStatus = "unverified"


class ScreenshotProof(CriterionTarget):
    kind: Literal["screenshot"]
    filename: Annotated[str, StringConstraints(min_length=1, max_length=124)]
    digest: PreviewDigest
    status: ProofStatus = "unverified"


CriterionProof = Annotated[ReportProof | ScreenshotProof, Field(discriminator="kind")]


Short = Annotated[str, StringConstraints(strip_whitespace=True, max_length=1000)]
Line = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
TestLevel = Literal["unit", "component", "e2e", "visual", "perf", "manual", "review"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class CriterionStep(Strict):
    action: Line = Field(description="One action, e.g. 'click CMP-button' or 'hook endRun()'.")
    then: Short = Field(default="", description="Checkpoint the step must reach, e.g. 'SCR-hud'. A wrong order fails here.")


class LastRun(Strict):
    status: Literal["passed", "failed", "partial", "blocked"]
    at: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    commit: Short = ""
    message: Short = ""


class TicketCriterion(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: CriterionId
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=4000)]
    evidence_required: bool = False
    design: CriterionDesign | None = None
    evidence: list[CriterionProof] = Field(default_factory=list, max_length=20)
    proves: Short = Field(default="", description="The story 'Done when' line, Canvas part or decision this test proves. Required with level.")
    level: TestLevel | None = Field(default=None, description="Lowest test level that can prove it: unit, component, e2e (one per ticket), visual, perf, manual or review.")
    verification_method: Literal["Script", "Codex manual", "Human"] | None = Field(
        default=None, description="How the acceptance check is verified. Choose before running the check.")
    start: dict[str, Any] | None = Field(default=None, description="State the test starts in, e.g. {screen: SCR-result, ...}, instead of clicking through.")
    steps: list[CriterionStep] = Field(default_factory=list, max_length=20)
    expect: Short = Field(default="", description="The observable result that passes the test.")
    test: Short = Field(default="", description="Test file and name, e.g. 'tests/e2e/score.spec.ts › real-run'.")
    last_run: LastRun | None = None

    @model_validator(mode="after")
    def proves_something(self):
        if self.level and not self.proves:
            raise ValueError("Say what this test proves (proves) when you give it a level.")
        return self

    @field_validator("evidence")
    @classmethod
    def unique_targets(cls, values):
        targets = [tuple(proof.model_dump(exclude={"status"}).items()) for proof in values]
        if len(targets) != len(set(targets)):
            raise ValueError("List each exact evidence target once per criterion.")
        return values


class DesignPin(Strict):
    canvas: int | None = Field(default=None, gt=0, description="Saved Canvas version.")
    screen: Short = ""
    parts: list[Line] = Field(default_factory=list, max_length=40)


class TicketChange(Strict):
    target: Name = Field(description="Ticket or document being changed (ID or name).")
    sections: list[Line] = Field(default_factory=list, max_length=40)
    before: Text = ""
    after: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100_000)]
    why: Short = ""


class TicketSpec(Strict):
    serves: list[Line] = Field(default_factory=list, max_length=20, description="Story IDs, e.g. US-scoring-see-result.")
    design: DesignPin | None = None
    depends_on: list[Name] = Field(default_factory=list, max_length=50)
    out_of_scope: list[Line] = Field(default_factory=list, max_length=20)
    start_here: list[Line] = Field(default_factory=list, max_length=20, description="Files and commands to start from.")
    env: dict[str, str | int] = Field(default_factory=dict, description="Browser, size, URL, seed.")
    decided_here: Short = ""
    updates: TicketChange | None = Field(default=None, description="Required for Update tickets: what changes, before and after.")


class Ticket(Milestone, TaggedRecord):
    milestone: Annotated[str, StringConstraints(strip_whitespace=True, max_length=240)] = Field(
        default="", description="A project milestone ID is required on creation. Clear or move only when not in progress.")
    status: Literal["Planned", "In progress", "Blocked", "Done"] = "Planned"
    role: str = ""
    due: str = ""
    work_type: WorkType = "UNCLASSIFIED"
    execution_role: Literal["", "FE", "BE"] = ""
    documents: list[Name] = Field(default_factory=list, max_length=200, description="Context document IDs used as inputs.")
    output_documents: list[Name] = Field(default_factory=list, max_length=200, description="Output document IDs produced by the work.")
    criteria: list[TicketCriterion] = Field(default_factory=list, max_length=60, description="Stable acceptance criteria with optional pinned design and evidence references.")
    outcome: Short = Field(default="", description="One sentence: what someone can do after this ticket.")
    check: list[Line] = Field(default_factory=list, max_length=12, description="How a person checks the outcome on screen, one step per line.")
    run: Short = Field(default="", description="The one command that runs this ticket's tests.")
    spec: TicketSpec | None = Field(default=None, description="Agent spec: serves, design, depends_on, out_of_scope, start_here, env, updates.")

    @field_validator("due")
    @classmethod
    def calendar_date(cls, value):
        if value and date.fromisoformat(value).isoformat() != value:
            raise ValueError("Use YYYY-MM-DD.")
        return value

    @field_validator("documents", "output_documents")
    @classmethod
    def unique_documents(cls, values):
        if len(values) != len(set(values)):
            raise ValueError("Each document may be linked once per relationship.")
        return values

    @field_validator("criteria")
    @classmethod
    def unique_criteria(cls, values):
        if len(values) != len({criterion.id for criterion in values}):
            raise ValueError("Use a distinct ID for each acceptance criterion.")
        return values

    @field_validator("check", mode="before")
    @classmethod
    def drop_blank_steps(cls, values):
        return [value for value in values if not isinstance(value, str) or value.strip()] if isinstance(values, list) else values

    @model_validator(mode="after")
    def ticket_rules(self):
        if self.work_type == "UPDATE" and not (self.spec and self.spec.updates):
            raise ValueError("An Update ticket names what it changes in spec.updates (target, before, after).")
        if sum(criterion.level == "e2e" for criterion in self.criteria) > 1:
            raise ValueError("Use at most one end-to-end test per ticket; prove the rest at a lower level.")
        return self


class Run(Record):
    project: Name
    ticket: str = ""
    agent: Literal["Codex", "Claude"]
    status: Literal["Queued", "Running", "Waiting for input", "Blocked", "Completed", "Failed", "Cancelled"]
    note: Text = ""
    mode: Literal["Edit", "Read only"] = "Edit"


class HistoricalAssistantRun(Run):
    agent: Literal["InApp Assistant"]


def timestamp():
    return datetime.now(timezone.utc).isoformat()


MODELS = dict(projects=Project, milestones=Milestone, tickets=Ticket, roles=Role, documents=Document, runs=Run)
PREFIX = dict(projects="P", milestones="M", tickets="AB", roles="R", documents="D", runs="RUN")
