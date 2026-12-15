import { t } from "../../i18n";
import { ticketType, type Row, type Workspace } from "../../model";
import { runSummary } from "./TicketSpecView";
import { Icon, Tag } from "../../Common";
import "./tickets.css";
export function ticketRole(db: Workspace, ticket: Row) { return ticket.role ? db.roles.find(r=>r.id===ticket.role && r.project===ticket.project)?.name || t("Role unavailable") : t("No role set"); }
export function ticketMilestone(db: Workspace, ticket: Row) { return ticket.milestone ? db.milestones.find(m=>m.id===ticket.milestone && m.project===ticket.project)?.name || t("Milestone unavailable") : t("No milestone"); }
const initials = (name: string) => name.split(/\s+/).map(word => word[0]).join("").slice(0, 2).toUpperCase();

export function TicketOwner({ name }: { name?: string }) {
  return name ? <span className="ticket-card-owner" title={t("Owner")}>
    <span className="ticket-card-owner__badge" aria-hidden="true">{initials(name)}</span>{name}
  </span> : <span className="ticket-card-owner" data-empty>{t("No owner set")}</span>;
}

export function TicketSummary({db,ticket,open,status=false,metadata="full"}:{db:Workspace;ticket:Row;open?:(ticket:Row)=>void;status?:boolean;metadata?:"full"|"role"|"none"}) {
  const type = ticketType(ticket);
  const role = ticket.role ? ticketRole(db, ticket) : "";
  const owner = role || ticket.execution_role;
  const result = runSummary(ticket.criteria || []);
  return <div className="ticket-summary">
    <div className="ticket-context">{type.label !== "Unclassified" && <span className="ticket-chip" data-type={type.label}><Icon page={type.icon}/>{t(type.label)}</span>}<span>{ticketMilestone(db,ticket)}</span></div>
    {open?<button data-drag-title className="ticket-name" onClick={e=>{e.stopPropagation();open(ticket);}}>{ticket.name}</button>:<strong className="ticket-name">{ticket.name}</strong>}
    {ticket.outcome&&<p className="ticket-card-outcome">{ticket.outcome}</p>}
    {(metadata!=="none"||result||status)&&<div className="ticket-card-foot">
      {metadata!=="none"&&<TicketOwner name={owner}/>}
      {result&&<span className="ticket-result" data-tone={result.tone} title={result.text}><i aria-hidden="true"/>{result.text.split(" · ")[0]}</span>}
      {status&&<Tag value={ticket.status||"Unspecified"}/>}
    </div>}
  </div>;
}
