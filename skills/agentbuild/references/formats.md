# Record content and file formats

Use Markdown for readable text in chat and the repository. The AgentBoard reader displays headings, bullet lists, bold text, tables, code and Mermaid graphs (code blocks tagged `mermaid`). Plain IDs for records in the same project open those records. Set the document type, title, project and short description in native fields. Use the server's revision for edits. Keep unpublished planning Markdown, visual sources, screenshots and runnable contracts in the resolved [local workspace](local-workspace.md). Reuse the confirmed checkout when one exists; a host-side planning folder can be prepared before code or Docker file access is configured. Use a repo-relative path plus a commit or named local snapshot in the record that describes them.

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
- **Won't have (this time):** what is deliberately left out. Should-have and Could-have items belong in User Experiences, not here.
- **Limitations:** fixed facts the design must respect.
- **Rabbit holes:** tempting work to avoid, and the simpler choice to make instead.
```

Keep alternatives only in section 4; section 2 describes the pain itself. A **limitation** is a fixed fact you design around (*"mouse look needs a click first"*). A **rabbit hole** is a risk that could eat the appetite (*"realistic bullet physics: use simple instant hits"*).

### Technical Stack

Use `document_type: architecture-topic` and the title `Technical Stack`. It answers **what we build on, and what limits it**, in one page: constraints, technologies, budgets and risks. It follows a trimmed arc42 structure plus the performance budgets of a game technical design document. How the parts fit together is in [System Architecture Design](#system-architecture-design); why each choice was made is in [Technical Decisions](#technical-decisions).

- **Keep it current.** Rewrite it to match the accepted decisions; it doesn't keep history.
- **Back every claim:** cite the checkout's manifests, config or README for existing technology, and the source of any platform rule.
- **No open questions.** Product decisions and constraints are asked; a technical unknown is written as `Deferred to <document or ticket>`.

```markdown
State: Draft

Sources: Product Brief (revision N), User Experiences (revision N). How the parts fit together is in System Architecture Design; why each choice was made is in Technical Decisions.

## 1. Constraints
- **Platform:** devices, browsers or OS versions, input.
- **Hardware floor:** the weakest device that must work well.
- **Builders:** who writes and maintains it, and what they know.
- **Money:** the limit for hosting and services.
- Other fixed limits from the Brief (time to first use, appetite, no server, …).

## 2. Stack
| Part | Choice | Decision |
| --- | --- | --- |
| <language, framework, storage, hosting, …> | <choice> | ADR-00N or — |

## 3. Quality budgets
| Measure | Budget | Decision |
| --- | --- | --- |
| <frame rate, load time, response time, size, …> | <measurable limit> | ADR-00N |

## 4. Risks
| Risk | Impact | What we do |
| --- | --- | --- |
| <what could go wrong> | <effect on users or the plan> | <mitigation or check> |

## 5. Deferred
- **<Unknown>:** *Deferred to <document or ticket>*.
```

### System Architecture Design

Use `document_type: architecture-topic` and the title `System Architecture Design`. It answers **how the system is put together and how it behaves**. It follows the C4 model's context and component levels and arc42's building block, runtime and deployment views, drawn in the style of AWS architecture diagrams. Create it together with Technical Stack and Technical Decisions.

- **Two AWS-style graphs, in fenced code blocks tagged `mermaid`:**
  - **Overview** uses `architecture-beta`: nested groups for where things run (hosting, the user's device, the browser or app), with icon tiles for services and stores. It combines the context and deployment views. Labels can't contain punctuation such as apostrophes, and arrows can't carry labels, so explain each connection in one bullet below the graph.
  - **Building blocks** uses `flowchart LR` with one dashed `subgraph` for the system boundary. Label every arrow with what flows along it, and color blocks with these classes:

    ```text
    classDef compute fill:#ED7100,stroke:#ED7100,color:#fff   processing and logic
    classDef data fill:#7AA116,stroke:#7AA116,color:#fff      records, scoring, storage
    classDef ui fill:#8C4FFF,stroke:#8C4FFF,color:#fff        screens and views
    classDef external fill:#DD344C,stroke:#DD344C,color:#fff  hosting and outside services
    classDef person fill:#fff,stroke:#232F3E,color:#232F3E    people
    ```
  - **States** uses `stateDiagram-v2`, only when the product has modes.
  - **No sequence diagrams.** Runtime scenarios are short numbered lists.
- **Check that every graph renders** with Mermaid 11 or newer before showing the draft. `architecture-beta` needs version 11, and a syntax error hides the whole graph. The AgentBoard reader draws these graphs; one that fails to parse falls back to its source with a note, so a broken graph is visible in review.
- **Top level only.** At most about ten building blocks; code-level detail belongs in tickets.
- **Trace both ways.** Every block names the stories or system rules it serves, and every Must story is served by at least one block. Flag a block with no story as possible scope creep.
- **Three to five scenarios:** the main success path, at least one failure or recovery, and anything the platform forces (reloads, lost permissions, going offline).

````markdown
State: Draft

Sources: Technical Stack, Technical Decisions, User Experiences (revision N). What it's built with is in Technical Stack; why is in Technical Decisions.

## 1. Overview
```mermaid
architecture-beta
    group host(cloud)[Hosting]
    service app(server)[App] in host

    group device(internet)[User device]
    service client(server)[Product] in device
    service store(database)[Local storage] in device

    app:R --> L:client
    client:R <--> L:store
