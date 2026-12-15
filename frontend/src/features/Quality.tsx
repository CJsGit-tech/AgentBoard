import { useEffect, useState } from "react";
import { request, errorText } from "../model";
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
const title = (r: Run) =>
  r.kind + " · " + r.version + " · " + r.name + " · " + r.time;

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
    if (!board || busy) return;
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
    } catch (e) {
      error(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="qa">
      <header>
        <div>
          <h1>QA &amp; releases</h1>
          <p>Check the build, review feedback and confirm readiness.</p>
        </div>
        <div className="qa-actions">
          <button disabled={busy} onClick={refresh}>
            Refresh
          </button>
          {board &&
            (view ? (
              <button onClick={() => show("")}>Cancel</button>
            ) : (
              <>
                <button onClick={() => show("template")}>New template</button>
                <button className="primary" onClick={() => show("start")}>
                  New checklist
                </button>
              </>
            ))}
        </div>
      </header>
      {err && (
        <p className="qa-error" role="alert">
          {err}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {!board && !err && <p>Loading checks…</p>}
      {board && (
        <fieldset disabled={busy}>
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
              <h2>New template</h2>
              <div className="qa-fields">
                <label>
                  Template name
                  <input name="name" required maxLength={240} />
                </label>
                <label>
                  Start from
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
                    <option value="">Blank</option>
                    {board.templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {draft.map((item, n) => (
                <div className="qa-spec" key={n}>
                  <strong>Check {n + 1}</strong>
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
                              "Feature",
                              "Action",
                              "Expected result",
                              "Preparation and how to check it",
                              "Verify by",
                            ][k]
                          }
                          {key === "mode" ? (
                            <select
                              value={item.mode}
                              onChange={(e) => change(e.target.value)}
                            >
                              <option>Both</option>
                              <option>Agent</option>
                              <option>Human</option>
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
                      Remove check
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
                  + Add check
                </button>
                <button className="primary">Save template</button>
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
              <h2>New checklist</h2>
              <div className="qa-fields">
                <label>
                  Type
                  <select
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option>Feature</option>
                    <option>Release</option>
                  </select>
                </label>
                <label>
                  Template
                  <select
                    name="template"
                    defaultValue={board.templates.at(-1)?.id}
                  >
                    {board.templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Version / build
                  <input
                    required
                    placeholder="1.2.0 (103)"
                    value={version}
                    onChange={(e) => setVersion(e.target.value)}
                  />
                </label>
                <label>
                  Date &amp; time
                  <input name="time" type="datetime-local" required />
                </label>
              </div>
              {kind === "Release" && (
                <>
                  <h3>Include feature results</h3>
                  <p>
                    Select feature checklists with the same version and build.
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
              <button className="primary">Start checklist</button>
            </form>
          ) : !r ? (
            <div className="qa-box">
              <h2>Start with a feature</h2>
              <p>
                Use Core checks or create a template. Each run keeps its own
                version and results.
              </p>
            </div>
          ) : (
            <>
              <label>
                Checklist history
                <select
                  value={r.id}
                  onChange={(e) => {
                    choose(e.target.value);
                    say("");
                  }}
                >
                  {board.runs.map((f) => (
                    <option key={f.id} value={f.id}>
                      {title(f)}
                    </option>
                  ))}
                </select>
              </label>
              <Sheet
                key={r.id}
                r={r}
                board={board}
                project={project}
                go={choose}
                bug={bug}
                send={(a) => save({ ...a, run: r.id })}
              />
            </>
          )}
        </fieldset>
      )}
    </section>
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
  send: (a: Action) => void;
}) {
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
  return (
    <>
      <div className="qa-sum">
        <div>
          <small>
            {r.kind} · {r.version}
          </small>
          <h2>{r.name}</h2>
          <p>{r.time.replace("T", " ")}</p>
        </div>
        <div>
          <strong>
            {all.length - left} / {all.length}
          </strong>
          <p>
            {locked
              ? "Locked after approval"
              : pending
                ? "Review impact"
                : left
                  ? left + " checks outstanding"
                  : "All checks passed"}
          </p>
        </div>
        {release && !locked && (
          <button
            className="primary"
            disabled={!!left || pending}
            onClick={() => send({ type: "approve" })}
          >
            Approve release
          </button>
        )}
      </div>
      {release && (
        <section className="qa-box">
          <h2>Feature results</h2>
          {features.map((f) => (
            <div key={f.id} className="qa-spec">
              <button onClick={() => go(f.id)}>
                {f.name} · {f.items.filter(passed).length}/{f.items.length} →
              </button>{" "}
              {f.impact && "Impact review pending"}
              {f.items
                .filter((i) => !passed(i))
                .map((i) => (
                  <p key={i.id}>
                    {i.name} · Agent {i.agent} · Human {i.human}{" "}
                    {i.humanNote || i.agentNote}
                  </p>
                ))}
            </div>
          ))}
          <details>
            <summary>Rollback plan</summary>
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
                Stable build, artifact location, recovery steps, limits and
                checks
                <textarea
                  key={r.rollback}
                  name="note"
                  defaultValue={r.rollback}
                  readOnly={locked}
                />
              </label>
              {!locked && <button>Save plan</button>}
            </form>
          </details>
        </section>
      )}
      {r.impact && (
        <form
          className="qa-box"
          onSubmit={(e) => {
            e.preventDefault();
            send({
              type: "confirm",
              items: new FormData(e.currentTarget).getAll("items"),
            });
          }}
        >
          <h2>Confirm impact</h2>
          <p>{r.impact.note}</p>
          {r.items.map((i) => (
            <label key={i.id}>
              <input
                type="checkbox"
                name="items"
                defaultChecked={r.impact?.items.includes(i.id)}
                value={i.id}
              />
              {i.name}
            </label>
          ))}
          <button>Confirm rechecks</button>
        </form>
      )}
      {(pre.length > 0 || skipped) && (
        <form
          key={r.items.map((i) => Number(i.ready)).join("")}
          className="qa-box"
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
          <h2>Prerequisites</h2>
          <p>
            Check what is ready. Missing requirements skip the affected checks.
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
              {p}
            </label>
          ))}
          {!locked && <button value="preflight">Check prerequisites</button>}
          {!locked && skipped && (
            <button value="retry">Run Skipped Tests</button>
          )}
        </form>
      )}
      <div className="qa-line">
        <h2>End-to-end checks</h2>
        {!locked && !retryCommand && (
          <button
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
            Get agent command
          </button>
        )}
      </div>
      {(retryCommand || command) && (
        <label>
          Copy into Codex, then refresh after the agent reports results
          <input
            readOnly
            onFocus={(e) => e.target.select()}
            value={retryCommand || command}
          />
        </label>
      )}
      {[...new Set(r.items.map((i) => i.feature))].map((group) => (
        <section key={group} className="qa-box">
          <h3>{group}</h3>
          {r.items
            .filter((i) => i.feature === group)
            .map((i) => (
              <div className="qa-spec" key={i.id}>
                <div className="qa-row">
                  <div>
                    <strong>{i.name}</strong>
                    <p>{i.expect}</p>
                  </div>
                  <div>
                    <small>Agent Check</small>
                    <b data-result={i.agent}>{i.agent}</b>
                  </div>
                  <div>
                    <small>Human Check</small>
                    <b data-result={i.human}>{i.human}</b>
                  </div>
                  {!locked &&
                    i.ready &&
                    !["N/A", "Skipped"].includes(i.human) && (
                      <div className="qa-actions">
                        <button
                          onClick={() => {
                            select("");
                            send({ type: "check", item: i.id, status: "Pass" });
                          }}
                        >
                          Pass
                        </button>
                        <button onClick={() => select(i.id)}>Fail</button>
                      </div>
                    )}
                </div>
                {!i.ready && <p>{i.prerequisite}</p>}
                {i.agentNote && <p>Agent · {i.agentNote}</p>}
                {i.humanNote && <p>Human · {i.humanNote}</p>}
                {feedback === i.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      send({
                        type: "check",
                        item: i.id,
                        status: "Fail",
                        note: new FormData(e.currentTarget).get("feedback"),
                      });
                      select("");
                    }}
                  >
                    <label>
                      Feedback
                      <textarea name="feedback" required maxLength={4000} />
                    </label>
                    <button>Save feedback</button>
                  </form>
                )}
                {i.human === "Fail" && (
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
                    Create bug ticket
                  </button>
                )}
              </div>
            ))}
        </section>
      ))}
      <details className="qa-box">
        <summary>Verification history · {r.history.length}</summary>
        {r.history
          .slice()
          .reverse()
          .map((e, n) => (
            <p key={n}>
              {e.at.slice(0, 16).replace("T", " ")} UTC · {e.actor} ·{" "}
              {r.items.find((i) => i.id === e.item)?.name || e.type} {e.status}{" "}
              {e.note}
            </p>
          ))}
      </details>
    </>
  );
}
