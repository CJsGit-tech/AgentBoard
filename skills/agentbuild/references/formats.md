# Record content and file formats

Use Markdown for readable text in chat and the repository. The AgentBoard reader displays headings, bullet lists, bold text and code. Plain IDs for records in the same project open those records. Set the document type, title, project and short description in native fields. Use the server's revision for edits. Keep unpublished planning Markdown, visual sources, screenshots and runnable contracts in the resolved [local workspace](local-workspace.md). Reuse the confirmed checkout when one exists; a host-side planning folder can be prepared before code or Docker file access is configured. Use a repo-relative path plus a commit or named local snapshot in the record that describes them.

## Document templates

New core documents start with the line `State: Draft`. Do not leave product decisions open in a document: ask the user before saving (see [Asking good questions](planning.md#asking-good-questions)). Only a technical unknown that a later document or ticket owns may be written as `Deferred to <document or ticket>`.

### Product Brief

Use `document_type: product-vision` and one current Product Brief per project. A reader must be able to answer five questions from it: **What is this about? Why do we build it? Who will want it? How is it different? What does success look like?** Each numbered section answers one of them, and section 6 sets the boundaries.

Keep it to one page: 1–5 one-line bullets or table rows per section.
- **No feature list.** Stories in User Experiences hold the features.
- **No open-decisions list.** Ask the user about missing product decisions before saving (see [Asking good questions](planning.md#asking-good-questions)). Technical unknowns go to Technical Stack.
- **Mark guesses.** Label anything not stated by the user or backed by evidence *(assumption)*. Label your own suggestions *(proposed)* until the user confirms them.

```markdown
State: Draft

## 1. What is this about?
One sentence: what it is and the core experience.
- **Core loop or main workflow:** 3–4 verbs, for example "aim, shoot, beat the clock, retry".
- **First version:** platform and scope, in one line.
- **Later:** what comes after, if known.

## 2. Why we build this
- **<Pain point>** *(evidence: <source> | assumption)*: what hurts and why it matters.

## 3. Who will want this
- **<The person, named by their situation>:** who they are and when the pain hits.
- **What it costs them:** time, mistakes, worry or a lost chance.
- **How often:** how often the pain or the use happens.
- **Who to win first:** the early adopters.

## 4. How it's different
| Alternative | Why it falls short | What we offer |
| --- | --- | --- |
| How people cope today | <one line> | <one line> |

## 5. What success looks like
- **<Outcome>:** a measurable result, not a feature.

## 6. Boundaries
- **Appetite:** the time or size budget for the first version.
- **Out of scope:** what the first version deliberately leaves out.
- **Limitations:** fixed facts the design must respect.
- **Rabbit holes:** tempting work to avoid, and the simpler choice to make instead.
```

Keep alternatives only in section 4; section 2 describes the pain itself. A **limitation** is a fixed fact you design around (*"mouse look needs a click first"*). A **rabbit hole** is a risk that could eat the appetite (*"realistic bullet physics: use simple instant hits"*).

### Technical Stack

Cover target platforms, the application stack, data and integrations, local setup, deployment, evidence and open choices. Add a **System rules** section for behavior that users never ask for directly but the product must guarantee, such as revision conflicts, audit history, permission gates or data retention. These rules are not user stories; tickets cite them by heading.

### User Experiences

Use `document_type: user-story` and the title `User Experiences` for the project's current document. Ask about unresolved product choices before saving instead of leaving them open. Keep file links out of the draft and saved content.

Each story has a **stable ID**: `US-<feature-tag>-<short-slug>`, for example `US-search-saved-place`. Tickets, screens and reviews cite this ID, never a position number. IDs never change. When a story is retired, keep its ID with `Status: Retired` and do not reuse it. Group stories under their feature tag. Show shipping status with the `Status` line, not by moving the story to another section.

```markdown
State: Draft

## search — Search

### US-search-saved-place · Find a saved place while out
- Status: Shipped | Planned | Retired
- Priority: P0
- Tag: search
- Story
  - As a **frequent traveller with hundreds of saved places**,
  - I want to **find one by name, note or list in a few keystrokes**,
  - so that **I can decide where to go while standing on the street instead of scrolling for minutes**.
- Trigger and frequency: while out, several times per trip.
- Done when
  - Typing part of a name or note shows the matching saved place first.
  - A search with no match says so and offers to search the map instead.
```

### Story quality bar

Check every story against this list before showing the draft. Fix the story, or tell the user why it fails a rule. Do not save a story that fails one silently.

| Rule | Fails when |
| --- | --- |
| A specific persona | It says only "a user". Name the situation that creates the need: *"someone interrupted by new tasks all day"*, not *"a worker"*. |
| A real "so that" | The value repeats the feature ("so that I can search") or is missing. It must name a gain the person feels: time, confidence, fewer mistakes, less worry. |
| A user need, not a system rule | It describes revisions, gates, storage or agent behavior. Move it to Technical Stack → System rules. |
| One need, one trigger | It covers several personas or triggers, or needs sub-sections such as flow, privacy and recovery. Split it, or move the detail into tickets. |
| 2–4 "Done when" checks | It has more than four checks, or the checks name UI details such as breadcrumbs, colors or exact labels. Those belong in Design Profile or ticket criteria. |
| Priority and frequency set | Either is missing. Ask the user; if they want to defer, leave the story out of this version instead of saving it half-decided. |
| Tagged | There is no active feature tag. |

Edge states such as offline, empty, slow or denied permission belong in a story only when the persona would really hit them in that trigger. Tickets own the rest.

### Design Profile

Design Profile is the single source of truth for how screens look and behave. It holds the screen intent (previously a separate UserScreens document), the shared visual decisions and the concrete designs. Prepare it locally or in chat, then save the approved text as `design-topic` and upload the approved canvas or screenshots to it (see [Visuals](visuals.md#choose-the-path)). Tag it with every feature tag its screens serve.

Use these sections in this order:

1. **Sources** — The story IDs and devices covered, and the source revisions. Local/chat sources are valid during preparation; keep their baselines without inventing record IDs.
2. **Shared visual decisions** — The selected [visual direction](planning.md#choose-a-visual-direction), palette, typography, spacing, component appearance and accessibility rules, written once and reused by every screen.
3. **Screens** — One block per screen, as below. Give each screen a stable ID, `SCR-<slug>`, and list the story IDs it serves. A screen that serves no story is either a missing story or scope creep: flag it and do not quietly design it. Use a `Status` line instead of reordering or renumbering screens. List only the states the served stories or their tickets name.
4. **Drafts and publication** — Links to the narrative, drafts and the verified publication, recorded only after approval and a successful upload.

```markdown
### SCR-dashboard · Dashboard

- Status: Shipped
- Serves: US-progress-attention, US-progress-overdue
- Purpose
  - Help people see progress and choose what needs attention.
- Feel (what catches the eye first)
  - Completion and urgent work lead; supporting details sit below.
- Flow (next action, and what appears later)
  - Open a milestone for its tickets; editing actions appear once an item is selected.
- Show (what is essential now)
  - Completion, ticket counts and blockers first; activity history only on request.
- States: default, no tickets yet
- Design
  - Composition, widget anatomy, button placement and density, written as concretely as the narrative in [Visuals](visuals.md#design-narrative).
```

A legacy `UserScreens` document is a source for this profile. When you fold it in, keep its screen IDs and say in the profile's change note which revision you merged.

### Design export

Only when the user requests a local `DESIGN.md` export, write the Design Profile's visual rules into the confirmed project checkout. A local/chat draft is a valid source; identify its local snapshot, or record the exact revision when using a saved record. Refresh the export when those rules change. Use the profile's screen blocks to brief individual mockups. Keep the export local until storage is approved; exporting does not require uploading its source documents. No external design CLI or service is required.

### Screen Inventory

For HTML visuals, attach the canvas to Design Profile with a change note and exact source revisions. Follow the [local review and publication flow](visuals.md). For requested still images, use a `screen-inventory` with `SCR-` IDs, states, devices, sources and upload-ready JPG paths. Name and tag it as described in [Tags](tags.md#naming-evidence-documents). Follow [JPG image uploads](image-uploads.md).

## Ticket payload example

Send this to `create_record` after verifying all fixture IDs in the real project. A BUG with missing reproduction can be saved with the unknowns stated in the description.

```json
{
  "kind": "tickets",
  "fields": {
    "name": "PM-40 · Empty state for unmatched saved-place searches",
    "project": "P-123456789abc",
    "milestone": "M-123456789abc",
    "status": "Planned",
    "work_type": "BUILD",
    "execution_role": "FE",
    "tags": ["search"],
    "role": "R-123456789abc",
    "documents": ["D-123456789abc"],
    "description": "**Outcome:** People know immediately when no saved place matches, and can widen the search.\n**Serves:** US-search-saved-place\n**Out of scope:** offline search (PM-31)\n**Depends on:** PM-05",
    "criteria": [
      {"id": "no-match-message", "text": "When a search matches no saved place, the list shows a no-match message instead of an empty list. [sim]", "evidence_required": true, "design": {"document_id": "D-223456789abc", "version": 3}},
      {"id": "search-map-action", "text": "When the no-match message is shown, tapping Search the map runs the same query on the map. [sim]", "evidence_required": true},
      {"id": "query-kept", "text": "When the no-match message is shown, the query stays in the field and can be edited. [auto]", "evidence_required": false}
    ]
  }
}
```

Use live milestone, role, Context document and Design Profile IDs for saved tickets. Use the example tag only when the project catalog contains that active ID and it applies to the ticket. See [Tags](tags.md) and the [criteria rules](tickets.md#write-bounded-criteria).

Criteria are written when the ticket is filed. During the evidence handoff, keep their IDs and text unchanged. After saving each relevant evidence document as a ticket Output, record verified targets within the matching criterion:

- Report proof uses `kind: report`, `document_id`, the current `revision`, and an optional zero-based `section_line` for the relevant Markdown heading.
- Screenshot proof uses `kind: screenshot`, `document_id`, and the exact `filename` and `digest` returned by readback.

Record `status` per proof. Leave it `unverified` until reviewed and openable. Preserve replaced proof with `superseded` on that criterion when applicable.