```
- **Hosting → product:** how it's built, deployed and delivered.
- **Product ↔ storage:** what is kept there.
- **Outside the system:** what it explicitly doesn't talk to.

## 2. Building blocks
```mermaid
flowchart LR
    user([User])
    subgraph system["Product"]
        a[B1 Block]
        b[B2 Block]
    end
    user -->|what they do| a
    a -->|what flows| b
    classDef compute fill:#ED7100,stroke:#ED7100,color:#fff
    classDef data fill:#7AA116,stroke:#7AA116,color:#fff
    classDef person fill:#fff,stroke:#232F3E,color:#232F3E
    class a compute
    class b data
    class user person
    style system fill:#FFFFFF,stroke:#ED7100,stroke-dasharray: 4 3
```
| # | Block | Does | Serves |
| --- | --- | --- | --- |
| B1 | <name> | <one-line job> | <story numbers or rule> |

## 3. Data
| Record | Holds | Lives in | Written by | Read by | Kept until |
| --- | --- | --- | --- | --- | --- |
| <record> | <key fields> | <memory, storage, database> | <block> | <blocks> | <lifetime> |

## 4. States (only if the product has modes)
```mermaid
stateDiagram-v2
    [*] --> First
    First --> Second: event
```

## 5. Runtime scenarios
**S1. <Main success path>** (stories N–N)
1. <Block> does … ; <Block> does …

**S2. <Failure or recovery>** (story N)
1. …

## 6. System rules
- Behavior users never ask for but the product must guarantee. Tickets cite these by heading.
````

### Technical Decisions

Use `document_type: architecture-topic` and the title `Technical Decisions`, one per project. It is a log of **Architecture Decision Records** (Michael Nygard's format): why each important technical choice was made, what was given up, and what it costs. Create it together with Technical Stack.

- **Record a decision** when it is hard to reverse, was chosen between real alternatives, or shapes several stories or tickets: engines, frameworks, storage, hosting, data formats, budgets. Library-level details don't need one.
- **Never delete or rewrite an accepted decision.** When it changes, add a new ADR, set the old one to `Superseded by ADR-00N`, and update Technical Stack.
- **Status** is `Proposed`, `Accepted`, `Superseded by ADR-00N` or `Deprecated`. A choice the user hasn't confirmed stays `Proposed`.
- **Consequences list both sides:** `+` for what we gain and `−` for what it costs.
- **Keep it reviewable:** an overview table first, then numbered ADRs of about six lines each. Tag each ADR with the feature it mainly affects, or "all features".

```markdown
State: Draft

Why the important technical choices were made. Decisions are never deleted: a changed decision gets a new entry, and the old one is marked Superseded.

## Overview
| # | Decision | Status | Date |
| --- | --- | --- | --- |
| ADR-001 | Use Three.js for 3D rendering | Accepted | 2026-11-29 |

## Decisions

### ADR-001 · Use Three.js for 3D rendering
**Accepted** · 2026-11-29 · course

