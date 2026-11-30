# Create Tickets

For a requested local ticket-plan draft, use the [local workspace](local-workspace.md), preserve source baselines, and show the plan without filing records. Otherwise, Create Tickets keeps its normal authorization to file Planned tickets.

Resolve the project and a live milestone from the request or verified context. Ask if several milestones fit. Create a missing milestone only when the user asks for that as part of Create Tickets, and verify its ID before filing tickets.

| Type | `work_type` | `execution_role` |
| --- | --- | --- |
| FE | BUILD | FE |
| BE | BUILD | BE |
| FE-Bug | BUG | FE |
| BE-Bug | BUG | BE |
| Bug | BUG | Empty if the execution area is open |

## Slice the work

A ticket is the smallest change that one role can finish and prove in one environment. Before writing criteria, check the slice:

- **One story, or part of one.** Each BUILD ticket serves one story ID, or two closely related ones. A ticket that cites "all stories" or a range like "1–13" has no testing boundary. Split it, or make it a `qa` ticket.
- **One role, one environment.** If the work needs FE and BE, file two tickets with a dependency.
- **Choose the kind:**

| Kind | Use for | Criteria prove |
| --- | --- | --- |
| Build | New or changed behavior | The behavior works, at the level of the story's "Done when" |
| Decision (`decision` tag) | Spikes, architecture choices, open product questions | A recommendation was reviewed, the user's decision is recorded and the source document is updated. Not a running feature. |
| QA (`qa` tag) | Cross-feature passes, device matrices, multi-account or release checks | The listed scenarios ran in the stated environment, with results recorded. Never mix these into Build tickets. |
| Bug | A defect | The reproduction no longer fails, and an automated regression check covers it |

## Write bounded criteria

