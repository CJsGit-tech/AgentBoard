import { t } from "./i18n";
import { useState } from "react";
import { Button, RingProgress } from "@mantine/core";
import "./features/dashboard/dashboard.css";
import { Scorecard } from "./features/dashboard/Scorecard";
import { Empty, Icon } from "./Common";
import {
  type Row,
  type Workspace,
  type Page,
  type TicketView,
  attentionReasons,
  done,
  isOverdue,
  nameOf,
  percent,
  projectRunAlerts,
  scoped,
  single,
} from "./model";

const statusOrder = ["Done", "In progress", "Blocked", "Planned"] as const;
const statusKey: Record<string, string> = {
  Done: "done",
  "In progress": "progress",
  Blocked: "blocked",
  Planned: "planned",
  Unspecified: "unspecified",
};
function normalizedStatus(ticket: Row) {
  return statusOrder.includes(ticket.status as (typeof statusOrder)[number])
    ? ticket.status!
    : "Unspecified";
}

function counts(tickets: Row[]) {
  const known = statusOrder.map((status) => ({
    status,
    key: statusKey[status],
    count: tickets.filter((ticket) => normalizedStatus(ticket) === status).length,
  }));
  const unspecified = tickets.filter((ticket) => normalizedStatus(ticket) === "Unspecified").length;
  return unspecified ? [...known, { status: "Unspecified", key: statusKey.Unspecified, count: unspecified }] : known;
}

/** One segment per ticket; very large projects use proportional status segments. */
export function Meter({ tickets, label }: { tickets: Row[]; label?: string }) {
  const parts = counts(tickets);
  if (!tickets.length) {
    return <div className="meter is-empty" role="img" aria-label={t("Progress pending")} />;
  }

  const summary = label || t("{done} of {total} tickets complete", {done:done(tickets), total:tickets.length}) +
    parts.filter((part) => part.status !== "Done" && part.count)
      .map((part) => ` · ${part.count} ${t(part.status).toLowerCase()}`).join("");
  const dense = tickets.length > 36;
  return (
    <div
      className={`meter${dense ? " is-dense" : ""}`}
      role="img"
      aria-label={summary}
      style={dense
        ? { gridTemplateColumns: parts.filter((part) => part.count).map((part) => `${part.count}fr`).join(" ") }
        : undefined}
    >
      {dense
        ? parts.filter((part) => part.count).map((part) => <i key={part.key} data-s={part.key} />)
        : parts.flatMap((part) => Array.from({ length: part.count }, (_, index) =>
          <i key={`${part.key}-${index}`} data-s={part.key} />,
        ))}
    </div>
  );
}

export function CompletionDial({ tickets, compact = false }: { tickets: Row[]; compact?: boolean }) {
  if (!tickets.length) return <Empty>{t("No tickets yet.")}</Empty>;
  const progress = percent(tickets);
  return (
    <figure className={compact ? "completion-dial compact-dial" : "completion-dial"}>
      <div className="dial-face" role="img" aria-label={t("{progress}% of tickets complete", {progress})}>
        <RingProgress
          aria-hidden="true"
          size={compact ? 108 : 170}
          thickness={compact ? 6 : 10}
          rootColor="#e3e7ec"
          sections={[{ value: progress, color: "var(--signal)" }]}
          roundCaps
          label={<span className="dial-number">{progress}<small>%</small></span>}
        />
      </div>
      <figcaption>{t("{done} of {total} complete", {done:done(tickets), total:tickets.length})}</figcaption>
    </figure>
  );
}


type SetupKind = "roles" | "documents" | "milestones" | "tickets";
const setupSteps: ReadonlyArray<{ kind: SetupKind; title: string; note: string }> = [
  { kind: "roles", title: "Give your first agent a role", note: "Define its responsibilities and the skills it can use." },
  { kind: "documents", title: "Write the project brief", note: "Describe who you are building for and what the first release should do." },
  { kind: "milestones", title: "Plan your first milestone", note: "Choose one outcome for the team to deliver together." },
  { kind: "tickets", title: "Add the first ticket", note: "Choose a milestone, assign the work and describe how to check it." },
];

export function Dashboard({ db, scope, go, milestone, create }: {
  db: Workspace; scope: string; go: (page: Page, view?: TicketView) => void;
  milestone: (id: string) => void; create: (kind: SetupKind) => void;
}) {
  const [report, showReport] = useState(false);
  const project = db.projects.find(row => row.id === scope);
  const tickets = scoped(db.tickets, scope, "tickets");
  const runs = scoped(db.runs, scope, "runs");
  const milestones = scoped(db.milestones, scope, "milestones");
  const next = !tickets.length && setupSteps.find(({ kind }) => !scoped(db[kind], scope, kind).length);
  const attention = attentionReasons(tickets, runs).size + projectRunAlerts(runs).length;
  const overdue = tickets.filter(isOverdue).length;
  const remaining = tickets.filter(row => !row.milestone).length;
  const progress = percent(tickets);

  return <>
    <header className="heading overview-heading">
      <div>
        <h1>{nameOf(db, "projects", scope)}</h1>
        {project?.description && <p>{project.description}</p>}
      </div>
    </header>
    <div className="project-overview">
      {next && <section className="next-action">
        <span className="step-symbol"><Icon page={next.kind}/></span>
        <div><h2>{t(next.title)}</h2><p>{t(next.note)}</p></div>
        <Button className="mast-action" leftSection={<Icon page="plus" />} onClick={() => create(next.kind)}>
          {t("New {kind}", { kind: t(single[next.kind]) })}
        </Button>
      </section>}
      {!!tickets.length && <section className="delivery-summary">
        <div><h2>{t("Overall progress")}</h2><b>{progress}%</b></div>
        <progress max={tickets.length} value={done(tickets)} aria-label={t("Overall progress")} />
        <button className="link" onClick={() => go("tickets")}>
          {t("{done} of {total} tickets complete", { done: done(tickets), total: tickets.length })} <Icon page="arrow"/>
        </button>
      </section>}
      {!!(attention || overdue || remaining) && <div className="work-alerts">
        {!!attention && <button onClick={() => go("tickets", "attention")}>{t("Needs attention")} · {attention}</button>}
        {!!overdue && <button onClick={() => go("tickets", "overdue")}>{t("Overdue")} · {overdue}</button>}
        {!!remaining && <button onClick={() => go("tickets")}>{t("Unassigned tickets")} · {remaining}</button>}
      </div>}
      {!!milestones.length && <section className="overview-milestones">
        <h2>{t("Milestones")}</h2>
        {milestones.map(row => {
          const work = tickets.filter(ticket => ticket.milestone === row.id);
          const complete = done(work);
          return <button key={row.id} onClick={() => milestone(row.id)}>
            <i aria-hidden="true" data-state={!work.length ? "idle" : complete === work.length ? "done" : work.some(ticket => ticket.status === "In progress") || complete ? "active" : "idle"} />
            <span>{row.name}</span>
            <small>{work.length ? t("{done} of {total} complete", {done: complete, total: work.length}) : t("No tickets yet.")}</small>
            <Icon page="arrow"/>
          </button>;
        })}
      </section>}
    </div>
    {!!(tickets.length || runs.length || milestones.length) && <details className="report-fold" onToggle={e => showReport(e.currentTarget.open)}>
      <summary>{t("Project report")}</summary>
      {report && <Scorecard db={db} scope={scope} go={go} milestone={milestone}/>}
    </details>}
  </>;
}