- **Context:** the forces at play: requirements, budgets and the user's stated constraints. Name the constraint each decision rests on.
- **Decision:** what we chose, in one or two sentences.
- **Alternatives:** each real option and why it lost.
- **Consequences:** + what we gain. − what it costs or rules out.
```

### User Experiences

Use `document_type: user-story` and the title `User Experiences` for the project's current document. Ask about unresolved product choices before saving instead of leaving them open. Keep file links out of the draft and saved content.

Stories combine the classic user story with a job story: the **situation comes first**, then the person, the want and the value. Keeping the persona avoids "as a user" stories; leading with the situation shows when the need actually arises.

Each story has a **stable ID**, `US-<feature-tag>-<short-slug>`, for example `US-search-saved-place`. Tickets, screens and reviews cite this ID. IDs never change, and a retired story keeps its ID with status `Retired`; the ID is never reused.

Stories are also **numbered for reading**, so reviewers can say "story 4". Numbers follow the document order and may change when stories are added; never use them in tickets or other records.

**Write for human review.** Keep each story to about six lines:
- **Overview table first:** the whole set fits on one screen.
- **Same format for every story,** whatever its priority. The priority label alone says how committed it is.
- **Order:** Must stories in core-loop order, then Should stories, then Could stories, each group in the same order.
- **One metadata line:** ID · priority · tag · status · frequency · after (dependencies, by number).
- **The story as one sentence:** When …, as a …, I want …, so that ….
- **2–4 "Done when" checks.**

**Priority uses MoSCoW,** measured against the Brief's appetite:

| Priority | Meaning | How it's written |
| --- | --- | --- |
| **Must** (P0) | The first version fails its purpose without it. Together the Must stories form the walking skeleton and must fit the appetite. | A numbered story |
| **Should** (P1) | Important and next in line; the first version still works without it. | A numbered story |
| **Could** (P2) | Nice if there's room. | A numbered story |
| **Won't (this time)** | Deliberately left out. | Not a story: only in the Brief's Won't-have list |

```markdown
State: Draft

Source: Product Brief. The stories follow the core loop: open the app → find a place → go there.

## Overview
| # | Story | Priority | Tag | After |
| --- | --- | --- | --- | --- |
| 1 | Find a saved place while out | Must | search | — |
| 2 | See why I saved it | Should | places | 1 |
| 3 | Find a place from a photo | Could | search | 1 |

## Stories

### 1. Find a saved place while out
`US-search-saved-place` · **Must** · search · Planned · several times per trip

When I'm out and need to pick one of my saved places, as a frequent traveller with hundreds of them, I want to find one by name, note or list in a few keystrokes, so that I can decide on the spot instead of scrolling for minutes.

**Done when**
- Typing part of a name or note shows the matching saved place first.
- A search with no match says so and offers to search the map instead.

### 2. See why I saved it
`US-places-saved-note` · **Should** · places · Planned · after 1

When I open a saved place, as a frequent traveller, I want to see the note I wrote when I saved it, so that I remember why it mattered.

**Done when**
- The place shows its note and the date it was saved.
- A place without a note shows nothing extra.

### 3. Find a place from a photo
`US-search-by-photo` · **Could** · search · Planned · now and then · after 1

When I remember a place only by how it looked, as a frequent traveller, I want to find it from a photo I took there, so that I don't lose places whose names I've forgotten.

