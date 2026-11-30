# Create Tickets

A ticket has two layers. **People** read the owner, the outcome, how to check it on screen, and one test command. **Agents** build and test from the spec: what the ticket serves, its design, and criteria whose tests say what they prove. Both live in native ticket fields, so a person reviews a ticket in seconds and an agent gets everything from `get_ticket_spec`.

For a requested local ticket-plan draft, use the [local workspace](local-workspace.md), preserve source baselines, and show the plan without filing records. Otherwise, Create Tickets keeps its normal authorization to file Planned tickets.

## Milestones come after tickets

A ticket's `milestone` is optional. File the tickets first, then group them into milestones: create a milestone only when the user asks for one or asks you to group the tickets, and verify its ID before assigning tickets to it. Moving a ticket into a milestone does not reopen its scope check.

## Four ticket types

| Type | Use for | `work_type` | `execution_role` | Owner (`role`) |
| --- | --- | --- | --- | --- |
| FE | New frontend behavior, including setup work such as test hooks | `BUILD` | `FE` | Frontend role |
| BE | New backend behavior | `BUILD` | `BE` | Backend role |
| Bug | Something broken | `BUG` | `FE`, `BE` or empty | Who fixes it |
| Update | Changing finished FE or BE work, or a document | `UPDATE` | `FE`, `BE` or empty | Who changes it |

An Update ticket must say what it changes in `spec.updates`: `target`, optional `sections`, `before`, `after` and `why`. The server rejects an Update without it. Spikes and product questions are not ticket types: decide them in the ticket that needs the answer (`spec.decided_here`) and change them later with an Update. Release passes are a milestone check, not a ticket; failures become Bug tickets.

## Slice the work

A ticket is the smallest change that one role can finish and prove in one environment.

- **One story, or part of one.** Each FE or BE ticket serves one story ID, or two closely related ones, in `spec.serves`. A ticket for "all stories" has no testing boundary.
- **One role, one environment.** If the work needs FE and BE, file two tickets and list one in the other's `spec.depends_on`.
- **Setup first.** When tests need hooks (a fixed seed, a fake clock, jumping to a screen), the first FE ticket provides them, and the others depend on it.

## What people read

| Field | Write |
| --- | --- |
| `outcome` | One sentence: what someone can do after this ticket. |
| `check` | Two to four plain steps a person can follow on screen, one per line. |
| `run` | The one command that runs only this ticket's tests, e.g. `npm run check FPS-07`. Empty for a document Update. |

The ticket panel shows type, status and owner first, then these three. Keep `description` empty unless something does not fit the fields.

## What agents read: the spec

| `spec` field | Holds |
| --- | --- |
| `serves` | Story IDs. `get_ticket_spec` adds each story's "Done when" lines. |
| `design` | `{canvas, screen, parts}`: the saved Canvas version, screen and component IDs. `get_ticket_spec` warns when a newer version is Live. |
| `depends_on` | Tickets that must be done first. |
| `out_of_scope` | Nearby cases this ticket does not cover, and which ticket or story owns them. |
| `start_here` | Files and commands to begin with. |
| `env` | Browser, window size, URL and seed. |
| `decided_here` | A choice this ticket makes, e.g. starting score weights. |
| `updates` | Update tickets only: what changes, before and after. |

## Write criteria that prove one thing

Criteria live in the native `criteria` field. Each one has a stable `id`, a plain `text` sentence, and its test:

| Field | Meaning |
| --- | --- |
| `proves` | The "Done when" line, Canvas part, decision or connection this test proves. **Required with `level`.** A test that proves nothing listed is not written. |
| `level` | The lowest level that can prove it: `unit`, then `component`, then `e2e`. Also `visual` (compare with the Canvas), `perf`, `manual` (say why) and `review` (a person approves a document or design). |
| `start` | The state the test starts in, e.g. `{"screen": "SCR-result", "run": {...}}`, instead of clicking through the app. |
| `steps` | `{action, then}` pairs. `then` names the screen or state the step must reach, so a wrong click order fails at that step. |
| `expect` | The observable result that passes. |
| `test` | Test file and name, once it exists. |
| `last_run` | `{status: passed|failed, at, commit, message}` from the latest run. It is an output, not scope. |

Rules:

1. **Three to five criteria per ticket.** More means the ticket is too big.
2. **One behavior per criterion.** If a sentence joins outcomes with "and", it is several criteria.
3. **At most one end-to-end test per ticket:** the path that proves the parts connect. The server rejects a second one.
4. **Only what this ticket changes.** Earlier tickets' tests already run in the milestone check.
5. **Edge states must be justified** by the story's "Done when" or a new way to fail. Do not invent them.
6. **Reliable by design:** a fixed seed, a fake clock, no waiting on real time, a checkpoint on every step, and `start` instead of long click chains. A test that passes only on a rerun is broken: fix or delete it.
7. **Name the design** in `spec.design` with the saved Canvas version and screen. Use a criterion's `design` pin only for projects still on a legacy HTML canvas.

Set `evidence_required: true` for `visual`, `manual` and `review` criteria. `unit`, `component`, `e2e` and `perf` are proven by the test run.

