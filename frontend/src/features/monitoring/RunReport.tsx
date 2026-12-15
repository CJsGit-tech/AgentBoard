import { t } from "../../i18n";
import { Empty, Tag } from "../../Common";
import { Markdown } from "../documents/Markdown";
import { stamp, type Change, type Row, type Workspace } from "../../model";
import { runReportNotes } from "./report-view";

export function RunReport({ db, run, history, openTicket }: {
  db: Workspace;
  run: Row;
  history: Change[];
  openTicket: (ticket: Row) => void;
}) {
  const ticket = db.tickets.find(row => row.id === run.ticket && row.project === run.project);
  const documents = ticket?.output_documents || [];
  const { latest, initial, unchanged } = runReportNotes(run, history);

  return <div className="run-report">
    <h3>{run.name}</h3>
    <dl className="run-report-facts">
      <div><dt>{t("Run status")}</dt><dd><Tag value={run.status || "Unspecified"} /></dd></div>
      <div><dt>{t("Ticket status")}</dt><dd>{ticket ? <Tag value={ticket.status || "Unspecified"} /> : run.ticket ? t("Unavailable") : t("No linked ticket")}</dd></div>
      <div><dt>{t("Agent")}</dt><dd>{run.agent || t("Not recorded")}</dd></div>
      <div><dt>{t("Run mode")}</dt><dd>{run.mode || t("Not recorded")}</dd></div>
      <div><dt>{t("Last report")}</dt><dd>{stamp(run.updated)}</dd></div>
    </dl>
    <section>
      <h4>{t("Linked ticket and evidence")}</h4>
      {ticket ? <button type="button" className="link" onClick={() => openTicket(ticket)}>{ticket.name}</button>
        : <Empty>{run.ticket ? t("The linked ticket is unavailable.") : t("This run has no linked ticket.")}</Empty>}
      {documents.length ? <ul>{documents.map(id => {
        const document = db.documents.find(row => row.id === id && row.project === run.project);
        return <li key={id}>{document ? <a className="link" href={`#documents/${encodeURIComponent(document.id)}`}>{document.name}</a> : t("Linked output document unavailable")}</li>;
      })}</ul> : ticket && <Empty>{t("No output evidence is linked to the ticket.")}</Empty>}
      <p className="run-report-source">{t("Run checks are available when recorded in the report or linked evidence.")}</p>
    </section>
    <section>
      <h4>{t("Latest report")}</h4>
      {unchanged ? <>
        <p>{t("The run status changed, but the report text is unchanged from when the run started.")}</p>
        <details><summary>{t("Initial report")}</summary><Markdown text={latest} /></details>
      </> : latest ? <Markdown text={latest} /> : <Empty>{t("No report text was recorded.")}</Empty>}
      {initial && <details><summary>{t("Initial report")}</summary><Markdown text={initial} /></details>}
    </section>
  </div>;
}
