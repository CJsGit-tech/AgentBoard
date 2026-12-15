// Exercise the release confirmation and prerequisite transitions without a live project.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { build } from "esbuild";
const { chromium } = createRequire(import.meta.url)("playwright");
const bundle = await build({
  bundle: true,
  write: false,
  outdir: "out",
  jsx: "automatic",
  external: ["/fonts/*"],
  define: { "process.env.NODE_ENV": '"production"' },
  stdin: {
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
    loader: "tsx",
    contents: `
    import {createRoot} from "react-dom/client";
    import "./src/style.css";
    import "./src/features/workspace/foundation.css";
    import {Quality} from "./src/features/Quality";
    import "./src/features/workspace/v5.css";
    import "./src/features/workspace/system.css";
    import "./src/features/workspace/focus.css";
    createRoot(document.getElementById('page')).render(<Quality project="sample" bug={()=>{}} />);
  `,
  },
});
const script = bundle.outputFiles.find((f) => f.path.endsWith(".js")).text;
const style = bundle.outputFiles.find((f) => f.path.endsWith(".css")).text;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const width of [1120, 390]) {
    const page = await browser.newPage({
      locale: "en-US",
      viewport: { width, height: 830 },
    });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const item = {
      id: "test",
      name: "Confirm pickup",
      feature: "Checkout",
      expect: "An order number appears.",
      prerequisite: "Sample order available",
      ready: false,
      human: "Pending",
      agent: "Pass",
    };
    const run = {
      id: "release",
      kind: "Release",
      version: "1.0 (101)",
      time: "2026-12-15T10:15",
      name: "Checkout",
      approved: null,
      rollback: "",
      history: [],
      links: ["feature"],
      items: [item],
    };
    const feature = {
      ...run,
      id: "feature",
      kind: "Feature",
      links: [],
      items: [{ ...item, ready: true, human: "Pass" }],
    };
    const board = { revision: 1, templates: [], runs: [run, feature] };
    const sent = [];
    await page.route("**/*", (route) => {
      const req = route.request();
      if (req.url().endsWith("/api/projects/sample/qa")) {
        if (req.method() === "POST") {
          const { action } = req.postDataJSON();
          sent.push(action.type);
          if (action.type === "preflight")
            item.ready = action.ready.includes(item.prerequisite);
          if (action.type === "check") item.human = action.status;
          if (action.type === "approve") run.approved = "2026-12-15T11:00";
          run.history.push({
            ...action,
            at: "2026-12-15T11:00",
            actor: "Human",
          });
          board.revision++;
        }
        return route.fulfill({ json: board });
      }
      if (req.resourceType() === "document")
        return route.fulfill({
          contentType: "text/html",
          body: '<main id="page"></main>',
        });
      return route.abort();
    });
    await page.goto("https://quality.example.invalid/");
    await page.addStyleTag({ content: style });
    await page.addScriptTag({ content: script });
    const button = (name) => page.getByRole("button", { name, exact: true });
    const shoot = async (name) => {
      if (process.env.QA_STAGE_SHOTS)
        await page.screenshot({
          path: process.env.QA_STAGE_SHOTS + name + "-" + width + ".png",
          animations: "disabled",
        });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    };
    await button("Check prerequisites").waitFor();
    assert.equal(await button("Pass").count(), 0);
    assert.ok(await button("Approve release").isDisabled());
    await shoot("setup");
    await page.getByRole("checkbox").check();
    await button("Check prerequisites").click();
    await button("Pass").waitFor();
    assert.equal(await button("Check prerequisites").isVisible(), false);
    await shoot("ready");
    await button("Pass").click();
    await button("Approve release").click();
    await page.getByRole("dialog").waitFor();
    await shoot("approval");
    await page.keyboard.press("Escape");
    assert.deepEqual(sent, ["preflight", "check"]);
    await button("Approve release").click();
    await button("Confirm approval").click();
    await page.getByText("Locked after approval").waitFor();
    assert.deepEqual(sent, ["preflight", "check", "approve"]);
    assert.equal(await button("Approve release").count(), 0);
    assert.deepEqual(errors, []);
    console.log(width, "PASS · preflight, review, Escape, approval, lock");
    await page.close();
  }
} finally {
  await browser.close();
}