**Example criterion**

```json
{"id": "hunt-again-restarts", "text": "Hunt again starts a new run from the beginning.",
 "proves": "done_when 2", "level": "component", "start": {"screen": "SCR-result"},
 "steps": [{"action": "click CMP-button", "then": "SCR-hud"}],
 "expect": "the clock reads 0.0 and every demon is back", "evidence_required": false}
```

## Context, tags and owner

- **Context** (`documents`): User Experiences, plus the Design Profile or architecture documents only when a criterion depends on them.
- **Tags:** the feature tag of each story served; `qa` for setup or release work, `design-system` for design-document Updates. See [Tags](tags.md).
- **Owner:** set `role` to a live project role ID.

For a Bug, write the observed and expected behavior in `description` (mark unknowns), the reproduction as `check` steps, and the same reproduction as the `steps` of its one `e2e` criterion. Add one `unit` regression test. The `spec` schema has no other fields, so do not invent them.

## Checks and filing

1. **Draft the plan locally** and show it as a table: name, type, story, criteria count, test levels, depends on. For more than about five tickets, wait for the user before filing.
2. **Check the payloads** against `record_schema("tickets")`; the server enforces `proves`, the single end-to-end test and Update targets.
3. **File as Planned** with `create_record`, then read each ticket back and confirm criteria, tags, spec and owner saved.
4. **Run the scope checks** in [Change reviews](reviews.md). Compare each criterion with its story's "Done when". A criterion beyond the story is a scope change: if the user already decided it in this conversation, record their exact words; otherwise ask. A stale requirement document (for example a Design Profile behind the Live Canvas) is `Update required`; file or do the Update and reassess.
5. **Group into milestones** when the user asks.
6. **Report** each ticket by name with its link, the check results, and what still blocks building.

See [the ticket payload example](formats.md#ticket-payload-example).

## Evidence completion gate

Apply this procedure when executing authorized tickets, including implementation requested after Create Tickets. This is an agent completion requirement; do not assume the backend checks whether evidence has been uploaded.

1. **Prepare factual evidence.** Record what changed, the exact checks performed and their results, relevant screenshots, known failures and unverified acceptance criteria. Identify the build or revision and environment tested. Distinguish native implementation screenshots from design mockups. A completed test run is not a clean accessibility result when its audit still reports findings. Do not run unrelated checks or invent screenshots to fill the report.
2. **Save evidence in AgentBoard.** Write one `review-evidence` report per ticket with the verification results and relevant test-log excerpts. Test criteria (`unit`, `component`, `e2e`, `perf`) are proven by their `last_run` and the report section that lists the run; `review` criteria by the approved record revision. Create a `screen-inventory` document, using the `attach_visual.py` helper for JPG attachments, only when a `visual` or `manual` criterion needs visual proof; never create one just to have screenshots. Name and tag both as described in [Tags](tags.md#naming-evidence-documents). Follow [JPG image uploads](image-uploads.md). Reuse the intended evidence records where appropriate. Keep large or unsupported raw artifacts locally and state which remain local; upload the readable results needed to assess the ticket. Do not include secrets or unrelated user data.
3. **Link every affected ticket and criterion.** Add evidence documents to `output_documents`, preserving existing Output links. Use the current revision of each ticket and keep criterion IDs stable. Keep each criterion's approved design named by its saved board version and screen (or its legacy canvas pin). Link a report using its document ID, revision, and heading when a shared report covers several criteria. Link a screenshot using its inventory document ID, filename, and digest. Mark a proof `verified` only after it demonstrates the result and its target opens. Keep incomplete checks unverified and mark replaced proof `superseded` for the affected criterion. Approved requirements stay in Context and evidence belongs in Outputs.
4. **Verify the handoff.** Read saved evidence and tickets back by ID. Check report content, screenshot filenames and digests against the local artifacts. Open the ticket in AgentBoard, then click the criterion’s report section or screenshot. Confirm that the exact proof is readable and demonstrates that criterion. Use [the PocketReminder example](commands.md#continue-an-existing-ticket) as a reference. Complete any required document impact and ticket scope checks using [Change reviews](reviews.md).
5. **Close only verified work.** Mark a ticket Done only after its acceptance criteria are satisfied and its evidence handoff is verified. Mark its implementation run Completed only after its produced evidence is saved, linked and verified. Report remaining acceptance work accurately; evidence upload does not make incomplete implementation complete. Include the verified ticket and evidence links in the final response.

Saving factual implementation and verification evidence is included in the user's authorization to execute the ticket. It needs neither another Create Documents command nor a separate design approval. This does not authorize new requirements, changed designs, broader sharing or unrelated publication. Proposed requirements and design packages still follow their existing draft approval boundaries.

If upload, linking or readback fails, preserve the local evidence and successful partial writes, leave the affected ticket/run uncompleted, record the failure in its activity note and explain the incomplete handoff with clickable local paths. Read current records before retrying and reuse successful writes to avoid duplicates. If the user explicitly requested local-only or chat-only delivery, honor that instruction and clearly report that the AgentBoard evidence handoff was intentionally deferred.
