# Create Tickets

A ticket has two layers. **People** read the owner, the outcome, how to check it on screen, and one test command. **Agents** build and test from the spec: what the ticket serves, its design, and criteria whose tests say what they prove. Both live in native ticket fields, so a person reviews a ticket in seconds and an agent gets everything from `get_ticket_spec`.

For a requested local ticket-plan draft, use the [local workspace](local-workspace.md), preserve source baselines, and show the plan without filing records. Otherwise, Create Tickets keeps its normal authorization to file Planned tickets.

## Plan milestones first

Read the user’s intent, release plan, existing project milestones and tickets. Group by deliverable. For an authorized filing, reuse the matching milestone or create it first with `create_record` (kind `milestones`, fields `project`, `name`, `description`). Read it back by ID and verify the same project. Include its ID in `milestone` for every new ticket, including Bugs. In draft mode show proposed groups without creating records.

Respect human drag-and-drop changes. Read the current ticket before work and after a handoff. An empty milestone on an existing ticket means Unassigned. Leave it there until explicitly rescheduled. A change of milestone does not change the assignee. Never move or unassign an In progress ticket, including by changing its status to force a move. On a conflicting revision reread and preserve the person's choice. Completing a milestone does not require separate approval. Continue eligible authorized work subject to dependencies, scope checks and human approvals.

## Four ticket types

| Type | Use for | `work_type` | `execution_role` | Owner (`role`) |
| --- | --- | --- | --- | --- |
| FE | New frontend behavior, including setup work such as test hooks | `BUILD` | `FE` | Frontend role |
| BE | New backend behavior | `BUILD` | `BE` | Backend role |
| Bug | Something broken | `BUG` | `FE`, `BE` or empty | Who fixes it |
| Update | Changing finished FE or BE work, or a document | `UPDATE` | `FE`, `BE` or empty | Who changes it |

An Update ticket must say what it changes in `spec.updates`: `target`, optional `sections`, `before`, `after` and `why`. The server rejects an Update without it. Spikes and product questions are not ticket types: decide them in the ticket that needs the answer (`spec.decided_here`) and change them later with an Update. Record release outcomes on the release checklist. Create Bug tickets only when explicitly requested.

## Slice the work

A ticket is the smallest change that one role can finish and prove in one environment.

- **One story, or part of one.** Each FE or BE ticket serves one story ID, or two closely related ones, in `spec.serves`. A ticket for "all stories" has no testing boundary.
- **One role, one environment.** If the work needs FE and BE, file two tickets and list one in the other's `spec.depends_on`.
- **One verification method per ticket.** If two engineering methods are needed for ticket acceptance, create two tickets serving the same feature. A QA item with both columns does not itself require another ticket. Each ticket can close independently. The feature checklist keeps its own Agent and Human results. Use a dependency only when one ticket actually depends on the other.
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
| `env` | Shared prerequisites for the checks, such as environment, device, account role, fixture, URL or seed. |
| `decided_here` | A choice this ticket makes, e.g. starting score weights. |
| `updates` | Update tickets only: what changes, before and after. |

## Write criteria that prove one thing

Write each check in the native `criteria` array so the ticket panel shows a checkbox, method, ID and title, followed by **Reproduce** and **Check Result**. Give each check one independently judgeable outcome. Enter shared prerequisites once in `spec.env`.

| Field | Write |
| --- | --- |
| `id` | Stable lowercase ID. Keep it when recording results. |
| `text` | A short title naming the behavior being checked. |
| `verification_method` | Choose up front from `Script` (a script asserts the result), `Codex manual` (Codex checks an objective result manually), or `Human` (a person must act, observe, or judge). Use the same method for every check on the ticket. |
| `start` | Additional setup needed for this check. Keep shared setup in `spec.env`. |
| `steps` | Actions to reproduce, in order. Use the optional `then` checkpoint when reaching a specific state matters. |
| `expect` | The observable result that counts as a pass. Say what someone should see, hear, receive, or measure. |
| `level`, `proves` | Name the lowest level that proves the behavior: `unit`, `component`, `e2e`, `visual`, `perf`, `manual`, or `review`. With a level, name the story's “Done when” line, design or decision the check proves. |
| `test` | Script file or test identifier once it exists. |
| `last_run` | Leave unset at filing. After a run, record status, time and observed result. |

