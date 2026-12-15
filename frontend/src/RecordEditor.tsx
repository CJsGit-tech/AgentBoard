import { t } from "./i18n";
import { workspacePath } from "./model";
import { useEditorWorkspace } from "./features/workspace/editor-workspace";
import { OperationFeedback, useOperationLock } from "./features/operations/Operations";
import { operations, conflicts, inFlight } from "./features/operations/operation-store";
import { mutateRecord, recordResources, type RecordAction } from "./features/operations/record-mutation";
import type { WorkspaceRefresh } from "./model";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Group,
  Menu,
  Modal,
  NativeSelect,
  MultiSelect,
  Stack,
  Tabs,
  TextInput,
  Textarea,
} from "@mantine/core";
import { ReviewHistory } from "./features/monitoring/ReviewHistory";
import { useActivityPage, ActivityPageContents } from "./features/monitoring/activity-page";
import { Empty, History, Item, Tag } from "./Common";
import RichTextEditor from "./features/documents/RichTextEditor";
import { Markdown } from "./features/documents/Markdown";
import { TicketSummary } from "./features/tickets/TicketSummary";
import { TicketReader } from "./features/tickets/TicketReader";
import { CriteriaEditor } from "./features/tickets/CriteriaEditor";
import { milestoneLocked, ticketsForMilestone } from "./features/tickets/milestone";
import { ProjectResources } from "./ProjectResources";
import { ProjectDeletion } from "./ProjectDeletion";
import { RunReport } from "./features/monitoring/RunReport";
import { describeWithHelp, InfoHelp } from "./features/help/InfoHelp";
import "./features/forms/actions.css";
import "./features/forms/editor.css";
import { SubmissionGate } from "./formActions";
import {
  type Workspace,
  type Row,
  type Kind,
  type Editor,
  type LastRun,
  type TicketCriterion,
  ApiError,
  errorText,
  single,
  nameOf,
  options,
  statuses,
  runStates,
  request,
  stamp,
  documentTypes,
  workTypes,
  latestEditor,
  projectTags,
  currentReview,
} from "./model";

type Draft = Record<string, string | string[] | TicketCriterion[]>;
/** Design Profile V5 decision D: per-project KPI targets and their agreed defaults. */
const KPI_TARGETS = [
  { key: "target_completion", label: "Completion", unit: "%", min: 0, max: 100, step: 1, fallback: 100 },
  { key: "target_evidence", label: "Evidence coverage", unit: "%", min: 0, max: 100, step: 1, fallback: 90 },
  { key: "target_run_success", label: "Run success", unit: "%", min: 0, max: 100, step: 1, fallback: 95 },
  { key: "target_median_hours", label: "Median time to last update", unit: "h or less", min: 0.25, max: 720, step: 0.25, fallback: 4 },
] as const;
function NumberField({ label, unit, min, max, step, value, onChange }: { label: string; unit: string; min: number; max: number; step: number; value: string; onChange: (value: string) => void }) {
  return <label className="kpi-target"><span>{t(label)}</span>
    <span className="kpi-target__input"><input type="number" required inputMode="decimal" min={min} max={max} step={step} value={value} onChange={e => onChange(e.currentTarget.value)} /><small>{t(unit)}</small></span>
  </label>;
}
function EditorSection({ label, children, settings }: { label: string; children: ReactNode; settings?: boolean }) {
  return (
    <details className="editor-section">
      <summary>
        {settings && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <path d="M3 6h3m5 0h10M3 12h10m5 0h3M3 18h4m5 0h9"/>
          <circle cx="8.5" cy="6" r="2.25"/><circle cx="15.5" cy="12" r="2.25"/><circle cx="9.5" cy="18" r="2.25"/>
        </svg>}
        {label}
        <svg className="editor-disclosure" width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7.5 5 5 5-5 5"/></svg>
      </summary>
      <Stack gap="sm">{children}</Stack>
    </details>
  );
}

// Keep native validation reachable even when an edited section has been folded.
function revealInvalid(event: FormEvent<HTMLFormElement>) {
  let section = (event.target as HTMLElement).closest("details");
  while (section) {
    section.open = true;
    section = section.parentElement?.closest("details") ?? null;
  }
}

