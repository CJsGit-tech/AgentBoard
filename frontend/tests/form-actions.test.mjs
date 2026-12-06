import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source=await readFile(new URL('../src/formActions.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;
const {SubmissionGate,guardDraftNavigation,PREVIEW_NAVIGATION}=await import('data:text/javascript;base64,'+Buffer.from(compiled).toString('base64'));
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}

test('a repeated submission cannot issue another request while the first waits',async()=>{
  const gate=new SubmissionGate(),response=deferred();let calls=0;
  const request=()=>{calls++;return response.promise;};
  const first=gate.run(request);
  assert.equal(gate.busy,true);
  assert.equal(await gate.run(request),undefined);
  assert.equal(calls,1);
  response.resolve('saved');
  assert.equal(await first,'saved');
  assert.equal(gate.busy,false);
  assert.equal(await gate.run(async()=>++calls),2);
});
test('a failed mutation propagates its error and permits an explicit retry',async()=>{
  const gate=new SubmissionGate(),response=deferred(),failure=new Error('Disconnected');
  const pending=gate.run(()=>response.promise);
  const rejected=assert.rejects(pending,error=>error===failure);
  response.reject(failure);await rejected;
  assert.equal(gate.busy,false);
  assert.equal(await gate.run(async()=>'retried'),'retried');
});
test('synchronous callback errors also release the gate',async()=>{
  const gate=new SubmissionGate();
  await assert.rejects(gate.run(()=>{throw new Error('Invalid state');}),/Invalid state/);
  assert.equal(gate.busy,false);
});
test('unrelated forms have independent gates',async()=>{
  const first=new SubmissionGate(),second=new SubmissionGate(),response=deferred();
  const pending=first.run(()=>response.promise);
  assert.equal(await second.run(async()=>'other form'),'other form');
  response.resolve();await pending;
});
test('dirty navigation waits for an explicit discard continuation',()=>{
  const target=new EventTarget();let resumed=0,prompt;
  const remove=guardDraftNavigation(target,()=>({dirty:true,busy:false}),resume=>{prompt=resume;});
  const event=Object.assign(new Event(PREVIEW_NAVIGATION,{cancelable:true}),{detail:{resume:()=>resumed++}});
  assert.equal(target.dispatchEvent(event),false);
  assert.equal(resumed,0);
  prompt();assert.equal(resumed,1);remove();
});
test('clean navigation proceeds, pending work blocks, and cleanup removes the guard',()=>{
  const target=new EventTarget();let busy=false,prompts=0;
  const remove=guardDraftNavigation(target,()=>({dirty:false,busy}),()=>prompts++);
  const event=()=>Object.assign(new Event(PREVIEW_NAVIGATION,{cancelable:true}),{detail:{resume:()=>{}}});
  assert.equal(target.dispatchEvent(event()),true);
  busy=true;assert.equal(target.dispatchEvent(event()),false);assert.equal(prompts,0);
  remove();assert.equal(target.dispatchEvent(event()),true);
});
