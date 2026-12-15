import { t } from "../i18n";
import { useEffect, useState, useRef } from "react";
import { request, errorText } from "../model";
import { copyText } from "../copy-text";
import "./quality.css";

type Spec = {
  feature: string;
  name: string;
  expect: string;
  mode: string;
  prerequisite: string;
};
type Check = Spec & {
  id: string;
  agent: string;
  human: string;
  agentNote: string;
  humanNote: string;
  ready: boolean;
};
type Run = {
  id: string;
  name: string;
  kind: string;
  version: string;
  time: string;
  items: Check[];
  links: string[];
  approved: string | null;
  rollback: string;
  impact: { items: string[]; note: string } | null;
  history: {
    type: string;
    item?: string;
    items?: string[];
    actor: string;
    status?: string;
    at: string;
    note: string;
  }[];
};
type Board = {
  revision: number;
  templates: { id: string; name: string; items: Spec[] }[];
  runs: Run[];
};
type Action = Record<string, unknown>;
const blank = (): Spec => ({
  feature: "",
  name: "",
  expect: "",
  mode: "Both",
  prerequisite: "",
});
const passed = (i: Check) =>
  i.ready && [i.agent, i.human].every((v) => v === "Pass" || v === "N/A");
const templateName = (name: string) =>
  name === "Core checks" ? t(name) : name;
const title = (r: Run) =>
  t(r.kind) +
  " · " +
  r.version +
  " · " +
  templateName(r.name) +
  " · " +
  r.time.replace("T", " ");

