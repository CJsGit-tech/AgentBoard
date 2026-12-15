# Plan in AgentBoard

## Project structure

**Setup** reuses a uniquely matched project or creates it when the supplied name has no match. The Setup command authorizes project creation and initialization of missing default roles. If a name matches multiple projects, link the candidates and use a checkout path or other distinguishing detail to help the user choose. Ask for the project name if no project was identified or the supplied ID cannot be found. If the user asked for a new project without naming it, propose a name and wait for confirmation before creating it: the name appears on every link and report. If the user provides a local checkout, verify it and save it on the project as `checkout_path`. Reuse an existing mapping. Read back newly saved project and role records. Document creation and revision belong to Create Documents.

Resolve and prepare the [local planning workspace](local-workspace.md). Reuse the verified checkout or local project folder supplied by the user. Create missing draft, visual, and evidence directories and report their absolute paths. Setup authorizes these local steps without an extra confirmation. If no local folder can be identified, ask for one while continuing independent project checks. Do not infer the folder from the AgentBoard server checkout, create placeholder documents, or require a Docker mount for host-side planning.

### Default roles

Keep existing role-specific `skills` (one name per line). When the user explicitly configures a role, verify its project, use only the supplied or confirmed skills, preserve unrelated instructions and read the role back. Identify missing host skills instead of silently replacing them. Inspect the project default checklist via `get_qa` and report if unavailable.

Role instructions are prompts: agents read them on every run in that role, so every word becomes behavior. Create missing roles with exactly this name, description and instruction.

| Role | Description | Instructions |
| --- | --- | --- |
| Product Manager | Product direction, user outcomes, and requirements. | Clarify who has which problem, how often and how much it costs them. Write prioritized stories with stable IDs. Slice accepted stories into tickets with a few bounded, verifiable criteria. |
| Solution Architect | Application structure, interfaces, data, and technical tradeoffs. | Inspect the code and constraints. Record the architecture, interfaces, data and tradeoffs the current stories need, with evidence and open decisions. |
| Product Designer | User journeys, interaction design, visual design, and accessibility. | Design the screens the approved stories need, for the target devices. Specify only the states those stories and tickets name; propose any other state instead of drawing it. |
| Frontend Programmer | Native and web interface implementation. | Implement the ticket's UI in the confirmed checkout and stack. Verify each criterion the way its tag says. Report other problems you notice as notes; do not widen the ticket. |
| Backend Programmer | Data, services, and API implementation. | Implement the ticket's API, data or service change and preserve compatibility. Verify each criterion the way its tag says. Report other problems you notice as notes; do not widen the ticket. |
| Code Reviewer | Evidence-based review of artifacts and changes. | Review the change against the ticket's criteria and Out of scope line. Report findings with evidence, severity and a suggested fix. Flag work outside the ticket as scope creep. |

Keep role instructions that the user customized. A role whose instructions exactly match one of the **previous defaults** below was never customized: show the old and new text side by side and offer to update it. Update only after the user agrees.

<details>
<summary>Previous defaults</summary>

- Product Manager: "Clarify the product, users and outcomes. Write concise vision and stories. Turn accepted scope into testable tickets."
- Solution Architect: "Inspect the code and constraints. Record architecture, interfaces, data and tradeoffs, with evidence and open decisions."
- Product Designer: "Use the approved user journeys and target devices. Specify screen states, interactions and accessibility requirements."
- Frontend Programmer: "Implement the authorized UI in the confirmed checkout and stack. Verify the full affected interface and user flows."
- Backend Programmer: "Implement the authorized API, data or service changes. Preserve compatibility and verify errors and data integrity."
- Code Reviewer: "Review the supplied artifact or change against its requirements. Report findings with evidence, severity and suggested fixes."

</details>

### Health check

