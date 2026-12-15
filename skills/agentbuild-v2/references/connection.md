# Connect Codex and Claude Code

The command guide is available offline. Setup checks the live session before changing records. AgentBoard runs locally as the React UI, API and PostgreSQL in Docker Compose. Its MCP launcher starts a standard-I/O server in the running API container. Use the shared database through MCP.

## Check the current session

The V2 launcher is `scripts/agentboard-v2-mcp` in the V2 checkout. Use that launcher for every bundled helper too. Verify its path before use, including when tools have similar names. Require V2 QA tools on the same server before a write. Never fall back to the legacy server or use its default port.

1. Look for the configured native MCP server (the V2 registration uses `agentboard-v2`). Accept an existing alias if the user or host configuration identifies it as the intended AgentBoard instance. Discover the tools for this request and call `list_records` with `{"kind":"projects","limit":1}`. A successful empty list is a valid connection. For nonempty results, the launcher returns a record_url using the published port of the same Compose instance. Follow that origin for all links.
2. If that fails, check the intended live checkout and service. From the AgentBoard repository, `docker compose -p agentboard-v2 ps` shows service health. Check `http://127.0.0.1:8180/` for the default browser UI. The proxy serves only `/api/` to FastAPI. The API container has its own health check, so a page at `/healthz` on port 8180 does not prove API health.
3. Verify the host's registration with `codex mcp get agentboard-v2` or `claude mcp get agentboard-v2`. For Claude local scope, use the same working directory/project context as the registration. When a running chat predates registration or has a closed transport, validate in a fresh session. If the intended host lacks access to local Docker, report that restriction. A healthy stack, registration output and a direct stdio probe each answer a different question.

## Install only as requested

Install from the AgentBoard checkout using `python3 scripts/install-agentbuild-v2.py install --host codex --scope project` or `--host claude`. Project targets are `.agents/skills/agentbuild-v2` for Codex and `.claude/skills/agentbuild-v2` for Claude. Use `--project /path/to/your/project` for another checkout, or `--scope personal` for `~/.codex/skills/agentbuild-v2` (the folder Codex reads personal skills from) or `~/.claude/skills/agentbuild-v2`.

Use the same options with `update` or `uninstall`. Updates preserve the previous managed bundle outside skill discovery. Modified or unmanaged installations are refused. Both hosts install the same skill folder: one `SKILL.md`, the references (with a host guide for each) and the helper scripts. Codex invocation policy ships in `agents/openai.yaml`. For Claude Code, the installer adds the Claude header from `hosts/claude.md` (explicit-only, with the request line) and leaves out the Codex metadata. The installer does not register MCP or change credentials.

Use the V2 checkout and the V2 stack. Preserve the original registration and installation. With the app running, register the MCP launcher from the **AgentBoard checkout**, even when the tracked project's code lives somewhere else. These are host setup commands, entered only for the client the user wants to configure.

```sh
codex mcp add agentboard-v2 -- "$PWD/scripts/agentboard-v2-mcp" Codex
claude mcp add --scope local --transport stdio agentboard-v2 -- "$PWD/scripts/agentboard-v2-mcp" Claude
```

Claude Code local scope is per project directory. To register the same launcher for a session launched from a different code repository, run the registration from that directory and give it the absolute path to the AgentBoard launcher. A user-scope registration is a separate choice when the user wants it across projects. The process must be able to run Docker locally. This launcher is for local hosts. Cloud access requires a supported transport and deployment of its own.

Open a fresh session. Setup starts with a real project read. Use the [record model](records.md) for writes. If native MCP is unavailable, report which checks succeeded and suggest the specific repair. Verify live operations from native MCP tool results.

For app setup, open the README from the configured AgentBoard checkout. For host behavior, use the [Claude Code skill guide](https://code.claude.com/docs/en/skills) and [MCP guide](https://code.claude.com/docs/en/mcp).
