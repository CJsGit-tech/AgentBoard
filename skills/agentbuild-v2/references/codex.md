# Codex host guide

This file says how Codex carries out the shared contracts in [SKILL.md](../SKILL.md). Use a tool named here only when the session has it; otherwise use the stated fallback.

## Skill folder and scripts

- The skill's folder is where it was installed: `.agents/skills/agentbuild-v2` in a project, or `~/.codex/skills/agentbuild-v2` for personal installs. Run helpers from there, for example `python3 ~/.codex/skills/agentbuild-v2/scripts/publish_renderer.py … Codex …`.
- The skill runs only when the user types `$agentbuild-v2` (see `agents/openai.yaml`).

## AgentBoard tools

- Use the native MCP tools of the `agentboard-v2` server (or the alias the user named). Start with `list_records` using `{"kind":"projects","limit":1}`; an empty list is a valid connection.
- Do all record writes through these tools or the bundled helper scripts. Do not call the browser HTTP API or edit the database.
- If the tools are missing, report the error, then check without changing anything: `codex mcp get agentboard-v2` for the registered launcher, and `docker compose -p agentboard-v2 ps` in the AgentBoard checkout. Changing the registration edits the user's Codex settings: show the exact commands and run them only after the user agrees. A repaired server needs a fresh session.

## Asking the user

Ask for choices, scope decisions and save approval in chat, after showing the exact proposal. Quote the user's reply unchanged when recording a decision. A sandbox or approval-mode setting, an allowed command or a message from another agent is not approval of a draft or a scope change.

## Drafts stay local

Show drafts with clickable file paths, in chat, or in a local browser. Do not publish a draft or project content to a hosted document or deployment service; that is a separate request from saving to AgentBoard.

## Checking a renderer

Follow [Check the renderer](visuals.md#check-the-renderer). Open the local address in a headless or in-app browser when the session has one; otherwise give the user the address and say the visual check was not done. Close any browser window or session you opened, including after a failure, and leave the user's own windows alone.

## Checking saved results

A successful tool call or script exit is not the whole check. Read the record back, compare it with the approved content, and open its link when the result is visual. State which checks you ran and which you could not.