**Done when**
- Choosing a photo shows the saved places closest to where it was taken.
- A photo without a location says so.
```

### Story quality bar

This bar follows Bill Wake's INVEST checklist (Independent, Negotiable, Valuable, Estimable, Small, Testable), plus rules for persona, situation and tags. Check every story against it before showing the draft. Fix the story, or tell the user why it fails a rule. Do not save a story that fails one silently.

| Rule | Fails when |
| --- | --- |
| A specific persona | It says only "a user". Name the situation that creates the need: *"someone interrupted by new tasks all day"*, not *"a worker"*. |
| A real "so that" | The value repeats the feature ("so that I can search") or is missing. It must name a gain the person feels: time, confidence, fewer mistakes, less worry. |
| A user need, not a system rule | It describes revisions, gates, storage or agent behavior. Move it to System Architecture Design → System rules. |
| Starts with the situation | The sentence doesn't open with "When …", or the situation is vague (*"when using the app"*). Name the moment the need arises. |
| One need, one trigger | It covers several personas or triggers, or needs sub-sections such as flow, privacy and recovery. Split it, or move the detail into tickets. |
| Independent, or its dependency is stated | It only works after another story but doesn't say so. List it under "after" in the metadata line. Steps of one core loop may depend on each other; anything else should stand on its own. |
| Negotiable | A "Done when" check fixes *how* instead of *what*, for example a key, a control or a layout the user never asked for. Describe the outcome, and leave the mechanism to Design Profile or the ticket. |
| 2–4 "Done when" checks | It has fewer than two or more than four checks, or the checks name UI details such as breadcrumbs, colors or exact labels. Those belong in Design Profile or ticket criteria. |
| Priority fits the slice | The Must stories together don't fit the appetite. Re-rank or trim them. |
| Priority and frequency set | Either is missing. Ask the user; if they want to defer, leave the story out of this version instead of saving it half-decided. |
| Tagged | There is no active feature tag. |

Edge states such as offline, empty, slow or denied permission belong in a story only when the persona would really hit them in that trigger. Tickets own the rest.

### Design Profile

Design Profile is the single source of truth for **how the product should look, sound and feel everywhere**, and the index of its screens. Each flow's screen spec lives in its [design narrative](visuals.md#design-narrative). Prepare the profile locally or in chat, then save the approved text as `design-topic`. Screens and components live in the project's Canvas tab (see [Visuals](visuals.md)). Tag it with every feature tag its screens serve.

**Write for quick review:**
- **Questions, answered in a table.** Each row is one design-direction question, identified by a short label; a legend at the top maps each label to its full question.
- **Mark how binding each answer is** in a Layer column: **Fixed** (must hold, checkable; breaking it is a defect) · **Guided** (direction set, execution free) · **Open** (the builder decides and explains why). Use words, not icons.
- **Short answers:** phrases of about 15 words at most, separated by ` · `. No paragraphs.
- **Notes for nuance:** a short **Notes** list under the table, only for a fixed rule that needs one more sentence.
- **Length budget:** the whole direction fits on one screen.
- **Fix only what the stories, constraints and the user's decisions require.** Exact values are examples unless they are real limits. Ask the user for any fixed answer you can't trace to a document or an earlier decision.

```markdown
State: Draft

Sources: Product Brief rN · User Experiences rN · Technical Stack, Technical Decisions, System Architecture Design rN.

**Layers:** Fixed = must hold · Guided = direction set, execution free · Open = builder decides and explains why

| Label | Full question |
| --- | --- |
| Feel | What should using it feel like, and what wins when feelings conflict? |
| Never break | What must never break? (readability, budgets, accessibility incl. ≤ 3 flashes/s, content, platform) |
| Colours & type | Which colors and type carry the look? |
| Look & move | How do things look and move? |
| Sound | What does the user hear, and which sounds must exist? (skip if there's no sound) |
| Tension | How does tension or effort rise and fall? |
| Inspiration | What inspires us, and what don't we take from it? (never copy another product's characters, art, names or levels) |
| Builder may invent | What may the builder invent, and what must they explain? (2 variants of the riskiest choice; one-line reason per choice) |

## 1. Design direction

| Question | Layer | Answer |
| --- | --- | --- |
| Feel | Fixed | <3 feeling words · the tie-breaker> |
| Never break | Fixed | <rule · rule · rule> |
| Colours & type | Fixed core, open accents | <role `#hex` · role `#hex` · font> |
| Look & move | Guided | <principles, not finished shapes> |
| Sound | Guided | <mood · must-have cues> |
| Tension | Guided | <start → build → peak → rest> |
| Inspiration | Guided | <reference: take this, not this> |
| Builder may invent | Open | <what's free · the 2-variant choice> |

**Notes**
- <only for a fixed rule that needs one more sentence>

## 2. Screens

| Screen | Serves | Status | Latest spec |
| --- | --- | --- | --- |
| `SCR-<slug>` · <name> | <story numbers> | Planned / Shipped | <flow vN> |

