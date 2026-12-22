# AgentBoard V2

[繁體中文](README.md) · **English** · [Development and tests](V2.md) · [Changelog](CHANGELOG.md) · [MIT](LICENSE)

AgentBoard brings product managers, designers, engineers, QA and AI agents together to plan milestones, track tickets, review designs and verify builds. This branch is a local development preview.

![Tickets, owners, status and due dates for the fictional Forno Natale bakery](assets/agentboard-v2-tickets.png)

<a id="install-the-service"></a>

## Start V2

Install Git, Docker Compose and OpenSSL. Use a separate directory to preserve your V1 setup. From an existing V2 checkout, run only the last two commands.

```sh
git clone --branch develop/agentboardV2 --single-branch https://github.com/CJsGit-tech/AgentBoard.git AgentBoard-V2
cd AgentBoard-V2
./scripts/setup.sh
docker compose -p agentboard-v2 ps
```

Open [AgentBoard V2](http://127.0.0.1:8180/#projects). Choose English or Traditional Chinese at the top right. Design previews use port 8181. First startup creates a separate database and generates `.local/db_password`. Keep the password file with the database. To stop V2 and retain data, run `docker compose -p agentboard-v2 stop`.

## Try a bakery preorder site

1. **Projects**. Create Forno Natale. Describe how customers select a panettone flavor, quantity and pickup date. Save and open the project.
2. **Roles and Documents**. Define instructions and skills for a designer, frontend engineer and QA reviewer. Document two flavors, prices, stock and pickup dates.
3. **Canvas**. Design a product card before composing the order page. Choose whether to change a shared component or one instance. Send preview edits to an agent for a new draft.
4. **Milestones and Tickets**. Create a product selection milestone and add a ticket to update the subtotal when the flavor changes. Adjust scope in Plan. Active work stays in its milestone.
5. **QA & releases**. Start a feature checklist with the build and time. Confirm stock before checking that two loaves cost twice the unit price. Retry skipped checks once prerequisites are ready. Record agent and human results separately. A human failure requires feedback and can open a bug draft.
6. **Release review**. Select every intended feature run for the same build. Compare against the design baseline and record the rollback plan. Required checks in the selected scope must pass before approval. Approval locks records. Deployment and recovery remain separate operations.

## Connect Codex or Claude Code

Follow the [AgentBuild V2 connection guide](skills/agentbuild-v2/references/connection.md) to install the skill and register `scripts/agentboard-v2-mcp` separately. Before writing, read projects with `list_records` and verify that the same server exposes `get_qa` and `qa_action`.

Use a trusted local machine. The local HTTP interface does not authenticate individual users. Role instructions and skills do not enforce tool isolation.

[Legacy V1 documentation](README.v1.en.md)