Write acceptance criteria in the native `criteria` field, not in the description. The backend keeps criterion IDs stable and links proof to each one (see the [evidence gate](#evidence-completion-gate)).

1. **Three to five criteria per ticket, six at most.** Needing more means the ticket is too big: split it.
2. **One observable check per criterion.** Use the form *"When ‹action or condition›, ‹observable result›."* If a sentence joins several outcomes with "and", or lists several states ("loading, empty, offline and failed"), it is several criteria. Keep the one that matters most for this slice and move the rest elsewhere.
3. **Only what this ticket changes.** Behavior already covered by existing tests or earlier tickets is not re-tested here. That is what regression suites and `qa` tickets are for.
4. **Edge states must be justified.** Include an empty, offline, failure or permission state only if the linked story's "Done when" list names it, or the change creates a new way to fail. Do not invent edge states to look thorough.
5. **Each criterion ends with how it will be verified.** The executing agent must be able to do that check in its environment:

| Tag | Meaning | `evidence_required` |
| --- | --- | --- |
| `[auto]` | Unit, integration or UI test in the repository | false. The test result in the report is enough. |
| `[sim]` | Manual check in the simulator or local browser | true. A screenshot or report section is required. |
| `[device]` | Needs a real device, a second account or a paid service | true. Only on `qa` tickets, unless the slice cannot be checked anywhere else. Say why in the criterion. |
| `[review]` | A document, design or decision the user reviews | true. Proof is the reviewed report or record revision. |

6. **Pin the design.** When a criterion depends on a visual, name the saved board version and screen in the criterion and description, for example "Canvas v2 · `SCR-result`". Set the criterion's `design` to the Design Profile and its canvas version only for projects still on a legacy HTML canvas.
7. **Name what is out of scope.** In the description, list the nearby cases this ticket does not cover and which ticket or story owns them. This is what keeps the executing agent from widening the tests.

Before saving, reread each criterion and ask: *could one person check this in under about 10 minutes, in the environment the ticket names, and get a clear pass or fail?* If not, rewrite it, move it to a `qa` ticket or drop it.

**Example: too broad (from a real ticket)**
> 新查詢取代舊查詢，延遲回覆不覆蓋新結果；載入、無結果、離線及失敗有恢復入口。
> (A new query replaces the old one, a late reply never overwrites the new results, and loading, no-results, offline and failure states all have a way to recover.)

That one sentence is six checks across two layers.

**Example: bounded**
- `newer-query-wins` — When a second query is sent before the first returns, only the second query's results are shown. [auto]
- `no-results-message` — When a search returns nothing, the sheet says so and keeps the query editable. [sim]
- *Out of scope: offline and failure recovery are covered by PM-31 (`qa`).*

## Description and links

Keep the description short. Context and Output links already show the source documents, so do not repeat them as text.

```markdown
**Outcome:** One sentence on what the user can do after this ticket.
**Serves:** US-search-saved-place
**Out of scope:** offline recovery (PM-31), filter sheet (PM-06)
**Depends on:** PM-03
**Agreed:** 2026-11-27, chat reference (only if the scope was confirmed)
```

- **Context**: the User Experiences document, plus the Design Profile or Technical Stack only when a criterion depends on them. Do not attach all four core documents out of habit. That pulls the whole product into the ticket's scope.
- **Tags**: the feature tag of each story it serves, plus `qa` or `decision` when that applies. See [Tags](tags.md).
- **Role**: a live project role ID when ownership is known.

For BUG tickets, keep the observed behavior, the reproduction steps and the expected behavior, and mark unknowns clearly. Criteria are the reproduction passing `[sim]` or `[device]`, plus a regression test `[auto]`.

## Checks and filing

Run the [required scope and document impact checks](reviews.md). Creating a Planned ticket records a proposal; it does not approve new scope. Compare each criterion with the story's "Done when" list. A criterion that goes beyond the story is a scope change: explain it in chat and get the user's decision. Log that decision with its exact quote and conversation reference. Work within scope needs no extra approval.

Search existing tickets by tag for duplicates before saving, and link a match if one exists. When filing more than about five tickets, show them first as a table: name, story, kind, number of criteria, verification tags. That makes oversized tickets visible before anything is filed. Create the tickets as Planned, read them back, and confirm that `criteria` and `tags` saved. Report the routes with links. See [the ticket payload example](formats.md#ticket-payload-example).

## Evidence completion gate

Apply this procedure when executing authorized tickets, including implementation requested after Create Tickets. This is an agent completion requirement; do not assume the backend checks whether evidence has been uploaded.

1. **Prepare factual evidence.** Record what changed, the exact checks performed and their results, relevant screenshots, known failures and unverified acceptance criteria. Identify the build or revision and environment tested. Distinguish native implementation screenshots from design mockups. A completed test run is not a clean accessibility result when its audit still reports findings. Do not run unrelated checks or invent screenshots to fill the report.
2. **Save evidence in AgentBoard.** Write one `review-evidence` report per ticket with the verification results and relevant test-log excerpts. `[auto]` and `[review]` criteria are proven by sections of that report. Create a `screen-inventory` document, using the `attach_visual.py` helper for JPG attachments, only when a `[sim]` or `[device]` criterion needs visual proof; never create one just to have screenshots. Name and tag both as described in [Tags](tags.md#naming-evidence-documents). Follow [JPG image uploads](image-uploads.md). Reuse the intended evidence records where appropriate. Keep large or unsupported raw artifacts locally and state which remain local; upload the readable results needed to assess the ticket. Do not include secrets or unrelated user data.
3. **Link every affected ticket and criterion.** Add evidence documents to `output_documents`, preserving existing Output links. Use the current revision of each ticket and keep criterion IDs stable. Keep each criterion's approved design named by its saved board version and screen (or its legacy canvas pin). Link a report using its document ID, revision, and heading when a shared report covers several criteria. Link a screenshot using its inventory document ID, filename, and digest. Mark a proof `verified` only after it demonstrates the result and its target opens. Keep incomplete checks unverified and mark replaced proof `superseded` for the affected criterion. Approved requirements stay in Context and evidence belongs in Outputs.
4. **Verify the handoff.** Read saved evidence and tickets back by ID. Check report content, screenshot filenames and digests against the local artifacts. Open the ticket in AgentBoard, then click the criterion’s report section or screenshot. Confirm that the exact proof is readable and demonstrates that criterion. Use [the PocketReminder example](commands.md#continue-an-existing-ticket) as a reference. Complete any required document impact and ticket scope checks using [Change reviews](reviews.md).
5. **Close only verified work.** Mark a ticket Done only after its acceptance criteria are satisfied and its evidence handoff is verified. Mark its implementation run Completed only after its produced evidence is saved, linked and verified. Report remaining acceptance work accurately; evidence upload does not make incomplete implementation complete. Include the verified ticket and evidence links in the final response.

Saving factual implementation and verification evidence is included in the user's authorization to execute the ticket. It needs neither another Create Documents command nor a separate design approval. This does not authorize new requirements, changed designs, broader sharing or unrelated publication. Proposed requirements and design packages still follow their existing draft approval boundaries.

If upload, linking or readback fails, preserve the local evidence and successful partial writes, leave the affected ticket/run uncompleted, record the failure in its activity note and explain the incomplete handoff with clickable local paths. Read current records before retrying and reuse successful writes to avoid duplicates. If the user explicitly requested local-only or chat-only delivery, honor that instruction and clearly report that the AgentBoard evidence handoff was intentionally deferred.
