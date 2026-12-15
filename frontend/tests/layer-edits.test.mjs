import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/features/design/layer-edits.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext} }).outputText;
const { updateEdit, readLayers } = await import("data:text/javascript;base64," + Buffer.from(js).toString("base64"));

test("main edits keep independent instance values and reset a single field", () => {
  const original = { "CMP-a": { color: "#000000" }, instance: { color: "#ff0000", text: "Buy" } };
  const edited = updateEdit(original, "CMP-a", "color", "#777777");
  assert.equal(original["CMP-a"].color, "#000000");
  assert.equal(edited.instance.color, "#ff0000");
  const reset = updateEdit(edited, "instance", "color");
  assert.deepEqual(reset, { "CMP-a": { color: "#777777" }, instance: { text: "Buy" } });
  assert.deepEqual(updateEdit(reset, "instance"), { "CMP-a": { color: "#777777" } });
});

test("ignore malformed frame data and retain only layer metadata", () => {
  const valid = { component: "CMP-x", depth: 3, key: "abc", text: false, occurrence: 1 };
  assert.deepEqual(readLayers([null, { ...valid, depth: -2 }, { ...valid, url: "ignored" }]), [valid]);
  assert.deepEqual(readLayers({}), []);
});
