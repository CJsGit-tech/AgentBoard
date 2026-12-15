import { t } from "../../i18n";
import { useRef, useState } from "react";
import { Alert, Menu } from "@mantine/core";
import { errorText, request, type Row, type Workspace, type WorkspaceRefresh } from "../../model";
import { mutateRecord } from "../operations/record-mutation";
import { operations, projectResource } from "../operations/operation-store";
import { milestoneLocked } from "./milestone";
import { TicketSummary } from "./TicketSummary";
import "./planning.css";

type Props = {
  db: Workspace;
  tickets: Row[];
  milestones: Row[];
  open: (ticket: Row) => void;
  refresh?: WorkspaceRefresh;
  onSaved: (row: Row) => void;
};

export function PlanningBoard({ db, tickets, milestones, open, refresh, onSaved }: Props) {
  const [target, setTarget] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  const [announcement, announce] = useState("");
  const dragged = useRef<Row | null>(null);
  const lanes = [...milestones.map(({ id, name }) => ({ id, name })), { id: "", name: t("Unassigned tickets") }];
  const groups = new Map(lanes.map(lane => [lane.id, [] as Row[]]));
  for (const ticket of tickets) groups.get(ticket.milestone || "")?.push(ticket);

  async function move(row: Row, lane: typeof lanes[number]) {
    if (!row.project || (row.milestone || "") === lane.id || milestoneLocked(row, db.runs) ||
      operations.locked([projectResource(row.project)])) return;
    setFailure("");
    const fields = { milestone: lane.id };
    try {
      await mutateRecord({
        kind: "tickets", project: row.project, row, action: "save", fields, refresh: refresh || (async () => {}),
        write: () => request<Row>("tickets/" + encodeURIComponent(row.id), "PATCH", {
          revision: row.revision, changes: fields,
        }),
        confirmed: saved => { if (saved) onSaved(saved); },
        settled: () => {
          announce(t("{name} moved to {lane}.", {name:row.name,lane:lane.name}));
          requestAnimationFrame(() => document.querySelector<HTMLElement>(
            `.planning-board [data-ticket="${CSS.escape(row.id)}"] .ticket-name`,
          )?.focus());
        },
      });
    } catch (error) {
      setFailure(errorText(error));
    }
  }
  function endDrag() {
    dragged.current = null;
    setTarget(null);
  }

  return <>
    <p className="planning-help">{t("Drag a ticket or choose Move to change its milestone. Active work stays in place.")}</p>
    <span className="sr-only" role="status">{announcement}</span>
    {failure && <Alert role="alert" color="red" mb="sm">{failure} <button type="button" className="link"
      onClick={() => void refresh?.().then(() => setFailure(""))}>{t("Reload records")}</button></Alert>}
    <div className="board planning-board">
      {lanes.map(lane => {
        const members = groups.get(lane.id)!;
        return <section key={lane.id} className="lane" aria-label={lane.name} data-milestone={lane.id}
          data-drop={target === lane.id || undefined}
          onDragOver={event => {
            if (!dragged.current || (dragged.current.milestone || "") === lane.id) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setTarget(lane.id);
          }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setTarget(null); }}
          onDrop={event => {
            event.preventDefault();
            if (dragged.current) void move(dragged.current, lane);
            endDrag();
          }}>
          <h2>{lane.name}<small>{members.length}</small></h2>
          <div className="lane-tickets">
            {!members.length && <p className="planning-empty">{t("Drop tickets here")}</p>}
            {members.map(ticket => {
              const active = milestoneLocked(ticket, db.runs);
              const locked = active || operations.locked([projectResource(ticket.project || "")]);
              return <article key={ticket.id} data-ticket={ticket.id} className="tile" draggable={!locked}
                onDragStart={event => {
                  if (locked || (event.target as HTMLElement).closest("button:not([data-drag-title])")) {
                    event.preventDefault();
                    return;
                  }
                  dragged.current = ticket;
                  event.dataTransfer.setData("text/plain", ticket.id);
                  event.dataTransfer.effectAllowed = "move";
                }}
                onDragEnd={endDrag}>
                <TicketSummary ticket={ticket} db={db} open={open} status metadata="role" />
                <div className="ticket-actions">
                  {active ? <small title={t("Finish active work before moving this ticket.")}>{t("Locked")}</small> :
                    <Menu position="bottom-end" withinPortal shadow="sm">
                      <Menu.Target><button type="button" className="link" disabled={locked || lanes.length < 2}
                        aria-label={t("Move {name} to a milestone", {name:ticket.name})}>{t("Move")}</button></Menu.Target>
                      <Menu.Dropdown><Menu.Label>{t("Move to")}</Menu.Label>
                        {lanes.filter(other => other.id !== lane.id).map(other =>
                          <Menu.Item key={other.id} onClick={() => void move(ticket, other)}>{other.name}</Menu.Item>)}
                      </Menu.Dropdown>
                    </Menu>}
                </div>
              </article>;
            })}
          </div>
        </section>;
      })}
    </div>
  </>;
}
