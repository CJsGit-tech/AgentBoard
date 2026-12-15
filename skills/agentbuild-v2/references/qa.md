# QA handoff in AgentBoard V2

## Find the right run

After the project lookup and [connection check](connection.md), read `get_qa(project)` on the V2 server. This returns the project's QA `revision`, `templates` and `runs`. Use the run's project, kind (Feature or Release), version, time and ID to resolve the user's target. Never guess between builds with similar names. A QA run is distinct from an engineering run in `list_records`. A ticket criterion's `last_run` is not proof of a checklist result.

People use the board to maintain reusable templates, enter a version and time, and select feature results for a release. If the sheet or required prerequisite is missing, explain the gap. Prepare suggested changes in chat when the board has no agent action for them. Do not invent a record kind, change a template to hide a failure or start a deployment.

## Review QA

1. Read the run's items grouped by `feature`. For each item, inspect `name`, `expect`, `mode`, `prerequisite`, `ready`, `agent`, `human` and their notes. `Agent` and `Both` can require your work. Leave `Human` items to people. N/A means the template did not require the corresponding method.
2. If the run is already approved or linked to an approved release, preserve it and request a fresh run for new work. If an item has `ready: false` or `agent: Skipped`, the person must confirm readiness or retry in Review first. Never post a check against that state. Verify the actual prerequisites before starting. For example, a sharing test may require a simulator and a phone with two distinct signed-in test accounts. Report only readiness, never credentials. For a newly discovered gap on a ready Agent check, record Skipped with a reason. Continue unrelated checks. Never change a person's readiness declaration.
3. Run the authorized tests from the verified project checkout against the requested build. Check results, evidence and cleanup. The board records state only. Clicking Run Skipped Tests does not execute host commands. For a retry, use the corresponding `history` event’s `type: retry` and `items` to identify the previously skipped IDs. Compare prior Agent results, check readiness again and execute only eligible agent items in that set. If the board moved them to Pending and the original set cannot be identified, resolve the selection with the user before re-running unrelated work. Human retries require a real person. Keep other Pass, Fail and N/A results intact.
4. For each authorized observation, use `qa_action` with the fresh project QA revision. Example for one missing prerequisite, with illustrative IDs and revision:

```json
{"project":"P-123456789abc","revision":3,"action":{"type":"check","run":"run-id","item":"item-id","status":"Skipped","note":"Second test account unavailable. No share invitation was sent."}}
```

   Replace identifiers with values from the live response. Submit only `Pass`, `Fail` or `Skipped` with a short factual note. A Pass needs an observed result. Include build, environment, runner and evidence location when applicable. Distinguish failed assertions from missing setup. Report cleanup separately. A timeout or inconclusive result is not a Pass.
5. Read `get_qa` after each write. Verify the targeted item, unchanged human result and note, and current revision before continuing. For a stale revision or ambiguous response, reread and compare. If someone changed the item, build or scope, stop that write and resolve the conflict. Never replay a stale batch.
6. Surface Human Fail and its feedback even when the Agent result passed. Creating a Bug is optional. File only when requested, following [ticket rules](tickets.md) including a verified milestone. Do not mark a human check passed, remove feedback or approve a release.

## Changed builds

On an unlocked run with no outstanding impact review, compare changed behavior, shared dependencies, affected screens and tests against the last accepted build. Explain the affected scenarios and any uncertainty. With authorization, propose impact via `qa_action`:

```json
{"project":"P-123456789abc","revision":4,"action":{"type":"impact","run":"run-id","items":["item-id"],"note":"Shared scheduling changed. Recheck cancellation after deleting a reminder."}}
```

Read back the proposal, preserving prior results. A human confirms the recheck scope. Treat unresolved impact as pending and only reuse unaffected results after confirmation. Never silently carry forward a Pass across an unknown dependency.

## Release Readiness

Use `get_qa` in read-only mode. Only link Feature runs matching the Release version. All items in the current run are required according to their mode. Inspect the Release run's own checks and linked Feature runs in `links`. Verify coverage against the release plan, especially missing links, stale versions, changed features and unresolved impact. Report missing coverage instead of assuming an empty list means success.

- For each required item, all methods selected by the template must pass. N/A is only for unselected methods. Pending, Skipped, Fail, Recheck and unresolved prerequisites or impact prevent a readiness recommendation. Human Fail still matters without a Bug ticket.
- Check for design consistency on every release. Compare representative screens and affected components or plugins against the human-approved baseline in matching states. Check interactions where screenshots cannot prove behavior. Report missing baselines or evidence explicitly. Never replace a baseline implicitly.
- Provide the build, open gaps, missing setup and next owner/action. Distinguish readiness from the board's actual `approved` value. Release approval belongs to people, with no exception for a required failed or incomplete item. Approval does not establish actual deployment. For recovery questions, inspect the Release run’s `rollback` plan. Identify the stable build and artifact, recovery steps, limits and post-recovery checks. A human edits this plan before approval. The plan does not execute recovery. Never treat record restore as deployment rollback.
