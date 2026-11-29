# Project tags

Tags are how people filter AgentBoard. An untagged record cannot be found by feature, so every requirement document, ticket and evidence document gets at least one tag. "No tag" is a defect to report, not a neutral default.

## The catalog

Each project has one `unclassified` document titled `Tag Catalog`. Look it up by exact title and reuse its ID. If several match, link them and ask which to use.

Use one section per stable lowercase ID. Agents and the record editor share this format.

```text
## saved-places
Label: Saved Places
Kind: feature
Meaning: Saving places to the library and organizing them into lists.
State: Active
```

Keep the catalog small: aim for 5–12 tags. Use two kinds only.

| Kind | What it names | Examples |
| --- | --- | --- |
| `feature` | A product area a user would recognize. Derive these from the User Experiences stories, one tag per group of related stories. | `search`, `saved-places`, `import`, `icloud-sync`, `sharing` |
| `facet` | A cross-cutting kind of work that cuts across features. Only these three unless the user adds more. | `qa` (integration or release checks), `decision` (spikes and open product decisions), `design-system` |

Do not create tags for statuses, roles, document types, milestones or platforms. AgentBoard already has fields for those, and duplicating them in tags makes filtering worse.

A tag is too broad if more than about 40% of tickets would carry it. It is too narrow if it fits only one ticket. Merge or split it.

## When the catalog is created

- **Setup** proposes the catalog if it is missing and User Experiences exists (see [Setup](planning.md#project-structure)).
- **Create Documents** proposes or updates it whenever User Experiences gains or loses a feature area.
- Show the proposed catalog in chat, with the number of existing records each tag would cover. Save it under the approval rule in [SKILL.md](../SKILL.md).

Users may add tags, revise labels and meanings, or change `Active` to `Retired`. Keep retired IDs for historical searches. The backend validates assignments and refuses to remove catalog entries.

## Assigning tags

Use the native `tags` array on documents and tickets.

| Record | Required tags |
| --- | --- |
| User Experiences story | One `feature` tag, written in the story block (see [Formats](formats.md#user-experiences)). The document itself carries every feature tag its stories use. |
| Product Brief, Technical Stack, System Architecture Design, Technical Decisions, Design Profile | Every feature tag the document covers. Leave a document untagged only if it really is project-wide, and say so in its description. |
| Ticket | The feature tag of every story it serves. Add `qa` or `decision` where that applies. |
| Evidence (`review-evidence`, `screen-inventory`, `review-report`) | Copy the tags of the ticket it proves. |

If no active tag fits, propose a catalog change. Do not save an untagged record silently. For an explicit reassignment, send the complete intended array with the current revision.

## Naming evidence documents

Use `<ticket key> · <Report | Screenshots> · <YYYY-MM-DD>`, for example `PM-05 · Report · 2026-11-29`. Write the rest of the title in the project's working language, and use the same language for every evidence document.

## Finding related work

Use `list_records(kind, project, tag)` separately for tickets and documents. Follow pagination and match stable IDs. For several tags, intersect or union the results depending on the question. Tags find candidates; they do not prove that two records agree.

## Backfilling an untagged project

When Setup or Create Documents finds untagged records, report how many there are. Propose assignments in one table (record, proposed tags, why) and apply them after approval. Read the records back. Backfilling changes metadata only, so it starts no content impact review.