Check the [core documents](#core-documents) and link the matches or mark them Missing or Needs selection. Existing is not the same as usable, so also report these signals. Fixing them is optional and happens only when the user approves:

- **Tag Catalog.** Look for the [Tag Catalog](tags.md). If it is missing and User Experiences exists, propose feature tags taken from the stories and save the catalog after approval. If User Experiences is also missing, say that tags come after Create Documents.
- **Tag coverage.** Count the documents and tickets that have no tag. If there are any, offer the [backfill](tags.md#backfilling-an-untagged-project).
- **Story quality.** Count the stories without a [stable ID](formats.md#user-experiences), a specific persona or a priority. Count the tickets that cite stories by number ("User Story 3") or by range ("1–13", "all"); those references break when stories move. Recommend Create Documents; Setup does not edit documents.
- **Technical companions.** If Technical Stack exists but [System Architecture Design](formats.md#system-architecture-design) or the [Technical Decisions](formats.md#technical-decisions) log doesn't, recommend Create Documents to add the missing one.
- **Ticket criteria.** Count the open tickets whose acceptance criteria live in the description instead of the `criteria` field. Recommend reworking them with Create Tickets.

### Report and next step

Report the project, roles, local folders and health check with links. End with **one** recommended next command, based on what is missing:

| State | Next step |
| --- | --- |
| No Product Brief or User Experiences | Create Documents → Product Brief, then User Experiences |
| Stories exist but fail the quality bar, or no Tag Catalog | Create Documents → User Experiences |
| No Technical Stack or Design Profile | Create Documents → the missing one |
| Documents ready, no tickets for P0 stories | Create Tickets for the P0 stories |
| Open tickets without native criteria | Create Tickets to rework them |

## Core documents

Use these titles and AgentBoard types for the four core documents in each project, in this order.

| Title | Type | Inputs |
| --- | --- | --- |
| Product Brief | `product-vision` | What it is, why we build it, who wants it, how it differs, what success looks like, and its boundaries. |
| User Experiences | `user-story` | Prioritized stories with stable IDs: who needs what, why, how often, and how they know it works. |
| Technical Stack | `architecture-topic` | Constraints, stack, quality budgets, risks and deferred items. Two companions of the same type are written with it: **System Architecture Design** (an AWS-style overview of where things run, building blocks, data, states, runtime scenarios, system rules) and **Technical Decisions** (the reasons, as ADRs). Existing technology comes from the checkout. Cite relevant manifests, config, or README paths from the verified checkout. |
| Design Profile | `design-topic` | The design direction, answered as questions once for the whole product, plus the screen index and the approved publication. Each flow's screen spec lives in its design narrative. |

Use the same lookup in Setup and Create Documents. Match the type and title in the selected project, ignoring case. Accept Product Vision and Tech Stack as established titles for the same two documents. If multiple records match, link the candidates with distinguishing details and ask which one to use before writing. Reuse the chosen ID and title. Use a leading `State: Draft` line in new core records. Ask the user about missing product decisions before saving. Write technical unknowns as `Deferred to <document or ticket>` in the document that owns them. Add evidence for existing stack claims.

## Planning documents

**Create Documents** checks the project for the [core documents](#core-documents). Show which exist, which are missing, and which need the user to select a match. If the user gives only the project, guide them through the missing documents. Use any requested document names to limit the scope. “All” selects the four core documents. Revise existing content when the user requests a change. If all four exist and there are no requested changes, report their links.

For a feature, screen, or requirements change, follow [Change reviews](reviews.md) within this workflow. Read the request and impacted documents, then keep findings with the local/chat draft. Use `source_documents` for verified document dependencies when saving, and [tags](tags.md) for related features. Flag affected documents outside the selected writing scope; do not silently edit them. Submit formal findings once the approved storage writes are authorized. Scope agreement and approval to save a draft are separate decisions.

Work through the selected documents one at a time in this order. Needs come before technology and design, because both should serve the stories. Use the [content formats](formats.md).

1. **Product Brief** — The Brief must answer five questions: what this is about, why we build it, who wants it, how it differs, and what success looks like. Use project evidence first, then ask the [critical questions](#asking-good-questions), highest level first (who and why before what). Draft in the [Product Brief template](formats.md#product-brief), keep it to one page, and do not save it while a product decision is still unanswered.
2. **User Experiences** — Build the stories from the saved Product Brief. Reuse what it already answers (who, why, how often, appetite, success) and ask only what is left. Find the stories with the [story mapping steps](#how-to-find-the-stories), write each one in the [story block](formats.md#user-experiences), then check it against the [story quality bar](formats.md#story-quality-bar) before showing the draft. When the feature areas change, propose the matching [Tag Catalog](tags.md) update in the same review.
3. **Technical Stack, System Architecture Design and Technical Decisions** — Write the one-page [Technical Stack](formats.md#technical-stack) (what we build on), the [System Architecture Design](formats.md#system-architecture-design) (how the parts fit and behave) and the [Technical Decisions](formats.md#technical-decisions) log (why) together, so nothing is written twice. Inspect the confirmed checkout. Use the README, manifests, and configuration to fill in the current stack. Check that the stack supports the P0 stories, for example offline use or sync. Discuss open platform or deployment decisions with the user. Put rules that are not user needs, such as conflicts, retention and permission gates, under System Architecture Design → System rules.
4. **Design Profile** — Answer the design-direction questions once for the whole product, list the screens, then write each flow's screen spec as a [design narrative](visuals.md#design-narrative). If source records are missing, use confirmed stories and local/chat drafts without creating placeholder records. Use the [direction review](#choose-a-visual-direction) when selecting or revisiting the visual direction. Prepare the [Design Profile content](formats.md#design-profile), then follow [Visuals](visuals.md#choose-the-path) for the drafts. Flag unresolved product behavior as a User Experiences decision and show which screen or state depends on it.

**UserScreens** is retired as a separate document: its Feel/Flow/Show intent now lives in the screen specs ("What should catch the eye first, and what can wait?"). If a project already has a `UserScreens` record, read it as a source, and offer to fold it into Design Profile. Create a new separate UserScreens document only if the user explicitly asks for one. An optional, user-requested [design export](formats.md#design-export) follows the reviewed Design Profile.

For each document, share the starting point and use its own [question subset](#document-questions). Start with unresolved high-level context and decisions, then deepen the discussion with follow-ups based on the user's answers, examples, corrections, and earlier chat. Ask one focused question at a time and explain why it matters. The subsets are starting points, not a fixed questionnaire. Reuse known answers and inspect implementation facts directly; when the needed context is available, draft without an extra question.

Prepare selected documents in the [local workspace](local-workspace.md) and show them in chat with file links, or work entirely in chat/IDE when requested. Ask for missing product decisions before presenting the draft. Saving follows the approval rule in [SKILL.md](../SKILL.md). Explain changes to agreed scope through the scope-confirmation flow. Verify saved records and complete their impact reviews. If the user skips a document, move on. Show proposed replacements of human-approved decisions before applying them.

For a preview that may be saved, persist the target ID and revision, or that the target is missing, in the local draft metadata described in [Local workspace](local-workspace.md#location-map-and-draft-baselines). Include any source record revisions the draft depends on. Before saving that preview, compare its baseline with the current records. If a revision changed or a previously missing target now exists, read the changes and refresh the draft and impact review. Ask only if the refreshed proposal changes the agreed scope or needs a missing decision. Use the verified baseline revision for the save and handle conflicts the same way. Update the intended record in place and report its link and verified revision.

User Experiences uses a standard User Story record. Repeat its exact-title lookup immediately before creating it so an existing record can be reused. Read project constraints before choosing devices, a stack, or a deployment target. If the user selects Tag Catalog, follow the [catalog and assignment rules](tags.md).

### How to find the stories

Use **story mapping** (Jeff Patton): lay the user's steps out in order, and write the stories under them.

1. **Walk the backbone.** Take the Brief's core loop or main workflow and list the user's steps in order, for example *open the link → play the course → see the result*.
2. **One story per distinct want.** Under each step, write a story wherever the user wants something different. Merge steps that share a trigger (seeing the result and retrying happen at the same moment). Split any story with more than one trigger.
3. **Cut the first slice.** The smallest set that works end to end is the *walking skeleton*. Fit it to the Brief's appetite; that slice is **P0 · Must**. The next slice is **P1 · Should**. Anything else worth keeping is **P2 · Could**. Every story uses the same format, whatever its priority. What the Brief lists under Won't have stays out entirely. Ask the user to confirm the Should and Could split.
4. **Move qualities out.** Speed, smoothness and security aren't steps the user takes. Put them in Technical Stack and success measures, not in stories.
5. **Check what the platform forces.** Look for situations every user will hit even though nobody asked for them: browser rules (pointer lock, autoplay), permissions, going offline, sessions expiring. Add a "Done when" check where one affects a story, describe it as an outcome, and mark it *(proposed)* until the user confirms it.

## Asking good questions

The goal is to get the decisions that change the document with as few questions as possible. A question is **critical** when the answer changes what is built, who it is for, the scope, or how success is judged. If every reasonable answer would produce the same document, don't ask: pick a sensible default and say which one you picked.

**Defaults are for implementation details, never for constraints.** Constraints are facts only the user knows, and every later decision rests on them. Always ask about them, even when a default seems obvious:
- who builds and maintains it, and what they know
- the weakest device or environment it must support
- the money limit
- the data it keeps, and whether any of it is personal
- what later plans today's choices must not block

A guessed constraint is a hidden decision.

**How to ask**
- **Highest level first.** Settle who and why before what and how. A wrong audience makes every later answer wrong.
- **One decision per question.** Send one question, or a small batch of up to four independent ones with the host's question tool. Never stack sub-questions inside one question.
- **Give concrete options.** Offer 2–4 options, each with its consequence in one line, and put your recommendation first. *"Chrome only, Chrome and Firefox, or every desktop browser including Safari?"* beats *"Which browsers?"*.
- **Say why it matters,** in one line, so the user can judge how carefully to answer.
- **Read before asking.** Don't ask what the checkout, the saved documents or earlier answers already say.

**Stay at the document's level**

| Document | Ask about | Don't ask about (it belongs elsewhere) |
| --- | --- | --- |
| Product Brief | Audience, why, value against alternatives, appetite, what is out, success | Formulas, UI details, frame rates, libraries |
| User Experiences | Each need: who, trigger, how often, priority, what "done" looks like | Screen layout, edge cases nobody will hit |
| Technical Stack, Architecture and Decisions | Platforms, engine or framework, data, hosting, performance budgets, technical risks, the main parts and how they behave, and the alternatives for each big choice | Product scope already settled in the Brief; code-level detail |
| Design Profile | Direction, the first screens, what catches the eye first | Behavior the stories haven't decided |

Ask for the **direction**, not the detail, when precision isn't needed yet. Ask *"speed first, precision first, or balanced?"* rather than for the score formula.

**Using the answers**
- If an answer is about something other than what you asked (for example, it describes the game mode rather than the player), record what it decides. Then re-ask the missing part once, in a different way.
- Label anything you add without the user's input *(proposed)* or *(assumption)*, and confirm it before saving.
- **Stop asking** when every section can be written without guessing.
- **Never save a product decision as "Open".** If the user wants to postpone a decision, write it under the Brief's Won't-have list, as a Could story, or as an *(assumption)* to test.

## Document questions

Use the relevant subset for every selected document. Adapt the wording to the project's context, skip answered questions, and extend the discussion when a reply reveals missing decisions, conflicting goals, exceptions, or new constraints. Carry answers into the draft as the conversation develops.

| Document | Starting question subset |
| --- | --- |
| Product Brief | Who is the main user, and in what situation? Why would they pick this over what they use today? What is one session or use, and what does it produce? What is the appetite for the first version, and what is explicitly out? How will you know the first version succeeded? |
| Technical Stack | Work in three tiers. **1. Look up, don't ask:** the existing stack from the checkout, platform rules from official docs, provider limits from their docs. **2. Constraints (always ask):** Who builds and maintains it, and what do they know? What is the weakest device it must run well on? What existing systems or accounts must it use? What is the money limit? What data does it keep, and is any of it personal? What must still work when something fails? What later plan must today's choices not block? **3. Decisions:** for each hard-to-reverse choice, offer the real alternatives with their costs and a recommendation (see Technical Decisions). |
| Technical Decisions | For each hard-to-reverse choice: what forces it (requirements, budgets, constraints)? Which real alternatives exist? What does each cost? Which one does the user accept? |
| System Architecture Design | Mostly worked out from the stories and stack, then checked with the user: Where does each part run, and what is outside the system? What are its main parts, and which story does each serve? What data does it keep, where, and for how long? Which modes or states does it have? What must happen on the main path, and when something fails or the page reloads? |
| User Experiences | Which step of the core loop is this, and when exactly does the need arise? Who exactly hits it? What do they do today, and what does it cost them in time, mistakes or worry? How often does it happen? Is it Must (P0: without it the first version fails), Should (P1: next in line) or Could (P2: nice if there's room)? What would they notice that tells them it works? Which failure would they actually run into, and what must they be able to do then? Leave the remaining edge states to tickets. |
| Design Profile | Answer the [design-direction questions](formats.md#design-profile): What should using it feel like, and what wins when feelings conflict? What must never break? Which colors and type carry the look? How do things look and move? What does the user hear? How does tension or effort rise and fall? What inspires us, and what don't we take? What may the builder invent? Ask the user for every fixed answer you can't trace to a document or earlier decision. Is this a change to existing components, or a new flow that needs new screens and components? |
| Screen Inventory | Which screens, states, and devices need coverage? Which visuals already exist? What is missing? Which source journey or design does each visual represent? Do the screens belong in the Canvas (a renderer, via Create Visuals), or is an explicitly requested still image needed? |
| Tag Catalog | What does each tag mean? Which records should it find? Do proposed tags overlap? Which stable IDs, labels, assignments, or retirement decisions need agreement? |
| Review Report | What artifact and version are being reviewed? Against which requirements or criteria? Which findings affect the user's decision? What remains unresolved? |
| Review Evidence | Which claim must be demonstrated? Which artifact or interaction proves it? What environment and version were checked? What does the evidence cover, and what remains unverified? |
| Other requested documents | Establish the document's purpose, reader, source material, decisions, and expected output, then form a subset specific to that purpose. For legacy design-canvas content, clarify ownership and intended use before applying the current Design Profile flow. |

## Choose a visual direction

1. Read the project description, Product Brief, User Experiences, and any existing Design Profile (or legacy UserScreens) needed for the request. Identify the screens, audience, and task that the references should serve.
2. If the direction is unresolved, present two or three distinct, relevant options using the existing interface, user-provided examples, or accessible references. Inspect any referenced screenshots or previews and explain the specific layout, visual hierarchy, or styling decision each option would inform. No particular gallery or service is required.
3. Ask the user which direction to use and wait for their choice before applying it to the design documents or drafts. A recommendation helps the user compare the options. A direction the user has already chosen for the same scope can be reused unless they ask to revisit it.
4. Record the selected direction and the traits the user wants to adopt in the Design Profile. Use that direction to answer the Design Profile's direction questions, and when creating visual drafts or preparing a requested design export.
