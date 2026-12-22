# AgentBuild V2

For `develop/agentboardV2`, use [agentbuild-v2](agentbuild-v2/SKILL.md). Follow the [V2 installation and MCP guide](agentbuild-v2/references/connection.md) for Codex or Claude Code. Keep the V1 registration separate.

## Legacy AgentBuild for V1

AgentBuild connects Codex or Claude Code to AgentBoard. It has four workflows: Setup, Create Documents, Create Visuals and Create Tickets.

One skill serves both hosts: `agentbuild/`.

| Inside `agentbuild/` | Contents |
| --- | --- |
| `SKILL.md` | The entry every host reads |
| `references/` | The workflow contracts, plus one host guide each: `claude-code.md` and `codex.md` |
| `scripts/` | Helper scripts both hosts run |
| `agents/openai.yaml` | Codex invocation policy (Codex installs only) |
| `hosts/claude.md` | The Claude Code header: explicit-only, with the request line |

**Install with the script, not by copying the folder.** For Claude Code it puts the Claude header on `SKILL.md` and leaves out the Codex files.

## Install

You need Python 3.12+ and Codex or Claude Code. Live board work also needs the AgentBoard service running in Docker; see the [setup guide](../README.v1.en.md#install-the-service).

Run from the AgentBoard checkout. For every project on your machine:

```sh
python3 scripts/install-skill.py install --host claude --scope personal
```

For one project:

```sh
python3 scripts/install-skill.py install --host claude --scope project --project /path/to/your/project
```

For Codex, replace `claude` with `codex`. Use one scope per host to avoid duplicate copies.

## Connect to the board

Installing the skill does not register the board connection. Follow the [connection guide](agentbuild/references/connection.md).

## Use

Start a new session. In Claude Code, type `/agentbuild Setup My Project`. In Codex, type `$agentbuild Setup My Project`. The skill runs only when you call it.

## Update or remove

Pull the latest checkout, then rerun the installer with `update` or `uninstall` and the same host, scope and project options. `update` backs up the previous copy. The installer refuses to change a copy you edited or one it did not install; move that folder somewhere outside the skills folders first.

## Change the skill

- Rules for every host: edit `agentbuild/SKILL.md`, `agentbuild/references/` or `agentbuild/scripts/`. Write each rule once.
- Host-specific steps (tool names, script paths, browsers): edit `references/claude-code.md` or `references/codex.md`.
- The Claude header (description, argument hint, invocation): edit `hosts/claude.md`.

Then run the checks and `update` your installed copy:

```sh
python3 -m pip install -r scripts/requirements-checks.txt
python3 scripts/check-skills.py
python3 -m unittest discover -s scripts/tests -v
```

Licensed under MIT; see [LICENSE.txt](agentbuild/LICENSE.txt).
