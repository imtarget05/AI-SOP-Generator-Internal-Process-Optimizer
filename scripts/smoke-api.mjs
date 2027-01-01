import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { issueSOPActorToken } from '../src/lib/sop-integrity.mjs';
const authSecret = 'offline-smoke-auth-secret-with-at-least-32-bytes';
const approvalSecret = 'offline-smoke-secret-with-at-least-32-bytes';
const env = {...process.env, ANTHROPIC_API_KEY:'', OPENROUTER_API_KEY:'', NOTION_API_KEY:'', NOTION_DATABASE_ID:'', GOOGLE_SERVICE_ACCOUNT_JSON:'', GOOGLE_SHEET_ID:'', SOP_AUTH_SECRET:authSecret, SOP_APPROVAL_SECRET:approvalSecret, SOP_IDEMPOTENCY_STORE:'/tmp/sop-smoke-idempotency.json'};
const port = process.env.SMOKE_PORT || '4319';
const base = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','-H','127.0.0.1','-p',port], { env, stdio:'inherit' });
const actorToken = issueSOPActorToken('offline-smoke-user', 'offline-smoke-org', authSecret);
const post = async (path, body, raw=false, headers={}) => fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${actorToken}`,...headers},body:raw?body:JSON.stringify(body)});
try {
  for (let i=0;i<60;i++) {try {if ((await fetch(base+'/api/status')).ok) break;} catch{} await new Promise(r=>setTimeout(r,500));}
  assert.equal((await post('/api/generate','{',true)).status,400);
  assert.equal((await post('/api/generate',{rawDescription:123})).status,400);
  assert.equal((await post('/api/generate',{rawDescription:'x'.repeat(12001),createdBy:'Test',department:'IT',language:'vi'})).status,400);
  const input={rawDescription:'Quy trình onboarding nhân viên mới trong công ty',createdBy:'Test',department:'IT',language:'vi'};
  const generated=await post('/api/generate',input);
  assert.equal(generated.status,200); const {sop}=await generated.json(); assert.ok(sop.steps.length);
  const editable={...sop,createdBy:input.createdBy,rawInput:input.rawDescription};
  assert.equal((await post('/api/save',{...editable,steps:[{}]})).status,400);
  assert.equal((await post('/api/save',{...editable,steps:[editable.steps[0],editable.steps[0]]})).status,400);
  const cycle={...editable,steps:[{...editable.steps[0],id:1,dependsOn:[2]},{...editable.steps[0],id:2,dependsOn:[1]}]};
  assert.equal((await post('/api/approve',{sop:cycle})).status,400);
  const approvalResponse=await post('/api/approve',{sop:editable}); assert.equal(approvalResponse.status,200);
  const {approvalToken}=await approvalResponse.json(); assert.ok(approvalToken);
  assert.equal((await post('/api/save',{sop:{...editable,title:`${editable.title} edited`},approvalToken},false,{ 'Idempotency-Key':'stale-revision' })).status,409);
  assert.equal((await post('/api/save',{sop:editable,approvalToken:`${approvalToken}tampered`},false,{ 'Idempotency-Key':'tampered-token' })).status,409);
  const saved=await post('/api/save',{sop:editable,approvalToken},false,{ 'Idempotency-Key':'offline-demo-save' }); assert.equal(saved.status,200);
  const replayed=await post('/api/save',{sop:editable,approvalToken},false,{ 'Idempotency-Key':'offline-demo-save' }); assert.equal(replayed.status,200);
  const savedBody=await saved.json();
  const replayedBody=await replayed.json();
  assert.deepEqual(savedBody,{success:true,mode:'demo',sheetsStatus:'skipped'});
  assert.deepEqual(replayedBody,savedBody);
  console.log('PASS: malformed, wrong type, oversized, valid generation, malformed and duplicate steps, cyclic graph, authenticated approval, tenant-bound save, stale revision, tampered approval, demo save and idempotent replay');
} finally {server.kill();}