export function Quality({
  project,
  bug,
}: {
  project: string;
  bug: (n: string, d: string) => void;
}) {
  const path = "projects/" + encodeURIComponent(project) + "/qa";
  const [board, setBoard] = useState<Board>(),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false);
  const [view, show] = useState(""),
    [id, choose] = useState(""),
    [version, setVersion] = useState(""),
    [kind, setKind] = useState("Feature");
  const [draft, edit] = useState<Spec[]>([blank()]);
  const [message, say] = useState("");
  const [time, setTime] = useState("");
  function open(next: string) {
    error("");
    say("");
    show(next);
  }
  async function refresh() {
    setBusy(true);
    try {
      setBoard(await request<Board>(path));
      error("");
    } catch (e) {
      error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, [project]);
  const r = board?.runs.find((x) => x.id === id) || board?.runs[0];
  async function save(a: Action) {
    if (!board || busy) return false;
    setBusy(true);
    error("");
    say("");
    try {
      const next = await request<Board>(path, "POST", {
        revision: board.revision,
        action: a,
      });
      setBoard(next);
      if (a.type === "start") {
        choose(next.runs[0].id);
        setTime("");
        show("");
      }
      if (a.type === "template") {
        show("start");
        edit([blank()]);
      }
      if (a.type === "retry")
        say(
          "Eligible checks are pending. Send the agent checks to AgentBuild and complete human checks here.",
        );
      if (a.type === "rollback") say("Rollback plan saved.");
      return true;
    } catch (e) {
      error(errorText(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="qa">
      <header>
        <h1>{t("QA & releases")}</h1>
        <div className="qa-actions">
          {((!view && r) || err) && (
            <button
              className="qa-refresh"
              type="button"
              aria-label={t("Refresh")}
              title={t("Refresh")}
              disabled={busy}
              onClick={refresh}
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 11a8 8 0 1 0-1.4 5.6M20 5v6h-6" />
              </svg>
            </button>
          )}
          {view ? (
            <button disabled={busy} onClick={() => open("")}>
              {t("Cancel")}
            </button>
          ) : (
            r && (
              <button
                disabled={busy}
                className="primary"
                aria-label={t("New checklist")}
                title={t("New checklist")}
                onClick={() => open("start")}
              >
                <Plus />
                <span>{t("New checklist")}</span>
              </button>
            )
          )}
        </div>
      </header>
      {err && (
        <p className="qa-error" role="alert">
          {t(err)}
        </p>
      )}
      {message && (
        <p className="qa-notice" role="status">
          {t(message)}
        </p>
      )}
      {!board && !err && <p>{t("Loading checks…")}</p>}
      {board && (
        <fieldset disabled={busy} aria-busy={busy}>
          {view === "template" ? (
            <form
              className="qa-box"
              onSubmit={(e) => {
                e.preventDefault();
                void save({
                  type: "template",
                  name: new FormData(e.currentTarget).get("name"),
                  items: draft,
                });
              }}
            >
              <h2>{t("New template")}</h2>
              <div className="qa-fields">
                <label>
                  {t("Template name")}
                  <input name="name" required maxLength={240} />
                </label>
                <label>
                  {t("Start from")}
                  <select
                    defaultValue=""
                    onChange={(e) =>
                      edit(
                        board.templates
                          .find((t) => t.id === e.target.value)
                          ?.items.map((i) => ({ ...i })) || [blank()],
                      )
                    }
                  >
                    <option value="">{t("Blank")}</option>
                    {board.templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {templateName(t.name)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {draft.map((item, n) => (
                <div className="qa-spec" key={n}>
                  <strong>{t("Check {n}", { n: n + 1 })}</strong>
                  <div className="qa-fields">
                    {(
                      [
                        "feature",
                        "name",
                        "expect",
                        "prerequisite",
                        "mode",
                      ] as const
                    ).map((key, k) => {
                      const change = (v: string) =>
                        edit(
                          draft.map((row, j) =>
                            j === n ? { ...row, [key]: v } : row,
                          ),
                        );
                      return (
                        <label key={key}>
                          {
                            [
                              t("Feature"),
                              t("Action"),
                              t("Expected result"),
                              t("Preparation and how to check it"),
                              t("Verify by"),
                            ][k]
                          }
                          {key === "mode" ? (
                            <select
                              value={item.mode}
                              onChange={(e) => change(e.target.value)}
                            >
                              <option value="Both">{t("Both")}</option>
                              <option value="Agent">{t("Agent")}</option>
                              <option value="Human">{t("Human")}</option>
                            </select>
                          ) : (
                            <input
                              required={key !== "prerequisite"}
                              maxLength={240}
                              value={item[key]}
                              onChange={(e) => change(e.target.value)}
                            />
                          )}
                        </label>
                      );
                    })}
                  </div>
                  {draft.length > 1 && (
                    <button
                      type="button"
                      onClick={() => edit(draft.filter((_, j) => j !== n))}
                    >
                      {t("Remove check")}
                    </button>
                  )}
                </div>
              ))}
              <div className="qa-actions">
                <button
                  type="button"
                  onClick={() =>
                    edit([
                      ...draft,
                      { ...blank(), feature: draft.at(-1)?.feature || "" },
                    ])
                  }
                >
                  {t("+ Add check")}
                </button>
                <button className="primary">{t("Save template")}</button>
              </div>
            </form>
          ) : view === "start" ? (
            <form
              key="start"
              className="qa-box"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void save({
                  type: "start",
                  version,
                  kind,
                  template: f.get("template"),
                  time: f.get("time"),
                  links: f.getAll("links"),
                });
              }}
            >
              <div className="qa-line">
                <h2>{t("New checklist")}</h2>
                <button
                  type="button"
                  className="qa-link"
                  onClick={() => open("template")}
                >
                  <Plus />
                  {t("New template")}
                </button>
              </div>
              <div className="qa-fields">
                <label>
                  {t("Type")}
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option value="Feature">{t("Feature")}</option>
                    <option
                      disabled={
                        !board.runs.some((run) => run.kind === "Feature")
                      }
                      value="Release"
                    >
                      {t("Release")}
                    </option>
                  </select>
                </label>
                <label>
                  {t("Template")}
                  <select
                    name="template"
                    defaultValue={board.templates.at(-1)?.id}
                  >
                    {board.templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {templateName(t.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Version / build")}
                  <input
                    required
                    placeholder="1.2.0 (103)"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                  />
                </label>
                <label>
                  {t("Date & time")}
                  <input
                    name="time"
                    type="datetime-local"
                    value={time}
                    onChange={(e) => setTime(e.target.value)}
                    required
                  />
                </label>
              </div>
              {kind === "Release" && (
                <>
                  <h3>{t("Include feature results")}</h3>
                  <p>
                    {t(
                      "Select feature checklists with the same version and build.",
                    )}
                  </p>
                  {board.runs
                    .filter(
                      (f) =>
                        f.kind === "Feature" && f.version === version.trim(),
                    )
                    .map((f) => (
                      <label key={f.id}>
                        <input type="checkbox" name="links" value={f.id} />
                        {title(f)}
                      </label>
                    ))}
                </>
              )}
              <button className="primary">{t("Start checklist")}</button>
            </form>
          ) : !r ? (
            <div className="qa-box qa-empty">
              <svg
                className="qa-symbol"
                viewBox="0 0 36 36"
                width="56"
                height="56"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 7H9a3 3 0 0 0-3 3v19a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3V10a3 3 0 0 0-3-3h-3" />
                <rect x="12" y="4" width="12" height="6" rx="2" />
                <path d="m12 21 4 4 8-9" />
              </svg>
              <h2>{t("Start with a feature")}</h2>
              <p>
                {t(
                  "Use Core checks or create a template. Each run keeps its own version and results.",
                )}
              </p>
              <div className="qa-actions">
                <button className="primary" onClick={() => open("start")}>
                  <Plus />
                  {t("New checklist")}
                </button>
                <button className="qa-link" onClick={() => open("template")}>
                  {t("New template")}
                </button>
              </div>
            </div>
          ) : (
            <div className="qa-box qa-sheet">
              {board.runs.length > 1 && (
                <label className="qa-history">
                  {t("Checklist history")}
                  <select
                    value={r.id}
                    onChange={(e) => {
                      choose(e.target.value);
                      say("");
                      error("");
                    }}
                  >
                    {board.runs.map((f) => (
                      <option key={f.id} value={f.id}>
                        {title(f)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Sheet
                key={r.id}
                r={r}
                board={board}
                project={project}
                go={(id) => {
                  choose(id);
                  say("");
                  error("");
                }}
                bug={bug}
                send={(a) => save({ ...a, run: r.id })}
              />
            </div>
          )}
        </fieldset>
      )}
    </section>
  );
}

function Plus() {
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M3 10h14M10 3v14" />
    </svg>
  );
}

function Sheet({
  r,
  board,
  project,
  go,
  bug,
  send,
}: {
  r: Run;
  board: Board;
  project: string;
  go: (id: string) => void;
  bug: (n: string, d: string) => void;
  send: (a: Action) => Promise<boolean>;
}) {
  // Only localize the built-in checklist and the fixed release comparison.
  const field = (i: Check, text: string, run = r) =>
    run.name === "Core checks" ||
    (run.kind === "Release" && run.items.at(-1) === i)
      ? t(text)
      : text;
  function itemName(id?: string) {
    const item = r.items.find((i) => i.id === id);
    return item && field(item, item.name);
  }
  const locked =
    !!r.approved ||
    board.runs.some((f) => f.approved && f.links.includes(r.id));
  const features = board.runs.filter((f) => r.links.includes(f.id));
  const all = [r, ...features].flatMap((f) => f.items);
  const left = all.filter((i) => !passed(i)).length;
  const pending = [r, ...features].some((f) => f.impact);
  const pre = [
    ...new Set(r.items.map((i) => i.prerequisite).filter((v) => v.trim())),
  ];
  const skipped = r.items.some((i) => [i.agent, i.human].includes("Skipped"));
  const [feedback, select] = useState(""),
    [command, copy] = useState("");
  const last = r.history[r.history.length - 1];
  const retryIds =
    last?.type === "retry"
      ? r.items
          .filter(
            (i) =>
              last.items?.includes(i.id) && i.ready && i.agent === "Pending",
          )
          .map((i) => i.id)
      : [];
  const retryCommand =
    retryIds.length && !locked
      ? "$agentbuild-v2 Review QA for " +
        project +
        ", run " +
        r.id +
        ". Retry only these skipped Agent checks and record evidence: " +
        retryIds.join(", ")
      : "";
  const release = r.kind === "Release";
  const needsPrep = !locked && (skipped || r.items.some((i) => !i.ready));
  const showResults =
    !needsPrep || r.items.some((i) => i.ready) || r.history.length > 0;
  const canDelegate =
    !locked &&
    r.items.some((i) => i.ready && !["N/A", "Skipped"].includes(i.agent));
  const approval = useRef<HTMLDialogElement>(null);
  const [copied, markCopied] = useState("");
  const [editing, review] = useState("");
  const [feedbackText, writeFeedback] = useState<Record<string, string>>({});
  const agentText = retryCommand || command;
  const featureGaps = features.some(
    (f) => f.impact || f.items.some((i) => !passed(i)),
  );
  return (
    <>
      <div className="qa-sum">
        <div className="qa-current">
          <div className="qa-line">
            <h2>{templateName(r.name)}</h2>
            <span className="qa-build">
              {t(r.kind)} · {r.version}
            </span>
          </div>
          <p role="status">
            {locked
              ? t("Locked after approval")
              : pending
                ? t("Review impact")
                : left === 1
                  ? t("1 check outstanding")
                  : left
                    ? t("{n} checks outstanding", { n: left })
                    : t("All checks passed")}
          </p>
        </div>
        <div className="qa-progress">
          <strong>
            {all.length - left} / {all.length}
          </strong>
          <progress
            max={all.length}
            value={all.length - left}
            aria-label={t("Passed checks")}
          />
        </div>
        {release && !locked && (
          <>
            <button
              className="primary"
              disabled={!!left || pending}
              onClick={() => approval.current?.showModal()}
            >
              {t("Approve release")}
            </button>
            <dialog
              ref={approval}
              aria-labelledby="qa-confirm-title"
              className="qa-approve"
            >
              <h2 id="qa-confirm-title">
                {t("Approve release")} · {r.version}
              </h2>
              <p>
                {t(
                  "Approval locks this checklist and its feature results. It does not deploy the build.",
                )}
              </p>
              <div className="qa-actions">
                <button onClick={() => approval.current?.close()}>
                  {t("Cancel")}
                </button>
                <button
                  className="primary"
                  disabled={!!left || pending}
                  onClick={() => {
                    approval.current?.close();
                    void send({ type: "approve" });
                  }}
                >
                  {t("Confirm approval")}
                </button>
              </div>
            </dialog>
          </>
        )}
      </div>
      <details className="qa-disclosure">
        <summary>{t("Build details")}</summary>
        <p>
          {t("Version / build")} · {r.version}
        </p>
        <p>
          {t("Date & time")} · {r.time.replace("T", " ")}
        </p>
      </details>
      {release && (
        <>
          <details className="qa-disclosure" open={featureGaps}>
            <summary>
              {t("Feature results")} · {features.length}
            </summary>
            {features.map((f) => (
              <div key={f.id} className="qa-feature">
                <button className="qa-link" onClick={() => go(f.id)}>
                  {templateName(f.name)} · {f.items.filter(passed).length}/
                  {f.items.length}
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 16 16"
                    stroke="currentColor"
                    fill="none"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m6 3 5 5-5 5" />
                  </svg>
                </button>{" "}
                {f.impact && t("Impact review pending")}
                {f.items
                  .filter((i) => !passed(i))
                  .map((i) => (
                    <p
                      key={i.id}
                      className={
                        [i.agent, i.human].includes("Fail")
                          ? "qa-error"
                          : undefined
                      }
                    >
                      {field(i, i.name, f)} · Agent {t(i.agent)} · {t("Human")}{" "}
                      {t(i.human)} {i.humanNote || i.agentNote}
                    </p>
                  ))}
              </div>
            ))}
          </details>
          <details className="qa-disclosure">
            <summary>{t("Rollback plan")}</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send({
                  type: "rollback",
                  note: new FormData(e.currentTarget).get("note"),
                });
              }}
            >
              <label>
                {t(
                  "Stable build, artifact location, recovery steps, limits and checks",
                )}
                <textarea
                  key={r.rollback}
                  name="note"
                  defaultValue={r.rollback}
                  readOnly={locked}
                />
              </label>
              {!locked && <button>{t("Save plan")}</button>}
            </form>
          </details>
        </>
      )}
      {r.impact && (
        <form
          className="qa-stage"
          onSubmit={(e) => {
            e.preventDefault();
            send({
              type: "confirm",
              items: new FormData(e.currentTarget).getAll("items"),
            });
          }}
        >
          <h2>{t("Confirm impact")}</h2>
          <p>{r.impact.note}</p>
          {r.items.map((i) => (
            <label key={i.id}>
              <input
                type="checkbox"
                name="items"
                defaultChecked={r.impact?.items.includes(i.id)}
                value={i.id}
              />
              {field(i, i.name)}
            </label>
          ))}
          <button>{t("Confirm rechecks")}</button>
        </form>
      )}
      {(pre.length > 0 || skipped) && (
        <details
          className="qa-disclosure qa-prep"
          key={String(needsPrep)}
          open={needsPrep}
        >
          <summary>{t("Prerequisites")}</summary>
          <form
            key={r.items.map((i) => Number(i.ready)).join("")}
            className="qa-requirements"
            onSubmit={(e) => {
              e.preventDefault();
              send({
                type:
                  (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                    "value",
                  ) || "preflight",
                ready: new FormData(e.currentTarget).getAll("ready"),
              });
            }}
          >
            <p>
              {t(
                "Check what is ready. Missing requirements skip the affected checks.",
              )}
            </p>
            {pre.map((p) => (
              <label key={p}>
                <input
                  disabled={locked}
                  name="ready"
                  type="checkbox"
                  value={p}
                  defaultChecked={r.items.some(
                    (i) => i.prerequisite === p && i.ready,
                  )}
                />
                <span>
                  {field(r.items.find((i) => i.prerequisite === p)!, p)}
                  {!showResults &&
                    r.items
                      .filter((i) => i.prerequisite === p)
                      .map((i) => <small key={i.id}>{field(i, i.name)}</small>)}
                </span>
              </label>
            ))}
            {!locked && pre.length > 0 && (
              <button
                className={skipped ? "qa-link" : "primary"}
                value="preflight"
              >
                {t("Check prerequisites")}
              </button>
            )}
            {!locked && skipped && (
              <button className="primary" value="retry">
                {t("Run Skipped Tests")}
              </button>
            )}
          </form>
        </details>
      )}
      {showResults && (
        <section className="qa-stage">
          <div className="qa-line">
            <h2>{t("End-to-end checks")}</h2>
            {canDelegate && !agentText && (
              <button
                className="qa-link"
                onClick={() =>
                  copy(
                    "$agentbuild-v2 Review QA for " +
                      project +
                      ", run " +
                      r.id +
                      ". Run pending and recheck Agent checks, then record evidence.",
                  )
                }
              >
                {t("Get agent command")}
              </button>
            )}
          </div>
          {canDelegate && agentText && (
            <div className="qa-command">
              <label>
                {t(
                  "Copy into Codex, then refresh after the agent reports results",
                )}
                <input
                  readOnly
                  onFocus={(e) => e.target.select()}
                  value={agentText}
                />
              </label>
              <button
                onClick={async () =>
                  markCopied((await copyText(agentText)) ? agentText : "")
                }
              >
                {copied === agentText ? t("Copied") : t("Copy")}
              </button>
            </div>
          )}
          {[...new Set(r.items.map((i) => i.feature))].map((group) => (
            <section key={group} className="qa-cluster">
              <h3>{field(r.items.find((i) => i.feature === group)!, group)}</h3>
              {r.items
                .filter((i) => i.feature === group)
                .map((i) => (
                  <div className="qa-spec" key={i.id}>
                    <div className="qa-row">
                      <div>
                        <strong>{field(i, i.name)}</strong>
                        <p>{field(i, i.expect)}</p>
                      </div>
                      <div>
                        <small>{t("Agent Check")}</small>
                        <b data-result={i.agent}>{t(i.agent)}</b>
                      </div>
                      <div>
                        <small>{t("Human Check")}</small>
                        <b data-result={i.human}>{t(i.human)}</b>
                      </div>
                      {!locked &&
                        i.ready &&
                        !["N/A", "Skipped"].includes(i.human) &&
                        feedback !== i.id &&
                        (i.human === "Pass" && editing !== i.id ? (
                          <button
                            className="qa-link"
                            onClick={() => review(i.id)}
                          >
                            {t("Revise result")}
                          </button>
                        ) : (
                          <div className="qa-actions">
                            <button
                              className="qa-pass"
                              onClick={async () => {
                                if (
                                  await send({
                                    type: "check",
                                    item: i.id,
                                    status: "Pass",
                                  })
                                )
                                  review("");
                              }}
                            >
                              {t("Pass")}
                            </button>
                            <button
                              className="qa-fail"
                              onClick={() => select(i.id)}
                            >
                              {t("Fail")}
                            </button>
                          </div>
                        ))}
                    </div>
                    {!i.ready && <p>{field(i, i.prerequisite)}</p>}
                    {i.agentNote && (
                      <p>
                        Agent ·{" "}
                        {i.agentNote === i.prerequisite
                          ? field(i, i.agentNote)
                          : i.agentNote}
                      </p>
                    )}
                    {i.humanNote && (
                      <p>
                        {t("Human")} ·{" "}
                        {i.humanNote === i.prerequisite
                          ? field(i, i.humanNote)
                          : i.humanNote}
                      </p>
                    )}
                    {feedback === i.id && (
                      <form
                        className="qa-feedback"
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (
                            await send({
                              type: "check",
                              item: i.id,
                              status: "Fail",
                              note: new FormData(e.currentTarget).get(
                                "feedback",
                              ),
                            })
                          ) {
                            select("");
                            review("");
                            writeFeedback((prev) => ({ ...prev, [i.id]: "" }));
                          }
                        }}
                      >
                        <label>
                          {t("Feedback")}
                          <textarea
                            name="feedback"
                            autoFocus
                            required
                            maxLength={4000}
                            value={feedbackText[i.id] ?? i.humanNote}
                            onChange={(e) =>
                              writeFeedback({
                                ...feedbackText,
                                [i.id]: e.target.value,
                              })
                            }
                          />
                        </label>
                        <div className="qa-actions">
                          <button type="button" onClick={() => select("")}>
                            {t("Cancel")}
                          </button>
                          <button className="primary">
                            {t("Save feedback")}
                          </button>
                        </div>
                      </form>
                    )}
                    {i.human === "Fail" && feedback !== i.id && (
                      <button
                        onClick={() =>
                          bug(
                            i.name.slice(0, 220) + " · QA",
                            title(r) +
                              "\n" +
                              i.expect +
                              "\n" +
                              i.humanNote +
                              "\nQA " +
                              r.id +
                              "/" +
                              i.id,
                          )
                        }
                      >
                        {t("Create bug ticket")}
                      </button>
                    )}
                  </div>
                ))}
            </section>
          ))}
        </section>
      )}
      {r.history.length > 0 && (
        <details className="qa-disclosure">
          <summary>
            {t("Verification history")} · {r.history.length}
          </summary>
          {r.history
            .slice()
            .reverse()
            .map((e, n) => (
              <p key={n}>
                {e.at.slice(0, 16).replace("T", " ")} UTC · {e.actor} ·{" "}
                {itemName(e.item) ||
                  t(e.type === "check" ? "Verification" : e.type)}{" "}
                {e.status && t(e.status)} {e.note}
              </p>
            ))}
        </details>
      )}
    </>
  );
}