Use as many checks as needed to verify the ticket. Each check should prove one behavior. Use at most one end-to-end check per ticket. Keep checks within the ticket's agreed scope and use deterministic inputs when possible. Name a required saved Canvas version and screen in `spec.design`. Use a criterion design pin for a legacy HTML canvas only.

The verifier decides after the run whether the observed result needs a supporting link. Leave `evidence_required` at its default unless an existing requirement explicitly calls for proof. Preserve existing evidence requirements and link any evidence you add to the exact check.

**Sample frontend check**

```json
{
  "id": "saved-time-after-reopen",
  "text": "Reopening shows the saved reminder time",
  "verification_method": "Script",
  "level": "e2e",
  "proves": "The saved reminder time survives reopening",
  "steps": [{"action": "Change the reminder time to 09:43 and save."},
            {"action": "Close and reopen the reminder."}],
  "expect": "The reminder detail shows 09:43."
}
```

A linked `Human` ticket can check that VoiceOver announces “Reminder saved” once after Save. An independent backend `Script` ticket can check that two create requests with the same idempotency key return the same ID and leave one record. See the [full ticket payload](formats.md#ticket-payload-example).

## Context, tags and owner

- **Context** (`documents`): User Experiences, plus the Design Profile or architecture documents only when a criterion depends on them.
- **Tags:** the feature tag of each story served; `qa` for setup or release work, `design-system` for design-document Updates. See [Tags](tags.md).
- **Owner:** set `role` to a live project role ID.

For a Bug, write the observed and expected behavior in `description` (mark unknowns), the reproduction as `check` steps, and in the steps of the appropriate criterion. For a scripted bug, use an end-to-end reproduction only if it needs the real flow, and add a focused regression assertion at the lowest useful level. The `spec` schema has no other fields, so do not invent them.

## Checks and filing

1. **Draft the plan locally** and show it as a table: name, type, story, verification method, check titles and pass conditions, dependencies. For more than about five tickets, wait for the user before filing.
2. **Check the payloads** against `record_schema("tickets")`; the server enforces `proves`, the single end-to-end test and Update targets.
3. **File as Planned** with `create_record`, then read each ticket back and confirm the method, shared setup, steps, pass conditions, tags, spec and owner saved.
4. **Run the scope checks** in [Change reviews](reviews.md). Compare each criterion with its story's "Done when". A criterion beyond the story is a scope change: if the user already decided it in this conversation, record their exact words; otherwise ask. A stale requirement document (for example a Design Profile behind the Live Canvas) is `Update required`; file or do the Update and reassess.
5. **Verify the milestone** and read back any subsequent human changes before starting the next work.
6. **Report** each ticket by name with its link, the check results, and what still blocks building.

See [the ticket payload example](formats.md#ticket-payload-example).

## Evidence completion gate

Apply this procedure when executing an authorized ticket.

1. **Run the checks as written.** Verify the specified setup, action and pass condition with the named method. Record the build or revision and environment when they affect the result.
2. **Write Check Result.** For `Script`, use `TestScriptName - <observed output>`, such as `testReminderTimePersists - PASS: the reopened reminder shows 09:43`. For `Codex manual` and `Human`, record who checked and what they observed. Save the latest result in `last_run` with `at` and status `passed`, `failed`, `partial` or `blocked`. Leave a check with no run unset. For an incomplete check, say what ran, what is still missing, or what blocked it. Check the box only when the stated condition passed.
3. **Link supporting evidence when needed.** The verifier decides after the run. Use a `review-evidence` report for a test log or an objective observation that needs more detail. Use a `screen-inventory` and the JPG helper when visual proof is needed. Link it through the ticket's `output_documents` and the exact criterion's `evidence`. Use the report revision and heading or screenshot filename and digest. Preserve existing Output links. Mark proof verified after checking that it opens and demonstrates the result. Mark replaced proof superseded. Follow [Tags](tags.md#naming-evidence-documents) and [JPG image uploads](image-uploads.md).
4. **Read back before closing.** Confirm the saved result for each check and open any proof links. Close a ticket only once all required checks pass and any required evidence is verified. Engineering completion never closes a human or release check. Use [QA and handoff](qa.md). Mark the implementation run Completed after the results are saved and verified. If saving or readback fails, preserve the evidence, leave the affected work open, and report what remains.

Saving verification results and relevant evidence is part of authorized ticket execution. Honor explicit local-only and chat-only requests. Check current records before retrying an uncertain write.
