import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function load(file) {
  const source = await readFile(
    new URL("../src/i18n/" + file + ".ts", import.meta.url),
    "utf8",
  );
  const code = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  );
}
const { resolveLocale, interpolate } = await load("config");
test("saved language wins, otherwise use supported browser preferences and fall back to English", () => {
  assert.equal(resolveLocale("en", ["zh-TW"]), "en");
  assert.equal(resolveLocale("zh-TW", ["en-US"]), "zh-TW");
  for (const tag of ["zh-TW", "zh-Hant-TW", "zh-Hant", "zh-HK", "zh-MO"]) {
    assert.equal(resolveLocale("invalid", ["fr", tag]), "zh-TW");
  }
  assert.equal(resolveLocale(null, ["en-GB", "zh-TW"]), "en");
  assert.equal(resolveLocale(null, ["zh-Hans", "fr"]), "en");
  assert.equal(resolveLocale("constructor", []), "en");
});
test("substitution preserves project text, literal dollar signs and zero counts", () => {
  assert.equal(
    interpolate("{name} {n} {missing}", { name: "$& {n} 工單", n: 0 }),
    "$& {n} 工單 0 {missing}",
  );
});
test("Traditional Chinese messages have no invented interpolation variables", async () => {
  for (const file of [
    "workspace",
    "planning",
    "forms",
    "design",
    "reports",
    "quality",
    "ticketSurface",
  ]) {
    const messages = (await load(file))[file];
    for (const [key, value] of Object.entries(messages)) {
      assert.ok(value.trim(), key);
      for (const variable of value.match(/\{\w+\}/g) ?? [])
        assert.ok(key.includes(variable), key + " " + variable);
    }
  }
});
test("each fixed translation key has a single owner and covers literal calls", async () => {
  const keys = new Set();
  for (const file of [
    "workspace",
    "planning",
    "forms",
    "design",
    "reports",
    "quality",
    "ticketSurface",
  ]) {
    for (const key of Object.keys((await load(file))[file])) {
      assert.ok(!keys.has(key), "duplicate translation: " + key);
      keys.add(key);
    }
  }
  const { readdir } = await import("node:fs/promises");
  const root = new URL("../src/", import.meta.url);
  for (const name of await readdir(root, { recursive: true })) {
    if (!name.endsWith(".tsx")) continue;
    const source = ts.createSourceFile(
      name,
      await readFile(new URL(name, root), "utf8"),
      ts.ScriptTarget.Latest,
      true,
    );
    function check(node) {
      if (
        ts.isCallExpression(node) &&
        ["t", "tr"].includes(node.expression.getText()) &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        assert.ok(
          keys.has(node.arguments[0].text),
          name + " missing " + node.arguments[0].text,
        );
      }
      ts.forEachChild(node, check);
    }
    check(source);
  }
});
