import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSpec,createState,addOutput,removeOutput,setReviewCheck,markPublished,isPublished,runGate,restoreRun,exportReport } from '../src/core.mjs';
const spec=createSpec({title:'Demo',goal:'Test',acceptance:['check'],agents:[{name:'A'}],now:'2027-01-01'});
const complete=state=>state.checklist.reduce((s,i)=>setReviewCheck(s,i.id,true),state);
test('publishing requires actual output, not just a checked or empty list',()=>{
  assert.equal(runGate(complete(createState(spec))).ready,false);
  assert.equal(runGate({...createState(spec),checklist:[]}).ready,false);
});
test('output changes invalidate publication and old checkmarks; IDs never reused',()=>{
  let s=addOutput(createState(spec),{agent:'A',content:'v1'});
  s=addOutput(s,{agent:'A',content:'v2'});
  s=markPublished(complete(s),'2027-01-01');
  assert.equal(isPublished(s),true);
  const old=s;
  s=removeOutput(s,'out-1');
  assert.equal(isPublished(s),false);
  assert.ok(s.checklist.every(x=>!x.done));
  assert.equal(isPublished(old),true);
  s=addOutput(s,{agent:'A',content:'v3'});
  assert.deepEqual(s.outputs.map(o=>o.id),['out-2','out-3']);
  s=markPublished(complete(s),'2027-01-01');
  assert.equal(isPublished(restoreRun(s)),true);
  s=setReviewCheck(s,'tests-pass',false);
  assert.equal(isPublished(s),false);
});
test('legacy publication data preserves work but requires fresh review',()=>{
  const s=restoreRun({spec,outputs:[{id:'out-3',content:'keep'}],checklist:[],log:[{event:'output removed: out-5'},{event:'published'}]});
  assert.equal(s.outputs[0].content,'keep');assert.equal(s.nextOutputNumber,6);
  assert.ok(s.checklist.every(x=>!x.done));assert.equal(isPublished(s),false);
});
test('report contains complete literal outputs and unsafe provenance rejected',()=>{
  const state=createState(spec);
  for(const sourceUrl of ['javascript:alert(1)','data:text/html,x','https://a:b@example.com'])
    assert.throws(()=>addOutput(state,{agent:'A',content:'x',sourceUrl}));
  const value='\x60\x60\x60\n# original\n\x60\x60\x60';
  const s=addOutput(state,{agent:'A',content:value,sourceUrl:'https://example.invalid/path'});
  assert.ok(exportReport(s).includes(value));
  assert.ok(exportReport(s).includes('\x60\x60\x60\x60text\n'));
});
test('standalone mirrors tested core exactly',()=>{
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const html=read('index.html');
  const prefix='/* ================= begin generated core ================= */';
  const end='/* ================= end of mirrored core logic ================= */';
  assert.equal(html.split(prefix)[1].split(end)[0].trim(),read('src/core.mjs').replace(/^export /gm,'').trim());
});
