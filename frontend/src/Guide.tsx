import { t } from "./i18n";
import { useState } from "react";
import { Button, Drawer, NativeSelect } from "@mantine/core";
import { errorText } from "./model";
import { InfoHelp } from "./features/help/InfoHelp";
import "./features/help/agentbuild-guide.css";

type Workflow = {
  name: "Setup" | "Create Documents" | "Create Visuals" | "Create Tickets" | "Review QA" | "Release Readiness";
  purpose: string;
  example: string;
};

const workflows: Workflow[] = [
  {
    name: "Setup",
    purpose: "Check the project, roles, and core documents before work starts.",
    example: "Check the roles and core documents.",
  },
  {
    name: "Create Documents",
    purpose: "Create or update User Experiences, UserScreens, the Design Profile, Product Brief, Technical Stack, and other project documents.",
    example: "Draft the Product Brief.",
  },
  {
    name: "Create Visuals",
    purpose: "Use the project journeys and Design Profile to build a local interactive Canvas for review. Publish a new immutable version on the Design Profile only when you request upload.",
    example: "Draft the screens for the selected journey and show them for review.",
  },
  {
    name: "Create Tickets",
    purpose: "Compare requested work with the agreed project scope and record its context.",
    example: "Create a FE-Bug in [milestone] for [issue].",
  },
  { name: "Review QA", purpose: "Read feature checks and record agent evidence.", example: "Run eligible agent checks for [version]." },
  { name: "Release Readiness", purpose: "Review blockers before human approval.", example: "Review [version] and report gaps." },
];

const existingTicketPrompt = "Continue PocketReminder’s existing Forms and details ticket. Read the approved requirements and pinned Canvas before editing. Verify that older item types remain editable without appearing in the add menu. Link the exact capture or test result to that criterion and open it from the ticket before reporting completion.";

export function Guide({ opened, close, project, workflow: initial }: {
  workflow?: Workflow["name"];
  opened: boolean;
  close: () => void;
  project?: string;
}) {
  const [ide, setIde] = useState("Codex");
  const [copyState, setCopyState] = useState<{ workflow: string; type: "copied" | "error"; message: string } | null>(null);

  function commandFor(workflow: Workflow) {
    const prefix = ide === "Codex" ? "$agentbuild-v2" : "/agentbuild-v2";
    return `${prefix} ${workflow.name} for ${project || "[project]"}. ${workflow.example}`;
  }

  async function copy(workflow: string, command: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error(t("Clipboard access is unavailable in this browser."));
      await navigator.clipboard.writeText(command);
      setCopyState({ workflow, type: "copied", message: workflow === "Existing ticket" ? t("Example copied.") : t("Command copied.") });
    } catch (error) {
      setCopyState({ workflow, type: "error", message: t(workflow === "Existing ticket" ? "Could not copy this example. {error}" : "Could not copy this command. {error}", { error: errorText(error) }) });
    }
  }

  function feedback(workflow: string) {
    const result = copyState?.workflow === workflow ? copyState : null;
    return result && <p className={`copy-feedback${result.type === "error" ? " is-error" : ""}`} role={result.type === "error" ? "alert" : "status"}>{result.message}</p>;
  }

  return (
    <Drawer
      opened={opened}
      onClose={close}
      title={<span className="with-info">{t("AgentBuild guide")}<InfoHelp label={t("AgentBuild workflows")}>{t("Run a named workflow in your IDE. Required document and scope checks happen as part of the workflow. Only a change to agreed scope needs your confirmation.")}</InfoHelp></span>}
      position="right"
      size="min(520px, 96vw)"
      closeButtonProps={{ "aria-label": t("Close AgentBuild guide") }}
    >
      <div className="workflow-guide">
        <NativeSelect
          label="IDE"
          value={ide}
          onChange={(event) => {
            setIde(event.currentTarget.value);
            setCopyState(null);
          }}
          data={["Codex", "Claude Code"]}
        />
        <div className="guide-workflows">
          {workflows.map((workflow) => {
            const command = commandFor(workflow);
            return (
              <details name="agentbuild-task" className="guide-workflow" key={workflow.name} open={initial === workflow.name}>
                <summary>{t(workflow.name)}</summary>
                <p>{t(workflow.purpose)}</p>
                <div className="guide-command">
                  <code>{command}</code>
                  <Button
                    type="button"
                    size="xs"
                    variant="default"
                    aria-label={t("Copy {workflow} command", { workflow: t(workflow.name) })}
                    onClick={() => { void copy(workflow.name, command); }}
                  >
                    {t("Copy")}
                  </Button>
                </div>
                {feedback(workflow.name)}
              </details>
            );
          })}
        </div>
        <details name="agentbuild-task" className="guide-workflow">
          <summary>{t("Continue an existing ticket")}</summary>
          <p>{t("Worked example: PocketReminder’s Forms and details ticket. Paste this follow-up in {ide} after locating the reviewed ticket.", { ide })}</p>
          <div className="guide-command">
            <code>{existingTicketPrompt}</code>
            <Button type="button" size="xs" variant="default" aria-label={t("Copy existing-ticket example")} onClick={() => { void copy("Existing ticket", existingTicketPrompt); }}>{t("Copy")}</Button>
          </div>
          {feedback("Existing ticket")}
          <ol className="guide-handoff-steps">
            <li>{t("Read the approved requirements in Context and open the exact design version for the criterion before changing the implementation.")}</li>
            <li>{t("Save the report and captures as Outputs. On the criterion, link a specific report revision and heading or the exact screenshot. Use Unverified when the check or upload is incomplete.")}</li>
            <li>{t("In AgentBoard, open PocketReminder → Tickets → Forms and details. Read the criterion and click its proof. Confirm the target opens before marking the ticket Done.")}</li>
          </ol>
          <p>{t("Keep successful partial uploads linked and report the missing proof. Draft requirements and replacement designs still need review before upload.")}</p>
        </details>
      </div>
    </Drawer>
  );
}
