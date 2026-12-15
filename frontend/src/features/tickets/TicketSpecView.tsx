import { t } from "../../i18n";
import { useState } from "react";
import { copyText } from "../../copy-text";
import { Icon, Tag } from "../../Common";
import { request, stamp, ticketType, type Row, type TicketCriterion } from "../../model";

const TESTED = (c: TicketCriterion) => c.level && c.level !== "review" && c.level !== "manual";

/** "3 of 4 passed · Nov 30" from each criterion's last run. */
export function runSummary(criteria: TicketCriterion[]) {
  const tested = criteria.filter(TESTED);
  const ran = tested.filter(c => c.last_run);
  if (!tested.length) return null;
  if (!ran.length) return { text: t("Not run yet"), tone: "muted" };
  const failed = ran.filter(c => c.last_run?.status === "failed");
  const passed = ran.filter(c => c.last_run?.status === "passed").length;
  const latest = ran.map(c => c.last_run!.at).sort().at(-1)!;
  return failed.length
    ? { text: t("{count} failing", {count:failed.length}) + " · " + stamp(latest), tone: "bad" }
    : { text: t("{count} of {total} passed", {count:passed, total:tested.length}) + " · " + stamp(latest), tone: passed === tested.length ? "good" : "muted" };
}

function CopyButton({ label, text }: { label: string; text: () => Promise<string> | string }) {
  const [state, setState] = useState<"" | "Copied" | "Couldn't copy">("");
  async function copy() {
    const ok = await copyText(await text()).catch(() => false);
    setState(ok ? "Copied" : "Couldn't copy");
    window.setTimeout(() => setState(""), 1600);
  }
  return <button type="button" className="ticket-copy" onClick={() => void copy()}>{state ? t(state) : label}</button>;
}

/** What people read: type, status and owner, the outcome, how to check it on screen, or the one command to run. */
export function TicketPeopleView({ ticket, owner }: { ticket: Row; owner: string }) {
  const check = ticket.check || [];
  const design = ticket.spec?.design;
  const change = ticket.spec?.updates;
  const summary = runSummary(ticket.criteria || []);
  const type = ticketType(ticket);
  const initials = owner.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toUpperCase();
  return <section className="ticket-people" aria-label={t("Ticket at a glance")}>
    <header className="ticket-people__meta">
      <span className="ticket-chip" data-type={type.label}><Icon page={type.icon} />{t(type.label)}</span>
      <Tag value={ticket.status || "Unspecified"} />
      <span className="ticket-owner" title={t("Owner")}><span className="ticket-owner__badge" aria-hidden="true">{initials}</span>{owner}</span>
    </header>
    {ticket.outcome && <p className="ticket-outcome"><span className="sr-only">{t("Outcome:")} </span>{ticket.outcome}</p>}
    {change && <div className="ticket-block"><span className="ticket-label">{t("Changes")}</span>
      <p className="ticket-change__target"><b>{change.target}</b>{change.sections?.length ? <small> · {change.sections.join(", ")}</small> : null}</p>
      <div className="ticket-change">
        {change.before && <div data-side="before"><small>{t("Before")}</small><p>{change.before}</p></div>}
        <div data-side="after"><small>{t("After")}</small><p>{change.after}</p></div>
      </div>
      {change.why && <small className="ticket-muted">{t("Why:")} {change.why}</small>}
    </div>}
    {check.length > 0 && <div className="ticket-block"><span className="ticket-label">{t("Check it on screen")}</span>
      <ol className="ticket-steps">{check.map((step, i) => <li key={i}><span className="ticket-steps__n" aria-hidden="true">{i + 1}</span><span>{step}</span></li>)}</ol>
      {design?.canvas && <span className="ticket-design-pill"><Icon page="browse" />{t("Looks like Canvas v")}{design.canvas}{design.screen ? ` · ${design.screen}` : ""}</span>}
    </div>}
    {ticket.run && <div className="ticket-block"><span className="ticket-label">{check.length ? t("Or run") : t("Run")}</span>
      <div className="ticket-run"><code>{ticket.run}</code><CopyButton label={t("Copy")} text={() => ticket.run || ""} />
        {summary && <span className="ticket-result" data-tone={summary.tone}><i aria-hidden="true" />{summary.text}</span>}</div>
    </div>}
  </section>;
}

const listRow = (label: string, values?: (string | number)[]) =>
  values?.length ? <div><dt>{t(label)}</dt><dd>{values.join(" · ")}</dd></div> : null;

/** What agents load, folded away from people. Copy spec gives the same JSON as get_ticket_spec. */
export function TicketAgentSpec({ ticket }: { ticket: Row }) {
  const spec = ticket.spec || {};
  const criteria = (ticket.criteria || []).filter(c => c.level || c.proves || c.steps?.length || c.expect);
  if (!ticket.spec && !criteria.length) return null;
  const design = spec.design;
  return <details className="ticket-spec">
    <summary>{t("Agent spec")}</summary>
    <p className="ticket-note">{t("What Claude or Codex loads to build and test this ticket. You don't need to read it.")}</p>
    <CopyButton label={t("Copy spec for Claude or Codex")} text={async () => JSON.stringify(await request(`tickets/${encodeURIComponent(ticket.id)}/spec`), null, 2)} />
    <dl className="ticket-spec__grid">
      {listRow("Serves", spec.serves)}
      {design && listRow("Design", [design.canvas ? `Canvas v${design.canvas}` : "", design.screen || "", ...(design.parts || [])].filter(Boolean))}
      {listRow("Depends on", spec.depends_on)}
      {listRow("Out of scope", spec.out_of_scope)}
      {listRow("Start here", spec.start_here)}
      {spec.env && listRow("Environment", Object.entries(spec.env).map(([k, v]) => `${k} ${v}`))}
      {spec.decided_here && listRow("Decided here", [spec.decided_here])}
    </dl>
    {criteria.length > 0 && <ol className="ticket-spec__criteria">{criteria.map(c => <li key={c.id}>
      <div className="ticket-spec__head"><code>{c.id}</code>{c.level && <span className="ticket-level" data-level={c.level}>{t(c.level)}</span>}
        {c.last_run && <span className="ticket-result" data-tone={c.last_run.status === "passed" ? "good" : c.last_run.status === "failed" ? "bad" : "muted"}><i aria-hidden="true" />{t(c.last_run.status)}</span>}</div>
      {c.proves && <p><small>{t("Proves")}</small> {c.proves}</p>}
      {c.start && <p><small>{t("Start")}</small> <code>{JSON.stringify(c.start)}</code></p>}
      {c.steps?.length ? <ol className="ticket-spec__steps">{c.steps.map((s, i) => <li key={i}>{s.action}{s.then && <span> → <code>{s.then}</code></span>}</li>)}</ol> : null}
      {c.expect && <p><small>{t("Expect")}</small> {c.expect}</p>}
      {c.test && <p><small>{t("Test")}</small> <code>{c.test}</code></p>}
      {c.last_run?.status === "failed" && c.last_run.message && <p className="ticket-spec__failure">{c.last_run.message}</p>}
    </li>)}</ol>}
  </details>;
}
