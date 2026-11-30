# Create Visuals

Use this contract when running Create Visuals. Apply the [change review rules](reviews.md) to new screens and feature changes, keeping impact findings with the local/chat proposal during preparation. Uploads follow the approval rule in [SKILL.md](../SKILL.md).

For an explicit chat-only request, discuss and write the specification in chat; defer workspace preparation and file-based builds until requested. Report only the preparation actually completed.

## The model: screens built from shared components

| Layer | What it is | Who changes it | Where it lives |
| --- | --- | --- | --- |
| **Design Profile** | The design direction in words: Fixed, Guided, Open | The user, with you | A document |
| **Components** (`CMP-…`) | Shared parts: button, table and row, dropdown, input, interaction, HUD counter… Each has a job and a few **fields** (switches) | You build the code; the user or you change the **values** | The renderer (code) + AgentBoard (values) |
| **Screens** (`SCR-…`) | Full screens laid out by you, built only from components | You | The renderer |

- **AgentBoard is the source of truth for component values.** Read `get_design` before changing design code or implementing a screen. Never hard-code a value that a field controls.
- **Code and values are kept apart.** A value change never needs a rebuild. Code changes (a new component, a new field, a new layout) upload a new **renderer**.
- **One Draft, saved versions (the recipe book).** Live is the printed recipe book builders cook from; the **Draft** is the notebook where changes collect; **Save as vN** prints a new edition. Every renderer upload and switch change goes to the Draft. Builders and tickets only use **saved versions**, and older versions stay readable.
- **Saving is the user's step.** Save the Draft as a version only after the user approves that exact Draft (`save_design_version`, with a short name and a one-line reason). Each changed component, and every screen using it, moves up a version with the reason recorded.
- **Components are shared by default.** A change to one component shows on every Draft screen that uses it.
- The **Canvas** tab (`/#project/<id>/canvas`) shows one board at a time: the Draft or any saved version, picked from the version menu, with the navigator, the screen, and its component rows. The user can change switches in the Draft, save, discard, or start the next round there. Old HTML canvases are listed in the same menu as legacy.

| Tool | Use |
| --- | --- |
| `get_design(project, version)` | `"live"` (default; build from this), `"draft"`, or a saved number |
| `publish_renderer` | Upload code and layouts into the Draft |
| `set_component_values` | Change switches in the Draft |
| `save_design_version` | Freeze the Draft as vN, only after the user's approval |
| `discard_design_draft` | Return the Draft to Live, only when the user asks |
| `start_design_draft` | Next round: `from_version` for minor changes, or `fresh` for a full rebuild |

## Choose the path

Pick the lightest path, and say which one you chose and why.

| Path | Use when | What you do |
| --- | --- | --- |
| **Minor changes** | The look of existing parts changes: shape, size, density, colour choice, speed… | If the Draft is clean, `start_design_draft(from_version)` (usually Live). `set_component_values`, show the user the Draft in the Canvas tab, save after approval. No code. |
| **Update the renderer** | A new or changed component or field, or a screen's layout changes | Start from a version as above, then steps 3–7 for the changed parts |
| **Full rebuild** | A new visual direction, or the board no longer fits | `start_design_draft(fresh=true)`, then all the steps below. Keep IDs for parts that mean the same thing. |
| **First design** | The project has no renderer yet | All the steps below |

If the Draft already has unsaved changes that you did not make in this session, show them to the user and ask whether to keep building on them, save them first, or discard them.

## Steps

1. **Read the inputs.** User Experiences for needs, Design Profile for the direction, `get_design` for current components, values and screens. Prepare missing local folders under the current command authorization.
2. **Map every screen to a story.** Show screens with no story to the user as a scope question, and wait for an answer before drawing them.
3. **Propose the components first, and wait for approval.** Present one compact table:

   | Component | Job | Fields (options) | Used on |
   | --- | --- | --- | --- |
   | `CMP-button` · Button | One action per screen | Shape (Rounded · Pill · Square) · Fill (Outline · Solid) · Glow (0–1) | Start, Pause, Result |

   - Only reused or core parts become components. One-off decoration stays inside its screen.
   - Fields come from the Design Profile: a **Fixed** answer is not a field, or only offers options that keep it true. A **Guided** answer becomes a small set of options. An **Open** answer is your choice, and becomes a field only if the user will want to tune it.
   - 1–6 fields per component, each either 2–12 named options or a number range with a step. Colours are options naming the Design Profile's palette, never free hex.
   - Interaction (hover, press, focus, motion speed) is a component too.
