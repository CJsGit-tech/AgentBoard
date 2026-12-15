import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:8180";
async function api(path, body, status = 200) {
  const res = await fetch(base + "/api/" + path, {
    headers: { "X-AgentBoard-UI": "1", "Content-Type": "application/json" },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  assert.equal(res.status, status, raw.slice(0, 160));
  return raw ? JSON.parse(raw) : null;
}
const name = "V2 QA " + randomUUID();
const project = (await api("projects", { name }, 201)).id;
const prefix = "projects/" + project;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    headless: true,
  });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 940 },
  });
  page.setDefaultTimeout(5500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/#project/" + project + "/qa");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => btn(name).first().click();
  const label = (name) => page.getByLabel(name, { exact: true });
  await click("New checklist");
  await label("Version / build").fill("1.0 (101)");
  await label("Date & time").fill("2026-12-15T13:00");
  await click("Start checklist");
  await click("Check prerequisites");
  await page.getByText("Skipped", { exact: true }).first().waitFor();
  for (const el of await page.locator(".qa input[type=checkbox]").all())
    await el.check();
  await click("Run Skipped Tests");
  const retry = await page.locator(".qa input[readonly]").inputValue();
  const pending = (await api(prefix + "/qa")).runs[0];
  assert.ok(
    retry.includes("Retry only") &&
      pending.items.every((i) => retry.includes(i.id)),
  );
  await click("Fail");
  await label("Feedback").fill("Missing reminder");
  await click("Save feedback");
  await btn("Create bug ticket").waitFor();
  const board = await api(prefix + "/qa");
  const run = board.runs[0],
    item = run.items[1];
  assert.equal(item.human, "Fail");
  await api(
    prefix + "/qa",
    { revision: 0, action: { type: "retry", ready: [] } },
    409,
  );
  const script = `import asyncio,sys,json
from app.mcp_server import build_server
from fastmcp import Client
async def main():
 async with Client(build_server("Codex")) as c:
  payload=json.load(sys.stdin)
  bad=await c.call_tool("qa_action",dict(payload,action=dict(type="approve",run=payload["action"]["run"])),raise_on_error=False)
  assert bad.is_error
  await c.call_tool("qa_action",payload)
asyncio.run(main())`;
  execFileSync(
    "docker",
    [
      "compose",
      "-p",
      "agentboard-v2",
      "exec",
      "-T",
      "api",
      "python",
      "-c",
      script,
    ],
    {
      input: JSON.stringify({
        project,
        revision: board.revision,
        action: {
          type: "check",
          run: run.id,
          item: item.id,
          status: "Pass",
          note: "Disposable QA evidence",
        },
      }),
    },
  );
  await page.reload();
  await page.getByText("Agent · Disposable QA evidence").waitFor();
  await page.getByText("Human · Missing reminder").waitFor();
  await click("New checklist");
  await page.locator(".qa select").first().selectOption("Release");
  await label("Version / build").fill("1.0 (101)");
  await label("Date & time").fill("2026-12-15T14:00");
  await page.locator(".qa input[type=checkbox]").check();
  await click("Start checklist");
  await btn("Approve release").waitFor();
  assert.equal(await btn("Approve release").isDisabled(), true);
  await page.getByText(/Human Fail Missing reminder/).waitFor();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 940 });
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SHOTS)
      await page.screenshot({
        path: process.env.SHOTS + width + ".png",
        fullPage: true,
        animations: "disabled",
      });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS · prerequisites → retry → human Fail + MCP Pass → release blocked · desktop/mobile",
  );
} finally {
  await browser?.close();
  const p = await api(prefix + "/deletion-preview");
  assert.equal(p.name, name);
  await api(
    prefix + "/purge",
    {
      confirmation: name,
      revision: p.revision,
      activity_version: p.activity_version,
    },
    204,
  );
  await api(prefix + "/qa", undefined, 404);
  console.log("PASS · fixture purged");
}
