// Requires a local AgentBoard V2 stack and Playwright. Uses one disposable project.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:8180";
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const name = "Disposable milestone " + crypto.randomUUID();
const headers = { "X-AgentBoard-UI": "1" };
let project;

async function api(path, data) {
  const response = await page.request.fetch(base + "/api/" + path, {
    method: data ? "POST" : "GET", headers, data,
  });
  assert.ok(response.ok(), path + " returned " + response.status());
  return response.status() === 204 ? null : response.json();
}

try {
  await page.goto(base);
  await page.locator(".brand").filter({ hasText: "AgentBoard V2" }).waitFor();
  project = (await api("projects", { name })).id;
  const first = (await api("milestones", { name: "First iteration", project })).id;
  const second = (await api("milestones", { name: "Second iteration", project })).id;
  const ticket = (await api("tickets", { name: "Save reminder", project, milestone: first })).id;
  await page.goto(base + "/#project/" + project + "/tickets");
  await page.reload();
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  const card = `[data-ticket="${ticket}"]`;
  const lane = id => page.locator(`[data-milestone="${id}"]`);
  await lane(first).locator(card).dragTo(lane(second));
  await lane(second).locator(card).waitFor();
  await page.getByRole("button", { name: "Move Save reminder to a milestone" }).click();
  await page.getByRole("menuitem", { name: "Unassigned tickets" }).click();
  await lane("").locator(card).waitFor();
  await page.reload();
  await lane("").locator(card).waitFor();
} finally {
  try {
    if (project) {
      const path = "projects/" + project;
      const preview = await api(path + "/deletion-preview");
      assert.equal(preview.name, name);
      await api(path + "/purge", {
        revision: preview.revision, activity_version: preview.activity_version, confirmation: name,
      });
      const check = await page.request.get(base + "/api/" + path + "/deletion-preview", { headers });
      assert.equal(check.status(), 404);
    }
  } finally {
    await browser.close();
  }
}
