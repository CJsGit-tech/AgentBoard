// Requires a local V2 stack and Playwright. Use only a fresh browser context and one disposable project.
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:8180/";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const page = await browser.newPage({
  locale: "en-US",
  viewport: { width: 1280, height: 900 },
});
page.setDefaultTimeout(7000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const name = "V2 語言測試 " + randomUUID();
const button = (name) => page.getByRole("button", { name, exact: true });
const text = (name) => page.getByText(name, { exact: true }).first().waitFor();
const language = page.locator(".language-picker select");
async function checkPicker(bar) {
  await page.locator(bar + " .language-picker select").waitFor();
  assert.equal(await language.count(), 1);
  const box = await language.boundingBox();
  const gap = page.viewportSize().width - box.x - box.width;
  assert.ok(box.y >= 0 && box.y < 25 && gap >= 0 && gap <= 64);
}
const headers = { "X-AgentBoard-UI": "1" };
let id;
try {
  await page.goto(base + "#projects");
  await text("New project");
  await checkPicker(".topbar");
  await language.selectOption("zh-TW");
  await text("新增專案");
  assert.equal(await page.locator("html").getAttribute("lang"), "zh-TW");
  await page.reload();
  await button("新增專案").click();
  await page.getByRole("textbox", { name: /^名稱/ }).fill(name);
  await page
    .getByRole("textbox", { name: "說明", exact: true })
    .fill("New project");
  const created = page.waitForResponse(
    (r) => r.url() === base + "api/projects" && r.request().method() === "POST",
  );
  await button("儲存專案").click();
  const row = await (await created).json();
  id = row.id;
  assert.equal(row.name, name);
  assert.equal(row.description, "New project");
  await text(name);
  await page.getByText(name, { exact: true }).first().click();
  await button("品質與發版").click();
  await button("新增檢查表").click();
  const version = page.getByPlaceholder("1.2.0 (103)");
  await version.fill("1.0 (1)");
  await language.selectOption("en");
  await text("Start checklist");
  assert.equal(await version.inputValue(), "1.0 (1)");
  await language.selectOption("zh-TW");
  await page.locator("input[type=datetime-local]").fill("2026-12-15T14:00");
  await button("開始檢查").click();
  await text("開啟產品");
  await button("確認前置條件").click();
  await text("已跳過");
  const url = base + "api/projects/" + id;
  const run = (await (await page.request.get(url + "/qa", { headers })).json())
    .runs[0];
  assert.equal(run.kind, "Feature");
  assert.equal(run.items[0].agent, "Skipped");
  assert.equal(run.items[0].name, "Open the product");
  await language.selectOption("en");
  await page.reload();
  await text("Open the product");
  assert.equal(await language.inputValue(), "en");
  await page.setViewportSize({ width: 390, height: 844 });
  await checkPicker(".mobilebar");
  await language.selectOption("zh-TW");
  if (process.env.PICKER_SHOT) await page.screenshot({ path: process.env.PICKER_SHOT, animations: "disabled" });
  await text("開啟產品");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  const auto = await browser.newPage({ locale: "zh-TW" });
  await auto.goto(base + "#projects");
  await auto
    .getByRole("button", { name: "新增專案" })
    .waitFor({ timeout: 6000 });
  await auto.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS · detection, language switch, persistence, project creation, QA draft and canonical values, mobile",
  );
} catch (e) {
  console.log(
    (await page.locator("body").innerText())
      .replaceAll(name, "fixture")
      .slice(0, 600),
    errors,
  );
  throw e;
} finally {
  try {
    if (id) {
      const url = base + "api/projects/" + id;
      const preview = await (
        await page.request.get(url + "/deletion-preview", { headers })
      ).json();
      assert.equal(preview.name, name);
      const response = await page.request.post(url + "/purge", {
        headers,
        data: {
          confirmation: name,
          revision: preview.revision,
          activity_version: preview.activity_version,
        },
      });
      assert.equal(response.status(), 204);
      assert.equal(
        (await page.request.get(url + "/qa", { headers })).status(),
        404,
      );
      console.log("PASS · disposable project removed");
    }
  } finally {
    await browser.close();
  }
}
