---
name: agentbuild-v2
description: Work with AgentBoard V2 projects, documents, design components, milestone tickets, QA handoffs and release readiness. Use only with the V2 board.
argument-hint: "[Setup | Create Documents | Create Visuals | Create Tickets | Review QA | Release Readiness] <project and details>"
disable-model-invocation: true
license: MIT
metadata:
  compatibility: Local Claude Code (terminal or desktop app). Live board operations require the AgentBoard MCP connection and a running local Docker Compose installation.
  version: "2.0.0-dev-claude"
---

Request: $ARGUMENTS