## 3. Components and publication
Canvas: `/#project/<id>/canvas` · Live v<N> · <one line on what changed>
```

**Screens:**
- Give each screen a stable ID, `SCR-<slug>`, and list the stories it serves.
- A screen that serves no story is either a missing story or scope creep: flag it, and don't quietly design it.
- Use the Status column instead of reordering or renumbering screens.

**Choosing a direction:** answer the direction questions after the [visual direction review](planning.md#choose-a-visual-direction). A legacy `UserScreens` document is a source: fold its Feel/Flow/Show intent into the screen specs, keep its screen IDs, and say in the change note which revision you merged.

### Design export

Only when the user requests a local `DESIGN.md` export, write the Design Profile's visual rules into the confirmed project checkout. A local/chat draft is a valid source; identify its local snapshot, or record the exact revision when using a saved record. Refresh the export when those rules change. Use the profile's screen blocks to brief individual mockups. Keep the export local until storage is approved; exporting does not require uploading its source documents. No external design CLI or service is required.

### Screen Inventory

For screen designs, upload a renderer into the Draft and save a version following [Visuals](visuals.md). For requested still images, use a `screen-inventory` with `SCR-` IDs, states, devices, sources and upload-ready JPG paths. Name and tag it as described in [Tags](tags.md#naming-evidence-documents). Follow [JPG image uploads](image-uploads.md).

## Ticket payload example

Send this to `create_record` after verifying every ID in the real project. `milestone` is optional; add it when grouping tickets later.

```json
{
  "kind": "tickets",
  "fields": {
    "name": "FPS-07 · Result screen and play again",
    "project": "P-123456789abc",
    "status": "Planned",
    "work_type": "BUILD",
    "execution_role": "FE",
    "role": "R-123456789abc",
    "tags": ["scoring"],
    "documents": ["D-123456789abc"],
    "outcome": "When a run ends, the player sees their score and how they earned it, and can start again in one click.",
    "check": ["Play a run.", "The result shows the score, then time, hit quality and accuracy.", "Click Hunt again: a new run starts at 0."],
    "run": "npm run check FPS-07",
    "spec": {
      "serves": ["US-scoring-see-result"],
      "design": {"canvas": 2, "screen": "SCR-result", "parts": ["CMP-result-card", "CMP-button"]},
      "depends_on": ["FPS-05"],
      "out_of_scope": ["personal best (FPS-08)"],
      "start_here": ["src/score.ts", "src/ui/result.ts"],
      "env": {"browser": "chromium", "size": "1280x720", "url": "localhost:5173", "seed": 42}
    },
    "criteria": [
      {"id": "score-from-run-record", "text": "The score and its parts come from the run record.", "proves": "done_when 1", "level": "unit", "verification_method": "Script",
       "steps": [{"action": "Compute the score twice from the same seeded run record."}],
       "expect": "score(record) returns the total and its three parts; the same record always gives the same score", "evidence_required": false},
      {"id": "hunt-again-restarts", "text": "Hunt again starts a new run.", "proves": "done_when 2", "level": "component", "verification_method": "Script",
       "start": {"screen": "SCR-result"}, "steps": [{"action": "click CMP-button", "then": "SCR-hud"}],
       "expect": "the clock reads 0.0", "evidence_required": false},
      {"id": "real-run-reaches-result", "text": "A real run ends on the result screen.", "proves": "the parts connect", "level": "e2e", "verification_method": "Script",
       "steps": [{"action": "open ?test=1&seed=42", "then": "SCR-start"}, {"action": "click CMP-button", "then": "SCR-hud"}, {"action": "hook endRun()", "then": "SCR-result"}],
       "expect": "CMP-result-card is visible", "evidence_required": false}
    ]
  }
}
```

Use live role, Context document and (when grouping) milestone IDs for saved tickets. Use the example tag only when the project catalog contains that active ID and it applies to the ticket. See [Tags](tags.md) and the [criteria rules](tickets.md#write-criteria-that-prove-one-thing).

Criteria are written when the ticket is filed. During the evidence handoff, keep their IDs and text unchanged. Record the actual result in `last_run`. If the verifier decides it needs supporting evidence, save the evidence document as an Output and record its target in the matching criterion:

- Report proof uses `kind: report`, `document_id`, the current `revision`, and an optional zero-based `section_line` for the relevant Markdown heading.
- Screenshot proof uses `kind: screenshot`, `document_id`, and the exact `filename` and `digest` returned by readback.

Record `status` per proof. Leave it `unverified` until reviewed and openable. Preserve replaced proof with `superseded` on that criterion when applicable.