4. **Write the [design narrative](#design-narrative)** for the selected screens, naming the components each one uses. Wait for approval, especially of its Fixed lines.
5. **Build the renderer** in the project's real stack (see [Build the renderer](#build-the-renderer)).
6. **Check it locally** before any upload: open `renderer.html` directly. It lists every screen and preview. Check each screen's "Done when" rows and the Design Profile's "Never break" row first, then every state, every component preview, and a few field changes through `&values=`. Report what you checked.
7. **Upload into the Draft.** Run `publish_renderer.py` (Claude: `${CLAUDE_SKILL_DIR}/scripts/publish_renderer.py`) with a one-line `--note`, plus `--layout-notes` naming each existing screen whose drawing changed and why. It verifies the uploaded digest. Uploading is a storage write, so follow the approval rule in [SKILL.md](../SKILL.md); it does not change what builders use.
8. **Review the Draft with the user.** Give the link `/#project/<id>/canvas?version=draft&screen=SCR-…`, open it to confirm every screen loads, and list the Draft's changes from `get_design(version="draft")`.
9. **Save after approval.** On the user's explicit approval of this Draft, call `save_design_version` with a short name and a one-line reason. Read back the new Live version and report it. Never save on your own judgment.

If a new renderer narrows a field so a current value is no longer accepted, the upload is refused. Ask the user which replacement to use, and pass it with `--replacements`.

## Build the renderer

A renderer is one built HTML entry (default `renderer.html`) plus a `manifest.json`, kept with the project's design sources, for example `docs/designs/renderer/`.

- **Include the runtime:** inline `scripts/design-runtime.js` into the entry, then call `AgentBoardRenderer.register({ screens, previews })` once.
- **Screens:** `"SCR-…": (root, values, state) => …` draws one screen in one state. Use `{ mount, update, destroy }` for heavy parts, such as a WebGL scene, so value changes update instead of rebuilding.
- **Previews:** every component needs `"CMP-…": (root, values) => …`, drawing its main states side by side for its card (about 300 × 90 px).
- **Still frames:** draw every screen and preview as a still image in a fixed, representative pose. No idle animation, moving targets, flicker or loops, so reviews compare like with like and a value change is the only thing that moves. Show motion as named states instead (for example `critical-hit`). Hover and press feedback on controls is fine.
- **Tag every part:** the root element of each drawn part gets `data-component="CMP-…"` (`AgentBoardRenderer.tag`). For parts inside a canvas, place transparent tagged rectangles over them. Tags let the page outline a component and open its card when clicked.
- **Read values, fall back to defaults:** `values["CMP-button"].shape`, with the manifest default when a value is missing (local checks).
- **Real stack:** web projects use the project's components or React and Mantine; native projects draw the closest web approximation and label it "Approximation – not native controls". The renderer must not use a dev server, CDN, `fetch` or storage: it runs sandboxed with `connect-src 'none'`.
- **Manifest:** `protocol: 1`, `entry`, `files` (the runtime files to upload; JPG not PNG, see [JPG image uploads](image-uploads.md)), `components` (id, name, job, fields with `options: [[value, label], …]` or `range: {min, max, step}`, and `default`), and `screens` (id, name, stories, states, uses). Field order is the order shown on the cards.
- **Limits:** up to 200 files and 12 MiB; 80 components and 80 screens.

## Design narrative

Write the narrative before building, and show it to the user first. It is the **screen spec** for one flow and one version, saved as `design-narrative.md` beside the renderer sources. The shared direction is answered once in [Design Profile → Design direction](formats.md#design-profile); the narrative refers to it and doesn't repeat it.

**Write for quick review:**
- **One small table per screen,** answering the same six questions by short label. A legend at the top maps each label to its full question.
- **Mark how binding each answer is** in a Layer column: Fixed · Guided · Open, as in the Design Profile. Use words, not icons.
- **Short answers:** phrases of about 15 words at most, separated by ` · `, and arrows (`→`) for order. No paragraphs.
- **Length budget:** about eight lines per screen.
- **Fix only what the stories, constraints and the user's decisions require.** Exact pixel values, timings and labels are examples unless they are real limits.

```markdown
# Design narrative · <flow> · vN

Direction: Design Profile → Design direction. Sources: User Experiences rN · System Architecture Design rN.

**Layers:** Fixed · Guided · Open, as defined in the Design Profile

| Label | Full question |
| --- | --- |
| Job | When does someone see this, and what must it help them do? |
| Must show | What must it show, and what must they be able to do? |
| Eye first | What should catch the eye first, and what can wait? |
| States | What states can it be in? (include what the platform forces: loading, refused permission, offline) |
| Built from | Which shared components does it use? |
| Done when | How do we know it works? |

## SCR-<slug> · <name> · stories N, N

| Question | Layer | Answer |
| --- | --- | --- |
| Job | Fixed | <moment · job> |
| Must show | Fixed | <item · item · item>, traced to the stories |
| Eye first | Guided | <first → second → later> |
| States | Fixed | <state · state · state> |
| Built from | Guided | <CMP-… · CMP-…> |
| Done when | Fixed | <1–3 outcome checks> |
```

- **States you think are missing:** list them as a proposal under the table, and don't draw them.
- **"Done when" is the test.** Any design that passes it and fits the design direction is acceptable.
- **Record your open choices:** after building, add a **Choices** line under each table with the layout choices made and a one-line reason each.

## Implementation and tickets

- A build ticket names the saved board version and screen it implements, for example "Canvas v4 · `SCR-hud`", in its description and acceptance criteria. Never point a ticket at the Draft.
- Product code reads component values from `get_design(version=N)` for that saved version into the product's theme or tokens.
- When a new version is saved, list open tickets that name an older version and the screens that changed, and ask the user whether each should move to the new version or finish on the old one.

## Legacy canvas publications

Projects published before saved board versions keep their HTML canvas versions on the Design Profile. They appear as "Legacy canvases" in the Canvas tab's version menu and open at `/#canvas/<profile-id>/<version>`. Do not create new canvas publications unless the user asks for one; use the renderer and the Draft instead.
