import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/features/documents/mermaid-graph.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}}).outputText;
const {isMermaidBlock, graphLabel} = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));

test('only fences tagged mermaid are drawn as graphs', () => {
  assert.equal(isMermaidBlock('mermaid'), true);
  assert.equal(isMermaidBlock(' Mermaid  title="x"'), true);
  for (const info of [undefined, '', 'ts', 'mermaidjs', 'text mermaid']) assert.equal(isMermaidBlock(info), false);
});

test('a drawn graph is named by its title or kind and its section', () => {
  assert.equal(graphLabel('flowchart LR\n  A --> B'), 'Flowchart');
  assert.equal(graphLabel('%% note\nstateDiagram-v2\n  [*] --> Idle', 'Lifecycle'), 'Lifecycle: State diagram');
  assert.equal(graphLabel('sequenceDiagram\n  accTitle: Sign in\n  A->>B: hi'), 'Sign in');
  assert.equal(graphLabel('---\ntitle: Context\n---\ngraph TD\n A-->B'), 'Flowchart');
  assert.equal(graphLabel('architecture-beta\n  service db(database)[DB]', 'Overview'), 'Overview: Architecture diagram');
  assert.equal(graphLabel('nonsense'), 'Diagram');
});