const pendingDrafts = new Map<string, {initial:Draft;draft:Draft}>();
function fields(
  kind: Kind,
  r: Partial<Row>,
  project: string,
  db: Workspace,
): Draft {
  const base = { name: r.name || "" };
  switch (kind) {
    case "projects":
      return { ...base, description: r.description || "", checkout_path: r.checkout_path || "",
        ...Object.fromEntries(KPI_TARGETS.map(t => [t.key, String(r[t.key] ?? t.fallback)])) };
    case "milestones":
      return { ...base, project, description: r.description || "" };
    case "roles":
      return {
        ...base,
        project,
        description: r.description || "",
        instructions: r.instructions || "",
        skills: r.skills || "",
      };
    case "documents":
      return {
        ...base, project, tags: r.tags || [], description: r.description || "",
        document_type: r.document_type || "unclassified", content: r.content || "",
        source_documents: r.source_documents || [],
      };
    case "tickets":
      return {
        ...base,
        project,
        tags: r.tags || [],
        milestone: r.milestone || "",
        description: r.description || "",
        role: r.role || "",
        status: r.status || "Planned",
        due: r.due || "",
        documents: r.documents || [],
        output_documents: r.output_documents || [],
        criteria: r.criteria || [],
        work_type: r.work_type || "UNCLASSIFIED",
        execution_role: r.execution_role || "",
        outcome: r.outcome || "",
        check: r.check || [],
        run: r.run || "",
      };
    case "runs":
      return {
        ...base,
        project,
        agent: r.agent || "Codex",
        status: r.status || "Running",
        ticket: r.ticket || "",
        note: r.note || "",
        mode: r.mode || "Edit",
      };
  }
}
type Props = {
  db: Workspace;
  editor: Editor;
  scope: string;
  close: () => void;
  open: (s: Editor) => void;
  refresh: WorkspaceRefresh;
  inline?: boolean;
};
export function RecordEditor({
  db: parentDB,
  editor,
  scope,
  close: closeParent,
  open,
  refresh,
  inline = false,
}: Props) {
  const { kind: k, row } = editor;
  const creatingProject = k === "projects" && !row;
  const sourceInputId = useId(), sourceHelpId = useId();
  const opener=useRef(document.activeElement as HTMLElement|null);
  function close(){
    closeParent();
    requestAnimationFrame(()=>{
      if(opener.current?.isConnected)opener.current.focus({preventScroll:true});
      else if(document.activeElement===document.body){
        const heading=document.querySelector<HTMLElement>("main h1,main h2");
        heading?.setAttribute("tabindex","-1");heading?.focus({preventScroll:true});
      }
    });
  }
  const initialProject = row?.project || editor.project || scope || parentDB.projects[0]?.id || "";
  const draftKey=k+":"+(row?.id||initialProject);
  const retained=pendingDrafts.get(draftKey);
  const [initial, setInitial] = useState(() => retained?.initial || fields(k, row || editor.seed || {}, initialProject, parentDB)),
    [draft, setDraft] = useState<Draft>(retained?.draft || initial);
  const p = String(draft.project || "");
  const project = k === "projects" ? row?.id || "" : p || initialProject;
  const needsProject = !!project && !parentDB.projects.some(item => item.id === project && !item.summary);
  const related = useEditorWorkspace(needsProject ? workspacePath(project) : undefined);
  const directory = useEditorWorkspace(!row && k !== "projects" ? workspacePath("") : undefined);
  const db = related.data || parentDB;
  const projectOptions = directory.data?.projects || parentDB.projects;
  const waitingForProject = needsProject && !related.data;
  const mounted=useRef(true);
  useEffect(()=>()=>{mounted.current=false;},[]);
  const [localBusy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [conflict, setConflict] = useState(false);
  const resources = recordResources(k, project, row);
  const locked = useOperationLock(resources);
  const busy = localBusy || locked;
  const repairable=locked&&!operations.getSnapshot().some(op=>conflicts(op.resources,resources)&&inFlight(op));
  function retainDraft(){pendingDrafts.set(draftKey,{initial,draft});}
  function savedAndClose(){pendingDrafts.delete(draftKey);if(mounted.current)close();}
  const [discard, setDiscard] = useState<{ action: () => void } | null>(null);
  const [editorRole, setEditorRole] = useState("");
  const existingRun = k === "runs" && !!row;
  const existingTicket = k === "tickets" && !!row;
  const [panel, setPanel] = useState<string | null>(editor.panel || (existingRun || existingTicket ? "Summary" : "Details"));
  const [confirmProjectDeletion, setConfirmProjectDeletion] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const editedField = useRef<HTMLElement | null>(null);
  const recordForm=useRef<HTMLFormElement>(null),actionBar=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{const bar=actionBar.current,form=recordForm.current;if(!bar||!form)return;const measure=()=>form.style.setProperty("--record-actions-height",bar.getBoundingClientRect().height+"px");measure();const observer=new ResizeObserver(measure);observer.observe(bar);return()=>observer.disconnect();},[panel]);
  const mutationGate=useRef(new SubmissionGate());
  function cancelProjectDeletion() {
    setConfirmProjectDeletion(false);
    requestAnimationFrame(() => deleteButton.current?.focus());
  }
  const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
  useEffect(() => {
    if (!dirty && !busy) return;
    function beforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    function beforeNavigate(e: Event) {
      if (repairable) { retainDraft(); return; }
      if (busy || (dirty && !window.confirm(t("Discard your unsaved changes?")))) {
        e.preventDefault();
        requestAnimationFrame(() => editedField.current?.focus());
      }
    }
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("agentboard:before-navigate", beforeNavigate);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("agentboard:before-navigate", beforeNavigate);
    };
  }, [dirty, busy, repairable, draft]);
  function leave(action: () => void) {
    if(repairable){retainDraft();action();return;}
    if (!busy) {
      if (dirty) { if (document.activeElement?.matches("input,textarea,select,[contenteditable]")) editedField.current = document.activeElement as HTMLElement; setDiscard({ action }); }
      else action();
    }
  }
  const current = (key: string) => String(draft[key] ?? "");
  const set = (key: string, v: string | string[] | TicketCriterion[]) => {
    if (!operations.locked(resources)) setDraft((d) => ({ ...d, [key]: v }));
  };
  const choices = (kind: Kind) =>
    options(db[kind].filter((r) => r.project === p));
  const availableTags = projectTags(db.documents.filter(doc => doc.project === p))
    .filter(entry => entry.state === "Active").map(entry => entry.id);
  const live = row ? db[k].find((r) => r.id === row.id) : undefined;
  const lockedMilestone = k === "tickets" && !!row && milestoneLocked(live || row, db.runs);
  const [baseRevision, setBaseRevision] = useState(row?.revision);
  const stale = !!row && live?.revision !== baseRevision;
  async function saveTicketCheck(id: string, result: LastRun | null, confirmed?: () => void) {
    if (k !== "tickets" || !live || stale || dirty || operations.locked(resources)) return;
    const criteria = (live.criteria || []).map(check => check.id === id ? { ...check, last_run: result } : check);
    try {
      setError("");
      await mutateRecord({
        kind: "tickets", project, row: live, action: "save", fields: { criteria }, refresh,
        write: () => request("tickets/" + encodeURIComponent(live.id), "PATCH", {
          revision: live.revision, changes: { criteria },
        }),
        confirmed: saved => {
          if (!mounted.current || !saved) return;
          setBaseRevision(saved.revision);
          setInitial(previous => ({ ...previous, criteria: saved.criteria || [] }));
          setDraft(previous => ({ ...previous, criteria: saved.criteria || [] }));
          confirmed?.();
        },
      });
    } catch (err) {
      setError(errorText(err));
      setConflict(err instanceof ApiError && (err.status === 404 || err.status === 409));
    }
  }
  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (waitingForProject || mutationGate.current.busy || operations.locked(resources)) return;
    if (stale) { setError(t("Load the latest revision before saving. Your draft is still here.")); return; }
    if (
      !current("name").trim() ||
      (k === "documents" && !current("content").trim())
    ) {
      setError(t("Complete the required fields."));
      requestAnimationFrame(() => (document.querySelector<HTMLElement>("[data-record-form] :invalid") || document.querySelector<HTMLElement>("[data-record-form] .rte-editable, [data-record-form] .rte-source"))?.focus());
      return;
    }
    if ((k === "projects" ? parentDB.projects : db[k]).some(other => other.id !== row?.id && (k === "projects" || other.project === p) && other.name.trim().toLocaleLowerCase() === current("name").trim().toLocaleLowerCase())) { setError(t("A {kind} with this name already exists. Choose another name.", { kind: t(single[k]) })); return; }
    const changes = Object.fromEntries(
      Object.entries(draft)
        .filter(
          ([key, value]) =>
            !row || JSON.stringify(initial[key]) !== JSON.stringify(value),
        )
        .map(([key, value]) => [
          key,
          key.startsWith("target_") && typeof value === "string" ? Number(value) : typeof value === "string" && key !== "content" ? value.trim() : value,
        ]),
    );
    if (row && Object.keys(changes).length === 0) {
      close();
      return;
    }
    const actorQuery = editorRole ? "?editor_role_id=" + encodeURIComponent(editorRole) : "";
    await execute(() =>
      row
        ? request(k + "/" + encodeURIComponent(row.id) + actorQuery, "PATCH", {
            revision: baseRevision,
            changes,
          })
        : request(k + actorQuery, "POST", changes), "save", changes);
  }
  async function execute(mutate: () => Promise<import("./model").Row | void>, action: RecordAction = "save", values: Record<string,unknown> = {}) {
    if (operations.locked(resources)) return;
    return mutationGate.current.run(async () => {
      setBusy(true); setError("");
      try {
        await mutateRecord({kind:k,project,row,fields:values,previousIds:db[k].map(item=>item.id),action,write:mutate,refresh,confirmed:savedAndClose});
      } catch (err) {
        setError(errorText(err));
        setConflict(err instanceof ApiError && (err.status===404 || (err.status===409 && err.message.includes("revision"))));
        requestAnimationFrame(()=>editedField.current?.focus());
      } finally { setBusy(false); }
    });
  }

  function input(
    key: string,
    label: string,
    multiline = false,
    required = false,
  ) {
    const props = {
      label: t(label),
      "data-autofocus": !row && key === "name" ? true : undefined,
      required,
      value: current(key),
      onChange: (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
      ) => set(key, e.currentTarget.value),
    };
    return multiline ? (
      <Textarea {...props} autosize minRows={creatingProject ? 2 : 3} maxRows={14} />
    ) : (
      <TextInput {...props} />
    );
  }
  function select(
    key: string,
    label: string,
    data: (string | { value: string; label: string; disabled?: boolean })[],
    required = false,
  ) {
    return (
      <NativeSelect
        label={t(label)}
        required={required}
        value={current(key)}
        onChange={(e) => set(key, e.currentTarget.value)}
        data={data.map(option => {
          if (typeof option === "string") return { value: option, label: t(option) };
          // Preserve user-entered role and ticket names, even when they match UI strings.
          if ((key === "role" || key === "ticket") && option.value) return option;
          return { ...option, label: t(option.label) };
        })}
      />
    );
  }
  const links: { kind: Kind; row: Row; label: string }[] = [];
  if (row && (k === "roles" || k === "milestones")) {
    const tickets = k === "milestones" ? ticketsForMilestone(db.tickets, row) : db.tickets.filter(t => t.project === row.project && t.role === row.id);
    tickets.forEach(t => links.push({kind:"tickets",row:t,label:"Ticket"}));
  }
  if (row && k === "tickets") {
    db.runs.filter((r) => r.ticket === row.id)
      .forEach((r) => links.push({ kind: "runs", row: r, label: "Run" }));
  }
  const relations = [
    { field: "documents", label: "Context" },
    { field: "output_documents", label: "Output" },
  ] as const;
  if (row && (k === "tickets" || k === "documents")) {
    for (const { field, label } of relations) {
      if (k === "tickets") {
        db.documents.filter((d) => row[field]?.includes(d.id))
          .forEach((r) => links.push({ kind: "documents", row: r, label }));
      } else {
        db.tickets.filter((t) => t[field]?.includes(row.id))
          .forEach((r) => links.push({ kind: "tickets", row: r, label }));
      }
    }
  }
  if (row && k === "runs") {
    const ticket = db.tickets.find((t) => t.id === row.ticket);
    if (ticket) links.push({ kind: "tickets", row: ticket, label: "Ticket" });
  }
  const actions = (
    <div ref={actionBar} className="record-actionbar">
      <Button type="button" variant="default" onClick={() => leave(close)} disabled={busy&&!repairable}>{t(repairable ? "Close editor" : "Cancel")}</Button>
        {row && <Menu position="bottom-end"><Menu.Target><Button ref={deleteButton} type="button" variant="default" disabled={busy}>{t("More actions")}</Button></Menu.Target><Menu.Dropdown>
          <Menu.Item
            type="button"
            color="red"
            disabled={busy || stale || lockedMilestone}
            onClick={() => {
              if (k === "projects") {
                setConfirmProjectDeletion(true);
                return;
              }
              if (k === 'documents' && currentReview(db, row.id)?.operation !== 'Delete') {
                void operations.run({resources,label:t("Requesting removal review"),completed:t("Review requested"),
                  write:()=>request('reviews/start/documents/'+row.id,'POST',{revision:row.revision,operation:'Delete',request:'Remove '+row.name+' from the project requirements.'}),
                  reconcile:async()=>{const data=await request<Workspace>(workspacePath(p));if(!data.reviews.some(v=>v.subject===row.id&&!v.superseded&&v.operation==='Delete'))throw Error(t('Review not confirmed'));},
                  sync:()=>refresh(data=>data.reviews.some(v=>v.subject===row.id&&!v.superseded&&v.operation==='Delete')),
                  confirmed:()=>setError(t('Ask your agent to check the linked documents before removal. Findings and your scope decision are logged in Runs & activity.'))
                }).catch(err=>setError(errorText(err)));
                return;
              }
              void execute(() =>
                request(
                  k +
                    "/" +
                    encodeURIComponent(row.id) +
                    "?revision=" +
                    row.revision,
                  "DELETE",
                ), "delete",
              );
            }}
          >
            {t(k === "projects" ? "Delete project" : "Delete")}
          </Menu.Item>
        </Menu.Dropdown></Menu>}
        <Button
          className="save"
          type="submit"
          loading={busy}
          disabled={waitingForProject || busy || stale}
        >
          {k === "runs" ? t("Save report") : t("Save {kind}", { kind: t(single[k]) })}
        </Button>
    </div>
  );
  const showHistory = panel === "History" || (existingRun && panel === "Summary");
  const history = useActivityPage(row && showHistory ? (k === "projects" ? row.id : row.project) : undefined,
    {record: row?.id || "", action: panel === "Summary" ? "Created" : ""}, db.activity_count);
  return (
    <RecordSurface
      inline={inline}
      sheet={creatingProject}
      opened
      onClose={() => {
        if (confirmProjectDeletion) {
          if(repairable)leave(close);else if (!busy) cancelProjectDeletion();
        } else {
          leave(close);
        }
      }}
      title={confirmProjectDeletion ? t("Permanently delete project?") : existingRun && panel !== "Details" ? t("Run report") : existingTicket && panel !== "Details" ? row.name : t(row ? "Edit {kind}" : "New {kind}", { kind: t(single[k]) })}
      position="right"
      size={existingTicket ? "min(560px, 100vw)" : "min(490px, 95vw)"}
      withOverlay={!existingTicket}
      classNames={{content: existingTicket ? "ticket-panel editor-surface" : "editor-surface"}}
      padding="lg"
      closeButtonProps={{ "aria-label": t("Close editor") }}
      overlayProps={{ backgroundOpacity: 0.16, color: "#243b62", blur: 4 }}
    >
      {!inline && <OperationFeedback />}
      {waitingForProject && !related.error && <p role="status">{t("Loading project details…")}</p>}
      {(related.error || directory.error) && <Alert color="red" role="alert">
        {related.error || directory.error} <button className="link" onClick={related.error ? related.retry : directory.retry}>{t("Retry")}</button>
      </Alert>}
      {confirmProjectDeletion && row ? <ProjectDeletion
        id={row.id}
        busy={busy}
        setBusy={setBusy}
        cancel={cancelProjectDeletion}
        row={row}
        refresh={refresh}
        deleted={savedAndClose}
      /> : <>
      {row && k === "tickets" && panel === "Details" && <TicketSummary db={db} ticket={row} status/>}
      {discard && (
        <Alert role="alert" color="yellow" title={t("Discard your unsaved changes?")} mb="md">
          <Group>
            <Button size="xs" onClick={() => { setDiscard(null); requestAnimationFrame(() => editedField.current?.focus()); }}>
              {t("Keep editing")}
            </Button>
            <Button variant="subtle" size="xs" onClick={discard.action}>
              {t("Discard changes")}
            </Button>
          </Group>
        </Alert>
      )}
      {error && (
        <Alert color="red" mb="md" role="alert">
          {error}
        </Alert>
      )}
      {(conflict || stale) && (
        <Alert color="yellow" mb="md">
          {t("This record changed since you opened it. Your draft is still here.")}
          {live && (
            <Button
              size="compact-xs"
              variant="subtle"
              onClick={() => leave(() => open({ kind: k, row: live }))}
            >
              {t("Load latest version")}
            </Button>
          )}
        </Alert>
      )}
      <Tabs value={panel} onChange={setPanel} keepMounted={false} className="editor-tabs">
        {row && <Tabs.List>
          {(existingRun || existingTicket) && <Tabs.Tab value="Summary">{t("Summary")}</Tabs.Tab>}
          {existingTicket && <><Tabs.Tab value="Context">{t("Context")}</Tabs.Tab><Tabs.Tab value="Outputs">{t("Outputs")}</Tabs.Tab><Tabs.Tab value="Runs">{t("Runs")}</Tabs.Tab></>}
          {!existingTicket && <Tabs.Tab value="Details">{t(existingRun ? "Edit report" : "Details")}</Tabs.Tab>}
          {!existingTicket && <Tabs.Tab value="Links">{t("Links")}</Tabs.Tab>}<Tabs.Tab value="History">{t("History")}</Tabs.Tab>
          {existingTicket && <Tabs.Tab value="Details" className="editor-tab-edit">{t("Edit")}</Tabs.Tab>}
        </Tabs.List>}
        {existingRun && row && <Tabs.Panel value="Summary">
          <ActivityPageContents page={history}>
          <RunReport db={db} run={live || row} history={history.items} openTicket={ticket => leave(() => open({kind: "tickets", row: ticket}))} />
          </ActivityPageContents>
        </Tabs.Panel>}
        {existingTicket && row && (["Summary", "Context", "Outputs", "Runs"] as const).map(view => <Tabs.Panel key={view} value={view}>
          <TicketReader db={db} ticket={live || row} view={view} saveCheck={saveTicketCheck} checksDisabled={busy || stale || dirty} openRun={run => leave(() => open({kind: "runs", row: run}))} />
        </Tabs.Panel>)}
      <Tabs.Panel value="Details">
      {k !== "projects" && !db.projects.length ? (
        <>
          <Empty>{t("Create a project first.")}</Empty>
          <Button onClick={() => open({ kind: "projects" })}>
            {t("New project")}
          </Button>
        </>
      ) : (
        <form ref={recordForm} data-record-form onInvalidCapture={revealInvalid} onSubmit={submit} onFocusCapture={event=>{if((event.target as HTMLElement).matches("input,textarea,select,[contenteditable]"))editedField.current=event.target as HTMLElement;}}>
          {!creatingProject && actions}
          <fieldset aria-busy={busy} disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
          <legend className="sr-only">{t("Record fields")}</legend><Stack gap="sm">
            {k !== "projects" &&
              (row || (p === scope && projectOptions.length === 1 && projectOptions[0].id === p) ? (
                <small>{t("Project")} · {nameOf(db, "projects", p)}</small>
              ) : (
                <NativeSelect
                  label={t("Project")}
                  required
                  value={p}
                  onChange={(e) => {
                    const next = e.currentTarget.value;
                    setEditorRole("");
                    setDraft((d) => ({
                      ...d,
                      project: next,
                      ...("tags" in d ? { tags: [] } : {}),
                      ...("source_documents" in d ? { source_documents: [] } : {}),
                      ...(k === "tickets"
                        ? {
                            milestone:
                              db.milestones.find((m) => m.project === next)
                                ?.id || "",
                            role: "",
                            documents: [],
                            output_documents: [],
                            criteria: [],
                          }
                        : k === "runs"
                          ? { ticket: "" }
                          : {}),
                    }));
                  }}
                  data={options(projectOptions)}
                />
              ))}
            {input("name", "Name", false, true)}
            {k === "documents" && select("document_type", "Document type", documentTypes)}
            {k === "tickets" && row && select("work_type", "Ticket type", workTypes)}
            {"description" in draft &&
              input("description", "Description", true)}
            {k === "projects" && <EditorSection settings label={t("Advanced settings")}>
              {input("checkout_path", "Local checkout path (optional)")}
              <fieldset className="kpi-targets">
                <legend>{t("Dashboard targets")}</legend>
                <p className="kpi-targets__hint">{t("The scorecard compares this project with these targets. Defaults: 100%, 90%, 95% and 4 hours.")}</p>
                <div className="kpi-targets__grid">{KPI_TARGETS.map(t => <NumberField key={t.key} label={t.label} unit={t.unit} min={t.min} max={t.max} step={t.step}
                  value={current(t.key)} onChange={value => set(t.key, value)} />)}</div>
              </fieldset>
            </EditorSection>}
            {k === "roles" &&
              <>
                {input("instructions", "Reusable instructions", true)}
                <EditorSection label={t("Allowed skills")}>
                  {input("skills", "Skills (one per line)", true)}
                </EditorSection>
              </>}
            {k === "documents" && <RichTextEditor disabled={busy} value={current("content")} onChange={value=>set("content",value)} render={text=><Markdown text={text} graphs={false}/>} invalid={!!error&&!current("content").trim()}/>}
            {k === "tickets" && (
              <>
                <NativeSelect label={t("Milestone")} required={!row} disabled={lockedMilestone}
                  description={lockedMilestone ? t("Locked while work is in progress.") :
                    !row && !choices("milestones").length ? t("Create a milestone before adding a ticket.") : undefined}
                  value={current("milestone")} onChange={e => set("milestone", e.currentTarget.value)}
                  data={[{ value: "", label: row ? t("Unassigned") : t("Choose a milestone") }, ...choices("milestones")]} />
                {row ? <>
                  {select("status", "Status", statuses)}
                  {input("outcome", "Outcome (one sentence people read)")}
                </> : <EditorSection label={t("Type, status and outcome")}>
                  {select("work_type", "Ticket type", workTypes)}
                  {select("status", "Status", statuses)}
                  {input("outcome", "Outcome (one sentence people read)")}
                </EditorSection>}
                <EditorSection label={t("Assignment and schedule")}>
                  {select("role", "Assigned role", [
                    { value: "", label: "Unassigned" },
                    ...choices("roles"),
                  ])}
                  <TextInput
                    label={t("Due date")}
                    type="date"
                    value={current("due")}
                    onChange={(e) => set("due", e.currentTarget.value)}
                  />
                  {select("execution_role", "Execution role", [{ value: "", label: "Unspecified" }, "FE", "BE"])}
                </EditorSection>
                <EditorSection label={t("Test steps and command")}>
                  <Textarea label={t("Check it (one step per line)")} autosize minRows={2} maxRows={10}
                    value={(draft.check as string[]).join("\n")}
                    onChange={(e) => set("check", e.currentTarget.value.split("\n"))} />
                  {input("run", "Test command")}
                </EditorSection>
                {choices("documents").length > 0 && <EditorSection label={t("Linked documents")}>
                  {relations.map(({ field, label }) => (
                  <Checkbox.Group
                    key={field}
                    label={t(label + " documents")}
                    description={field === "documents" ? t("Requirements and approved inputs.") : t("Reports and captures produced by the work.")}
                    value={draft[field] as string[]}
                    onChange={(value) => set(field, value)}
                  >
                    <Stack gap={5} mt={5}>
                      {choices("documents").map((d) => (
                        <Checkbox key={d.value} value={d.value} label={d.label} />
                      ))}
                    </Stack>
                  </Checkbox.Group>
                ))}
                </EditorSection>}
                <CriteriaEditor documents={db.documents.filter(document => document.project === p)}
                  outputIds={draft.output_documents as string[]} value={draft.criteria as TicketCriterion[]} onChange={value => set("criteria", value)} />
              </>
            )}
            {k === "runs" && (
              <>
                {select("agent", "Agent", [
                  "Codex",
                  "Claude",
                  ...(row?.agent === "InApp Assistant" ? [{ value: row.agent, label: row.agent, disabled: true }] : []),
                ])}
                {select('mode', 'Run mode', ['Edit', 'Read only'])}
                {select("ticket", "Linked ticket", [
                  { value: "", label: "Project-level run" },
                  ...choices("tickets"),
                ])}
                {select("status", "Reported status", runStates)}
                {input("note", "Latest report", true)}
                {row?.updated && (
                  <small>{t("Last report")} · {stamp(row.updated)}</small>
                )}
              </>
            )}
            {(row || ("tags" in draft && (draft.tags.length > 0 || availableTags.length > 0)) || (k === "documents" && (choices("documents").length > 0 || choices("roles").length > 0)) ||
              (k === "tickets" && choices("roles").length > 0)) && (
              <EditorSection label={t(k === "documents" ? "Sources and details" : "Record details")}>
                {row && (k === "tickets" || k === "documents") && (
                  <Stack gap={2}>
                    <small>{t("Created at")} · {stamp(row.created_at)}</small>
                    <small>{t("Updated at")} · {stamp(row.updated_at)}</small>
                    <small>{row.latest_edit_role ? t("Latest edit role") : t("Latest editor")} · {latestEditor(row)}</small>
                  </Stack>
                )}
                {k === 'documents' && <div><div className="field-info"><label htmlFor={sourceInputId}>{t("Source documents")}</label><InfoHelp label={t("source documents")} id={sourceHelpId}>{t("Changes to these documents trigger an impact review.")}</InfoHelp></div><MultiSelect id={sourceInputId} ref={describeWithHelp(sourceHelpId)} searchable
                  data={choices('documents').filter(doc => doc.value !== row?.id)} value={draft.source_documents as string[]} onChange={value => set('source_documents', value)} /></div>}
                {"tags" in draft && (availableTags.length || draft.tags.length) ? (
                  <MultiSelect label={t("Managed tags")} searchable data={[...new Set([...availableTags, ...(draft.tags as string[])])]}
                    value={draft.tags as string[]} onChange={v => set("tags", v)} />
                ) : null}
                {row && <a href={`#${k}/${row.id}`}>{t("Record link")}</a>}
                {(k === "tickets" || k === "documents") && choices("roles").length > 0 && (
                  <NativeSelect
                    label={t("Edit as role")}
                    value={editorRole}
                    onChange={(e) => setEditorRole(e.currentTarget.value)}
                    data={[{ value: "", label: t("No project role") }, ...choices("roles")]}
                  />
                )}
              </EditorSection>
            )}
          </Stack>
          </fieldset>
          {creatingProject && actions}
        </form>
      )}
      {k === "projects" && row && !waitingForProject &&
        <EditorSection label={t("Project resources")}><ProjectResources db={db} project={row.id}/></EditorSection>}
      </Tabs.Panel>
      {row && <>
        <Tabs.Panel value="Links">
          <h3 className="detail">{t("Linked records")}</h3>
          {!links.length && <Empty>{t("No linked records.")}</Empty>}
          {links.map((link) => link.kind === "tickets" ? <div className="log" key={link.label+link.row.id}><small>{t(link.label)}</small><TicketSummary db={db} ticket={link.row} open={()=>leave(()=>open(link))} status/></div> : (
            <Item
              key={link.label + link.row.id}
              row={link.row}
              onClick={() => link.kind === "documents"
                ? (location.hash = "documents/" + link.row.id)
                : leave(() => open(link))}
              left={<small>{t(link.label)}</small>}
              right={link.row.status ? <Tag value={link.row.status} /> : null}
            />
          ))}
        </Tabs.Panel>
        <Tabs.Panel value="History">
          <h3 className="detail">{t("Change history")}</h3>
          {row?.project && (k === "tickets" || k === "documents") && <ReviewHistory key={row.id} project={row.project} subject={row.id} />}
          <ActivityPageContents page={history}>
          {history.items.map((l) => (
            <History key={l.id} entry={l} db={db} />
          ))}
          {!history.items.length && <Empty>{t("No recorded changes.")}</Empty>}
          </ActivityPageContents>
        </Tabs.Panel>
      </>}
      </Tabs>
      </>}
    </RecordSurface>
  );
}

function RecordSurface({ inline, sheet, children, ...props }: React.ComponentProps<typeof Drawer> & {inline?: boolean; sheet: boolean}) {
  if (inline) return <section className="inline-record editor-surface" aria-label={String(props.title || t("Record editor"))}>{children}</section>;
  if (sheet) return (
    <Modal
      opened={props.opened}
      onClose={props.onClose}
      title={props.title}
      closeButtonProps={props.closeButtonProps}
      overlayProps={props.overlayProps}
      centered
      size={474}
      radius={22}
      padding={24}
      xOffset={12}
      yOffset={18}
      classNames={{ content: "editor-surface project-sheet" }}
    >
      {children}
    </Modal>
  );
  return <Drawer {...props}>{children}</Drawer>;
}
