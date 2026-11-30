---
name: agentbuild
description: Run one of four named AgentBuild workflows on the local AgentBoard app - Setup, Create Documents, Create Visuals, or Create Tickets.
argument-hint: "[Setup | Create Documents | Create Visuals | Create Tickets] <project and details>"
disable-model-invocation: true
license: MIT
compatibility: Local Claude Code (terminal or desktop app). Live board operations require the AgentBoard MCP connection and a running local Docker Compose installation.
metadata:
  version: "0.2.0-claude"
---

Request: $ARGUMENTS
