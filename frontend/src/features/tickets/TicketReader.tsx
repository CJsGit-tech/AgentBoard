import { t } from "../../i18n";
import { useState } from "react";
import { Empty, Icon, Tag } from "../../Common";
import { currentReview, nameOf, shortDate, ticketType, type DesignReference, type LastRun, type Row, type TicketCriterion, type Workspace } from "../../model";
import { TicketAgentSpec, TicketPeopleView } from "./TicketSpecView";
import { Markdown } from "../documents/Markdown";
import { designHref, proofHref, resolveProof } from "./proof-links";
import "./ticket-reader.css";

type SaveCheck = (id: string, result: LastRun | null, confirmed?: () => void) => void;

export type TicketView = "Summary" | "Context" | "Outputs" | "Runs";

/** V5 ticket panel content: property grid, design card, criteria checklist, and the Context/Outputs/Runs lists. */
export function TicketReader({ db, ticket, openRun, saveCheck, checksDisabled, view = "Summary" }: { db: Workspace; ticket: Row; openRun: (run: Row) => void; saveCheck: SaveCheck; checksDisabled: boolean; view?: TicketView }) {
  const inProject = (row: Row) => row.project === ticket.project;
  const documents = db.documents.filter(inProject);
  const inputs = documents.filter(doc => ticket.documents?.includes(doc.id));
  const outputs = documents.filter(doc => ticket.output_documents?.includes(doc.id));
  const runs = db.runs.filter(run => inProject(run) && run.ticket === ticket.id);

  if (view === "Context") return <DocList docs={inputs} empty={t("No context documents linked.")} note={t("Approved requirements and designs this ticket is built against.")} />;
  if (view === "Outputs") return <DocList docs={outputs} empty={t("No output documents linked.")} note={t("Evidence and documents produced by this work.")} />;
  if (view === "Runs") return <div className="ticket-reader">
    {runs.length ? <ul className="ticket-list">{runs.map(run => <li key={run.id}>
      <button type="button" className="link" onClick={() => openRun(run)}>{run.name}</button>
      <span className="ticket-list__meta">{run.status && <Tag value={run.status} />}{run.agent && <small>{run.agent}{run.mode ? ` · ${run.mode}` : ""}</small>}</span>
    </li>)}</ul> : <Empty>{t("No runs linked.")}</Empty>}
  </div>;

  const scopeReviewer = currentReview(db, ticket.id)?.reviewer;
  const text = ticket.description || "";
  const references = [...text.matchAll(/#(tickets\/(AB-[a-f0-9]{12})|canvas\/(D-[a-f0-9]{12})\/(\d+))/g)];
  const prerequisites = db.tickets.filter(row => row.id !== ticket.id && inProject(row) && references.some(match => match[2] === row.id));
  const designs = new Map<string, DesignReference>();
  for (const [, , , id, version] of references) if (id) {
    const ref = { document_id: id, version: Number(version) };
    if (documents.find(doc => doc.id === id)?.canvas_versions?.some(item => item.version === ref.version)) designs.set(designHref(ref), ref);
  }
  for (const criterion of ticket.criteria || []) if (criterion.design && documents.find(doc => doc.id === criterion.design?.document_id)?.canvas_versions?.some(v => v.version === criterion.design?.version)) {
    designs.set(designHref(criterion.design), criterion.design);
  }
  const recordHref = (id: string) => prerequisites.some(row => row.id === id) ? `#tickets/${id}` :
    documents.some(row => row.id === id) ? `#documents/${id}` : undefined;
  const criteria = (ticket.criteria || []).map(criterion => {
    const proofs = (criterion.evidence || []).map(proof => ({ proof, doc: resolveProof(db, ticket, proof) }));
    const verified = proofs.filter(({ proof, doc }) => proof.status === "verified" && doc);
    return { criterion, proofs, verified };
  });
  const verificationChecks = criteria.filter(({ criterion }) => criterion.verification_method);
  const hasVerificationChecks = verificationChecks.length > 0;
  const verifiedCount = criteria.filter(item => item.verified.length).length;
  const passedCount = verificationChecks.filter(({ criterion }) => criterion.last_run?.status === "passed").length;
  const sharedSetup = Object.entries(ticket.spec?.env || {});

  const type = ticketType(ticket);
  const owner = ticket.role ? nameOf(db, "roles", ticket.role) : ticket.execution_role || t("No owner set");
  const hasSpec = Boolean(ticket.outcome || ticket.check?.length || ticket.run || ticket.spec);

  return <div className="ticket-reader">
    {hasSpec && <TicketPeopleView ticket={ticket} owner={owner} />}
    <dl className="ticket-props">
      {!hasSpec && <div><dt>{t("Status")}</dt><dd><Tag value={ticket.status || "Unspecified"} /></dd></div>}
      <div><dt>{t("Milestone")}</dt><dd className={ticket.milestone ? undefined : "is-muted"}>{ticket.milestone ? nameOf(db, "milestones", ticket.milestone) : t("No milestone yet")}</dd></div>
      {!hasSpec && <div><dt>{t("Type")}</dt><dd><Icon page={type.icon} /> {t(type.label)}</dd></div>}
      {!hasSpec && <div><dt>{t("Role")}</dt><dd>{ticket.role ? nameOf(db, "roles", ticket.role) : t("No role set")}</dd></div>}
      {ticket.due && <div><dt>{t("Due date")}</dt><dd>{shortDate(ticket.due)}</dd></div>}
      {scopeReviewer && <div><dt>{t("Scope checked by")}</dt><dd>{scopeReviewer}</dd></div>}
    </dl>
    {[...designs].map(([href, design]) => <a key={href} className="ticket-design-card" href={href}>
      <span className="ticket-design-card__icon"><Icon page="browse" /></span>
      <span><b>{nameOf(db, "documents", design.document_id)}</b><small>{t("Pinned design · Canvas version")} {design.version}</small></span>
      <span aria-hidden="true">↗</span>
    </a>)}
    {prerequisites.length > 0 && <section><h3>{t("Prerequisites")}</h3><ul>{prerequisites.map(row => <li key={row.id}><a href={`#tickets/${row.id}`}>{row.name}</a></li>)}</ul></section>}
    {text && <section><h3>{t("Work")}</h3><Markdown text={text} resolveRecord={recordHref} /></section>}
    {hasVerificationChecks && sharedSetup.length > 0 && <section className="ticket-check__setup" aria-label={t("Shared setup")}>
      <h3>{t("Shared setup")}</h3>
      <dl>{sharedSetup.map(([label, value]) =>
        <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
      )}</dl>
    </section>}
    {criteria.length > 0 && <section>
      <div className="ticket-criteria-head"><h3>{t("Acceptance criteria")}</h3><small>{hasVerificationChecks ? t("{count} of {total} checks passed", {count:passedCount, total:verificationChecks.length}) : t("{count} of {total} verified", {count:verifiedCount, total:criteria.length})}</small></div>
      <ol className="ticket-checklist" data-checklist={verificationChecks.length === criteria.length || undefined}>{criteria.map(({ criterion, proofs, verified }) => {
        const proofLinks = <>
          {verified[0] ? <a href={proofHref(verified[0].proof)}>{t("Open proof")}</a> : criterion.evidence_required ? <small>{t("Evidence required")}</small> : null}
          {proofs.length > 0 && (proofs.length > 1 || !verified.length) && <details>
            <summary>{proofs.length === 1 ? t("Recorded proof") : t("{count} proofs", {count:proofs.length})}</summary>
            <ul>{proofs.map(({ proof, doc }, index) => <li key={`${proofHref(proof)}:${index}`}>
              {doc ? <a href={proofHref(proof)}>{proof.kind === "screenshot" ? proof.filename : doc.name}</a> : t("Recorded proof unavailable")}
              {proof.status === "superseded" ? " · " + t("Superseded") : proof.status === "unverified" ? " · " + t("Unverified") : ""}
            </li>)}</ul>
          </details>}
          {criterion.design && <a href={designHref(criterion.design)}>{t("Design v")}{criterion.design.version}</a>}
        </>;
        if (criterion.verification_method) return <li className="ticket-check__row" key={criterion.id}>
          <CheckDetails criterion={criterion} links={proofLinks} saveCheck={saveCheck} disabled={checksDisabled} />
        </li>;

        return <li key={criterion.id} data-verified={verified.length > 0 || undefined}>
          <span className="ticket-check" aria-hidden="true">{verified.length ? "✓" : "○"}</span>
          <div>
            <p>{criterion.text}</p>
            <div className="ticket-check__meta">
              <span className="sr-only">{verified.length ? t("Verified.") : criterion.evidence_required ? t("Unverified, evidence required.") : t("Unverified.")}</span>
              {!verified.length && !criterion.evidence_required && <small>{t("No proof linked")}</small>}
              {proofLinks}
            </div>
          </div>
        </li>;
      })}</ol>
    </section>}
    <TicketAgentSpec ticket={ticket} />
  </div>;
}

function CheckDetails({ criterion, links, saveCheck, disabled }: {
  criterion: TicketCriterion; links: React.ReactNode; saveCheck: SaveCheck; disabled: boolean;
}) {
  const [observation, setObservation] = useState<string | null>(null);
  const result = criterion.last_run;
  const status = result?.status ?? "pending";
  const statusLabel = { passed: "Passed", failed: "Failed", partial: "Partial", blocked: "Blocked", pending: "Not run" }[status];
  const start = Object.entries(criterion.start || {});
  const test = criterion.test && !result?.message?.includes(criterion.test) ? criterion.test : null;
  return <div className="ticket-check__entry">
    <label className="ticket-check__heading">
      <input className="ticket-check__box" type="checkbox" checked={status === "passed" || observation !== null}
        disabled={disabled} onChange={event => {
          if (event.currentTarget.checked) setObservation("");
          else if (observation !== null) setObservation(null);
          else saveCheck(criterion.id, null);
        }} />
      <span>
        <code className="ticket-check__method">{t(criterion.verification_method || "")}</code>{" "}
        <strong>{criterion.id} · {criterion.text}</strong>
      </span>
    </label>
    <ul className="ticket-check__sections">
      {criterion.expect && <li><strong>{t("Pass if:")}</strong> {criterion.expect}</li>}
      {(start.length > 0 || !!criterion.steps?.length || test) && <li><details>
        <summary>{t("Reproduce")}</summary>
        <div>
          {start.map(([label, value]) => <span key={label}>
            {label}: {typeof value === "string" ? value : JSON.stringify(value)}.{" "}
          </span>)}
          {criterion.steps?.map(({ action, then }, index) =>
            <span key={index}>{action}{then && <> → {then}</>}{" "}</span>
          )}
          {test && <> <code>{test}</code></>}
        </div>
      </details></li>}
      <li>{t("Check Result:")}
        <ul><li>
          {result && status !== "passed" && <><strong>{t(statusLabel)}.</strong>{" "}</>}
          {result?.message || (result ? t("No observation recorded.") : t("Not run."))}
          {observation !== null && <div className="ticket-check__record">
            <label>
              {criterion.verification_method === "Script" ? t("Test script name and observed output") : t("Verifier and observed result")}
              <textarea autoFocus maxLength={1000} rows={2} value={observation} disabled={disabled}
                onChange={event => setObservation(event.currentTarget.value)} />
            </label>
            <button className="primary" type="button" disabled={disabled || !observation.trim()} onClick={() =>
              saveCheck(criterion.id, { status: "passed", at: new Date().toISOString(), message: observation.trim(), commit: "" }, () => setObservation(null))
            }>{t("Save pass")}</button>
            <button className="link" type="button" disabled={disabled} onClick={() => setObservation(null)}>{t("Cancel")}</button>
          </div>}
          <div className="ticket-check__meta">{links}</div>
        </li></ul>
      </li>
    </ul>
  </div>;
}

function DocList({ docs, empty, note }: { docs: Row[]; empty: string; note: string }) {
  return <div className="ticket-reader">
    <p className="ticket-note">{note}</p>
    {docs.length ? <ul className="ticket-list">{docs.map(doc => <li key={doc.id}>
      <a href={`#documents/${doc.id}`}>{doc.name}</a><small>{t(doc.document_type || "Document")} · {t("revision")} {doc.revision}</small>
    </li>)}</ul> : <Empty>{empty}</Empty>}
  </div>;
}
