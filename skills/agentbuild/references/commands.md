# AgentBuild command guide

Start with the skill name and one of these four commands. In Codex, write `$agentbuild Create Tickets` and describe the work in the same message. In Claude Code, use `/agentbuild Create Tickets`. Give details in ordinary sentences. Document impact reviews and ticket scope checks run inside these workflows. Scope changes need the user's decision; documents and designs are prepared locally or in chat before the reviewed version is approved for storage. See [Change reviews](reviews.md).

## Setup

- Find the project or create it by name (an agent-proposed name is confirmed first), initialize missing roles, offer updates for roles still on an old default, and check the core documents. The Setup command authorizes these steps; role updates need the user's yes.
- **Input** — Project name or existing ID. Include the checkout path if needed.
- **Output** — Links to the project and its roles, the status of the four core documents, a health check (Tag Catalog, untagged records, story quality, tickets without native criteria), prepared local planning/visual/evidence folders, and one recommended next command. See [Local workspace](local-workspace.md). [Setup contract](planning.md#project-structure)

Example: “AgentBuild Setup PocketMap.”

## Create Documents

- Check which core documents exist, then prepare the selected documents one at a time using their own [question subsets](planning.md#document-questions) and follow-ups from the conversation. The order is Product Brief → User Experiences → Technical Stack (with System Architecture Design and the Technical Decisions log) → Design Profile. The Product Brief is one page that answers what it is, why we build it, who wants it, how it differs and what success looks like, plus its boundaries. Agents ask only [critical questions](planning.md#asking-good-questions) and never save a product decision as Open. Use User Experiences for product needs and Design Profile for screen intent (Feel, Flow, Show) and concrete designs. Stories get stable IDs, a specific persona, a real "so that", priority and 2–4 "Done when" checks, and must pass the [story quality bar](formats.md#story-quality-bar). Every saved document carries feature tags, and Tag Catalog changes are proposed together with the stories.
- **Input** — Project name or ID. Name documents to limit the scope or give changes for an existing document. “All” selects the four core documents. Local drafts and chat previews are the default; “chat only” avoids local files. For Tag Catalog, give the tags or assignments to change.
- **Output** — Document status, reviewable local/chat drafts, local screen drafts when Design Profile is selected, and links and revisions after approved content is saved. [Document contract](planning.md#planning-documents) · [Tag Catalog](tags.md)

Example: “AgentBuild Create Documents for PocketMap.”

## Create Visuals

- Prepare the Design Profile's concrete screen designs: choose the light path (updated screen blocks plus JPGs) or the full canvas, present the narrative, and draft in the project's real UI stack: React/Mantine for web, preview screenshots for native apps. Every screen has an `SCR-` ID and lists the story IDs it serves. A screen with no story is raised as a scope question, not drawn. Review and revise locally before uploading the approved version.
- **Input** — Project and optional flow, screens, states, or ticket to link. Use User Experiences for needs and Design Profile for screen intent and design choices. Sources may be local/chat drafts or saved records. For a project canvas, put current screens first and planned screens after.
- **Local output** — A version folder in the [local workspace](local-workspace.md), containing `design-narrative.md`, a built `gallery.html` with readable narrative notes and the screen drafts (Mantine or native screenshots), their bundled local assets, `canvas-files.json`, and source baselines. Prepare `publication.json` with exact saved source revisions when the approved package is ready for upload.
- **Published output** — A numbered canvas publication attached to Design Profile. Follow the [single publication and verification procedure](visuals.md#publish-and-verify).

Example: “AgentBuild Create Visuals for PocketMap. Show the saved-places screens and an empty saved list.”

Follow-up after review: “Upload this version and link it to the empty-state ticket.”

## Create Tickets

- File work or bugs in a project milestone.
- **Input** — Project, milestone, type (FE, BE, FE-Bug, BE-Bug, or Bug), and the requirements or report. Context IDs and managed tags are optional. Say if a missing milestone should be created.
- **Output** — Planned AgentBoard tickets, each serving one story ID, with 3–5 [bounded criteria](tickets.md#write-bounded-criteria) in the native `criteria` field, each tagged `[auto]`, `[sim]`, `[device]` or `[review]`, an Out of scope line, the work type and execution route, and applicable Context links and tags. A request for a ticket-plan draft instead produces local `ticket-plan.md` and its chat preview without filing records. [Ticket contract](tickets.md) · [Local workspace](local-workspace.md)

Example: “AgentBuild Create Tickets for PocketMap, First Release. FE-Bug: tapping Save leaves the form open and shows no confirmation.”

## Continue an existing ticket

In Codex or Claude Code, ask to execute the existing ticket by name or link. Use the same follow-up after creating a ticket in either IDE. In AgentBoard’s InApp Assistant, select the reviewed ticket and use Edit mode once its checks and execution setup are ready.

PocketReminder example: “Continue PocketReminder’s existing Forms and details ticket. Read the approved requirements and pinned Canvas before editing. Verify that older item types remain editable without appearing in the add menu. Link the exact capture or test result to that criterion and open it from the ticket before reporting completion.”

1. Read the current ticket and Context. For this example, the Context includes the approved Design Profile and exact Canvas version. Keep legacy item editing and the add menu behavior within that reviewed scope.
2. Run the relevant checks on the implementation. Upload the report and any captures as Outputs. On the criterion, link the exact verified report section and revision or screenshot filename and digest. If proof is missing, stale, or incomplete, leave the criterion unverified and tell the user what remains.
3. In AgentBoard, open PocketReminder → Tickets → Forms and details. Read the criterion, open its proof, and confirm it shows the result for that check. Follow the [evidence completion procedure](tickets.md#evidence-completion-gate), including partial uploads. Changes to requirements or design still go through local review and explicit approval before upload.
