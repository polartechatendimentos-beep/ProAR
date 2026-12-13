import test from 'node:test';
import assert from 'node:assert/strict';
import {queueOrderSubmission,orderSubmissionFailure,orderSubmissionConfirmed} from '../lib/mobile-order-submission.ts';
const command=()=>({requestId:'immutable-request-123',action:'finish',orderId:'OS-1',expectedVersion:2,expectedToken:'a'.repeat(64),report:'Serviço executado',equipmentIds:[],checklist:{checkin:true}});
test('queued offline submission freezes user data and survives serialization with the same id',()=>{const input=command(),pending=queueOrderSubmission(input,123);input.report='Alteração posterior';input.checklist.checkin=false;const recovered=JSON.parse(JSON.stringify(pending));assert.equal(recovered.command.report,'Serviço executado');assert.equal(recovered.command.checklist.checkin,true);assert.equal(recovered.command.requestId,'immutable-request-123');assert.equal(recovered.sentAt,undefined);assert.equal(recovered.command.point,undefined);});
test('lost response is retryable without changing the command; conflicts require review',()=>{const pending={...queueOrderSubmission(command()),sentAt:123};const retry=orderSubmissionFailure(pending,'Timeout');assert.equal(retry.blocked,false);assert.deepEqual(retry.command,pending.command);assert.equal(retry.sentAt,123);assert.equal(orderSubmissionFailure(pending,'Alterada',409).blocked,true);assert.equal(orderSubmissionFailure(pending,'Jornada inativa',403).blocked,true);assert.equal(orderSubmissionFailure(pending,'Temporário',503).blocked,false);assert.equal(orderSubmissionFailure(pending,'Aguarde',429).blocked,false);});
test('completion cannot be confirmed by a generic saved flag or another OS',()=>{const pending=queueOrderSubmission(command());assert.equal(orderSubmissionConfirmed(pending,{saved:true}),false);assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:'OS-1'}),false);assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:'OS-2',status:'Concluída',completedAt:'2026-10-15'}),false);assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:'OS-1',status:'Em andamento',completedAt:'2026-10-15'}),false);assert.equal(orderSubmissionConfirmed(pending,{saved:true,orderId:'OS-1',status:'Concluída',completedAt:'2026-10-15'}),true);});

test('after a verified receipt, failed local cleanup still refreshes and never becomes a submission failure',async()=>{
  const {runAfterOrderConfirmation}=await import('../lib/mobile-order-submission.ts');
  const steps=[];
  const result=await runAfterOrderConfirmation(async()=>{steps.push('cleanup');throw Error('IndexedDB');},async()=>{steps.push('refresh');});
  assert.deepEqual(result,{cleared:false,refreshed:true});
  assert.deepEqual(steps,['cleanup','refresh']);
  assert.deepEqual(await runAfterOrderConfirmation(async()=>{},()=>{throw Error('fetch');}),{cleared:true,refreshed:false});
});

test('field editor only marks the request sent after its immutable command persisted',async()=>{
  const {readFile}=await import('node:fs/promises');
  const editor=(await readFile(new URL('../components/FieldOrderEditor.tsx',import.meta.url),'utf8')).split('async function transmit(pending:PendingOrderSubmission)')[1].split('async function retrySubmission')[0];
  assert.ok(editor.indexOf('await persistSubmission(candidate)')<editor.indexOf('sent=candidate'));
  assert.ok(editor.indexOf('sent=candidate')<editor.indexOf('const response=await fetch("/api/mobile/orders",{method:"POST",headers'));
  assert.match(editor,/await persistSubmission\(failed\);setNotice\(failed\.error!\);return;\s*}\s*\/\/[\s\S]*setConfirmed\(true\);setNotice\(sent\.command\.action==="request-review"\?"Revisão solicitada no servidor\. A OS continua aberta\.":"OS confirmada no servidor\."\);\s*const result=await runAfterOrderConfirmation/);
});

test('o Mobile só mostra a revisão na fila após concluir a gravação local',async()=>{
  const {readFile}=await import('node:fs/promises');
  const source=await readFile(new URL('../components/FieldOrderEditor.tsx',import.meta.url),'utf8');
  const action=source.split('async function persistSubmission')[1].split('async function transmit')[0];
  const saved=action.indexOf('await saveOrderDraft(scope,order.id,draft)');
  assert.ok(saved>=0);
  assert.ok(action.indexOf('throw error;')>saved);
  assert.ok(action.indexOf('submissionRef.current=pending;setPendingSubmission(pending)')>action.indexOf('throw error;'));
});
