// Only the local V2 stack. The welcome state is isolated even in an occupied workspace.
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { join } from "node:path";

const { chromium } = createRequire(import.meta.url)("playwright");
const base = "http://127.0.0.1:8180/";
const desktop = { width: 1536, height: 1024 };
const phone = { width: 390, height: 844 };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage({ viewport: desktop, locale: "zh-TW" });
page.setDefaultTimeout(6500);
const errors = [];
page.on("pageerror", e => errors.push(e.message));
const name = "Forno Natale · " + randomUUID().slice(0, 6);
const headers = { "X-AgentBoard-UI": "1" };
let project;
const button = name => page.getByRole("button", { name, exact: true });
const visible = selector => page.locator(selector).first().waitFor();
const text = value => page.getByText(value, { exact: true }).first().waitFor();
const nav = async name => {
  if (page.viewportSize().width <= 900) await button("開啟導覽選單").click();
  await page.locator("#workspace-navigation").getByRole("button", { name, exact: true }).click();
};
// Inspect rendered UI, including portaled dialogs. Project previews in iframes
// keep their own typography and are not part of the workspace text scale.
async function checkTypeScale(view) {
  const result = await page.evaluate(() => {
    const oversized = [];
    let max = 0;
    for (const el of document.body.querySelectorAll("*")) {
      if (!el.matches("input, textarea, select") &&
          !Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) continue;
      if (!el.getClientRects().length) continue;
      const style = getComputedStyle(el);
      if (style.visibility !== "visible") continue;
      const size = parseFloat(style.fontSize);
      max = Math.max(max, size);
      if (size > 16) oversized.push([el.localName, el.getAttribute("class"), size]);
    }
    return { oversized, max };
  });
  assert.deepEqual(result.oversized, [], view + " exceeds 16px " + JSON.stringify(result.oversized));
  assert.ok(result.max > 0, view + " has no measured text");
  return result.max;
}
async function shot(file) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(i => i.decode()));
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  if (process.env.AB_SHOTS) {
    await page.mouse.move(0, 0);
    await page.screenshot({ path: join(process.env.AB_SHOTS, file + ".png"), animations: "disabled" });
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(overflow <= 0, file + " overflows horizontally by " + overflow);
  console.log("PASS", file, "max font", await checkTypeScale(file));
}
async function api(path, data, expected = data ? 201 : 200) {
  const response = await page.request.fetch(base + "api/" + path, {
    method: data ? "POST" : "GET", data, headers,
  });
  assert.equal(response.status(), expected, path + " " + (await response.text()).slice(0,160));
  return [204, 404].includes(expected) ? null : response.json();
}
const visit = async (path, selector) => {
  await page.goto(base + "#project/" + project + "/" + path);
  await page.reload();
  await visible(selector);
};
try {
  await page.route("**/api/workspace?view=projects", async route => {
    const result = await route.fetch();
    await route.fulfill({ response: result, json: { ...await result.json(), projects: [] } });
  });
  await page.goto(base + "#projects");
  await visible(".first-project-button");
  assert.equal(await page.locator(".sidebar,.folder-tools").count(), 0);
  const headline = await page.locator(".first-project").innerText();
  assert.equal(headline.replace(/\s+/g,""), "建立你的第一個專案從一個想法開始,讓團隊與AI一起完成。新增專案");
  assert.equal(await page.locator(".first-project img").evaluate(el => el.naturalWidth > 0 && el.getBoundingClientRect().bottom <= document.querySelector(".first-project-button").getBoundingClientRect().top),true);
  assert.deepEqual(await page.locator(".first-project :is(h1, p, button)").evaluateAll(
    nodes => nodes.map(el => getComputedStyle(el).fontSize)
  ), ["16px", "13px", "14px"]);
  await shot("home");
  await page.setViewportSize(phone);
  await shot("home-mobile");
  await page.setViewportSize(desktop);
  await page.locator(".language-picker select").focus();
  await page.keyboard.press("Tab");
  const key = await button("新增專案").evaluate(el => ({
    focused: el === document.activeElement, edge: getComputedStyle(el).boxShadow, outline: getComputedStyle(el).outlineStyle,
  }));
  assert.ok(key.focused && key.edge.includes("inset") && key.outline === "none", JSON.stringify(key));
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", {name:/^名稱/});
  await field.waitFor();
  await field.click();
  assert.equal(await field.evaluate(el => getComputedStyle(el).outlineStyle), "none");
  const limit = page.locator('.editor-section input[type="number"]').first();
  assert.ok(await limit.isHidden());
  await shot("new-project");
  await field.fill(name);
  await page.locator(".editor-section summary").click();
  await limit.fill("101");
  await page.locator(".editor-section summary").click();
  await button("儲存專案").click();
  await limit.waitFor();
  assert.ok(await limit.evaluate(el => el.matches(":invalid") && el === document.activeElement));
  await button("取消").click();
  await button("捨棄變更").click();
  await page.locator('[role=dialog]').waitFor({ state:"hidden" });
  await page.unroute("**/api/workspace?view=projects");
  await button("AgentBuild 使用指南").click();
  const guide = page.locator(".guide-workflows details");
  await guide.first().waitFor();
  assert.equal(await page.locator(".guide-command:visible").count(), 0);
  await page.getByText("初始化專案", { exact: true }).click();
  await page.getByText("建立視覺設計", { exact: true }).click();
  assert.equal(await page.locator(".guide-command:visible").count(), 1);
  await shot("guide");
  await button("關閉 AgentBuild 指南").click();

  project = (await api("projects", { name, description:"讓顧客挑選手作 Panettone, 預訂後到店取貨." })).id;
  await visit("dashboard", ".next-action");
  await button("新增角色").waitFor();
  await shot("first-step");
  await button("新增角色").click();
  await visible("[data-record-form]");
  await page.keyboard.press("Escape");
  await page.locator('[role=dialog]').waitFor({state:"hidden"});
  await nav("文件");
  await visible(".quiet-empty");
  assert.ok(await page.locator(".work-tools").isHidden());
  const add = async (kind, name, data = {}) => (await api(kind, { name, project, ...data })).id;
  const design = await add("roles", "設計師", { instructions:"設計商品卡與預訂流程, 檢查手機上的閱讀體驗." });
  const dev = await add("roles", "前端工程師", { instructions:"實作商品選擇和取貨表單, 並附上測試紀錄." });
  const qa = await add("roles", "QA", { instructions:"驗證顧客可從選擇口味一路完成預訂." });
  const brief = await add("documents", "Panettone 預訂體驗", {
    content:"## 顧客目標\n在手機上挑選口味與數量, 選好取貨日就能完成預訂.\n\n## 第一版範圍\n- 經典柑橘與黑巧克力兩種口味\n- 顯示商品單價、總額和門市地址\n- 送出後顯示取貨編號\n\n## 驗收方式\n選擇兩個經典口味, 確認取貨日期和金額後送出. 預訂完成頁必須顯示正確的品項與數量.",
  });
  const catalog = await add("milestones","商品與口味選擇");
  const pickup = await add("milestones","預訂與門市取貨");
  const release = await add("milestones","上線前驗收");
  // Satisfy the real review gate for the disposable scope before setting work in progress.
  async function review(kind, id, title) {
    const check = await api("reviews/start/" + kind + "/" + id, {
      revision: 1, request: "Panettone test fixture · " + title,
    }, 200);
    assert.equal(check.subject, id);
    const findings = check.snapshot.documents.map(doc => {
      assert.equal(doc.id, brief);
      return { document_id: doc.id, outcome: "No update needed", reason: title + " is covered by the flavor, pricing and pickup brief." };
    });
    const decision = await api("reviews/" + check.id + "/assess", {
      revision: check.revision,
      assessment: { conclusion:"Within scope", rationale:"Synthetic catalog and store pickup flow only.", findings },
    }, 200);
    assert.equal(decision.status, "Ready");
  }
  await review("documents", brief, "Panettone 預訂體驗");
  for (const [title, milestone, role, status, day] of [
    ["確認商品規格與售價",catalog,design,"Done",16],
    ["設計 Panettone 商品卡",catalog,design,"In progress",17],
    ["切換口味與更新小計",catalog,dev,"In progress",18],
    ["選擇可取貨日期",pickup,dev,"Planned",19],
    ["完成預訂後顯示取貨編號",pickup,dev,"Planned",20],
    ["驗證手機預訂流程",release,qa,"Planned",21],
  ]) {
    const id = await add("tickets",title,{ milestone, role, due:"2026-12-"+day, documents:[brief] });
    if (status === "Planned") continue;
    await review("tickets", id, title);
    const update = await page.request.patch(base + "api/tickets/" + id, { headers, data: { revision:1, changes:{status} } });
    assert.equal(update.status(), 200, (await update.text()).slice(0,150));
  }
  await visit("dashboard",".overview-milestones");
  assert.equal(await page.locator(".delivery-summary progress").getAttribute("max"), "6");
  assert.ok(await page.locator(".report-fold").evaluate(e => !e.open));
  await shot("dashboard");
  await page.locator(".report-fold > summary").click();
  await visible(".report-fold .heading");
  await checkTypeScale("dashboard report");
  await page.locator(".report-fold > summary").click();
  await page.locator(".overview-milestones button").first().click();
  await visible(".record-table .ticket-name");
  assert.equal(await page.locator(".record-table .ticket-name").count(),3);
  await nav("工單");
  await text("驗證手機預訂流程");
  await shot("tickets");
  const owner = page.locator(".record-table .ticket-card-owner").filter({ hasText:"前端工程師" }).first();
  assert.ok((await owner.boundingBox()).height < 45, "Owner should fit on one line");
  await page.setViewportSize({width: 1024, height: 768});
  await shot("tickets-compact");
  await page.setViewportSize(desktop);
  await button("新增工單").click();
  await visible("[data-record-form]");
  await shot("new-ticket");
  const ticketType = page.getByLabel("工單類型", { exact:true });
  assert.ok(await ticketType.isHidden());
  await page.getByText("類型、狀態與預期成果", {exact:true}).click();
  await ticketType.waitFor();
  assert.ok(await page.locator('[data-record-form] input:invalid,[data-record-form] select:invalid').count() >= 2);
  await page.keyboard.press("Escape");
  await page.locator('[role=dialog]').waitFor({ state:"hidden" });
  await button("篩選").click();
  await visible(".ticket-filters");
  await shot("filters");
  await page.keyboard.press("Escape");
  await button("看板").click();
  await visible(".board .tile");
  await shot("board");
  await button("清單").click();
  await page.locator(".record-table .ticket-name").first().click();
  await visible(".ticket-panel");
  await shot("ticket");
  await page.keyboard.press("Escape");
  await nav("文件");
  await visible(".document-prose-column");
  await shot("documents");
  await button("更多").click();
  await text("歷程");
  await page.keyboard.press("Escape");
  await button("編輯文件").click();
  await visible(".inline-record");
  await checkTypeScale("document editor");
  await nav("角色");
  await visible(".directory-card");
  await shot("roles");
  await nav("里程碑");
  await visible(".directory-card");
  await shot("milestones");
  await nav("執行與活動紀錄");
  await visible(".run-table,.quiet-empty");
  await shot("runs");
  await button("活動紀錄").click();
  await visible(".event-timeline");
  const events = await page.locator(".event-timeline").innerText();
  assert.match(events, /已申請審查/);
  assert.doesNotMatch(events, /review (requested|assessed)/i);
  await shot("activity");
  await nav("設計畫布");
  await visible(".canvas-start");
  await shot("canvas");
  await button("開啟 AgentBuild 指南").click();
  await visible(".guide-workflow[open] code");
  assert.ok((await page.locator(".guide-command:visible code").innerText()).includes("Create Visuals for " + name));
  await button("關閉 AgentBuild 指南").click();
  await nav("品質與發版");
  await button("新增檢查表").click();
  await page.getByPlaceholder("1.2.0 (103)").fill("1.0 (1)");
  await page.locator("input[type=datetime-local]").fill("2026-12-15T14:00");
  await button("開始檢查").click();
  await button("確認前置條件").waitFor();
  await page.locator(".qa input[type=checkbox]").first().check();
  await shot("quality");
  await page.setViewportSize(phone);
  await shot("quality-mobile");
  await button("確認前置條件").click();
  await text("已跳過");
  await shot("quality-review-mobile");
  await page.setViewportSize(desktop);
  await shot("quality-review");
  await page.setViewportSize(phone);
  await nav("工單");
  await visible(".record-table .ticket-name");
  await shot("tickets-mobile");
  await nav("文件");
  await visible(".document-prose-column");
  await shot("documents-mobile");
  assert.ok(await page.locator(".document-page-index").evaluate(el => !el.open));
  await button("更多").click();
  await page.getByRole("menuitem", { name: /關聯工單/ }).click();
  await visible(".linked-ticket-group");
  await page.keyboard.press("Escape");
  await nav("儀表板");
  await visible(".overview-milestones");
  await shot("dashboard-mobile");
  await page.setViewportSize(desktop);
  await button("專案").click();
  await page.getByRole("button", { name, exact:true }).waitFor();
  if (await page.locator(".project-index .folder").count() === 1) await shot("project-index");
  await button("專案總覽").click();
  await visible(".portfolio .v5-kpis");
  await page.locator(".portfolio .report-fold summary").first().click();
  await visible(".portfolio .report-fold .v5-row");
  await checkTypeScale("portfolio report");
  assert.deepEqual(errors, []);
} catch(error) {
  console.log((await page.locator("body").innerText()).slice(0,480),errors);
  throw error;
} finally {
  try {
    if (project) {
      const path = "projects/" + project;
      const preview = await api(path + "/deletion-preview");
      assert.equal(preview.name, name);
      await api(path + "/purge", {
        confirmation: name, revision: preview.revision, activity_version: preview.activity_version,
      }, 204);
      await api(path + "/deletion-preview", undefined, 404);
      console.log("PASS fixture removed");
    }
  } finally {
    await browser.close();
  }
}
