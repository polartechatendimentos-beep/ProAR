import test from "node:test";
import assert from "node:assert/strict";
import {normalizeAttachmentList,compareAttachments,checkAttachmentList,selectAttachmentChecks} from "../lib/procurement/attachment-monitor.ts";
const at="2026-12-12T10:00:00Z";
const doc={sequencialDocumento:1,titulo:"Edital original",tipoDocumentoNome:"Edital",dataPublicacaoPncp:"2026-12-10T09:00:00"};
test("initial baseline does not create false change alerts",()=>{
 const first=compareAttachments({},normalizeAttachmentList([doc]),at);
 assert.equal(first.attachmentSnapshot.length,1);assert.equal(first.attachmentHistory.length,0);
 const next=compareAttachments(first,normalizeAttachmentList([{...doc,titulo:"Edital retificado"},{...doc,sequencialDocumento:2,titulo:"Anexo"}]),at);
 assert.deepEqual(next.attachmentHistory.map(e=>e.kind),["metadados alterados","novo"]);
 assert.equal(compareAttachments(next,next.attachmentSnapshot,at).attachmentHistory.length,2);
});
test("two successful omissions are required and do not prove deletion",()=>{
 const first=compareAttachments({},normalizeAttachmentList([doc]),at);
 const missing=compareAttachments(first,[],at);
 assert.equal(missing.attachmentSnapshot.length,1);assert.equal(missing.attachmentHistory.length,0);
 const twice=compareAttachments(missing,[],at);
 assert.equal(twice.attachmentHistory[0].kind,"não listado novamente");
 assert.match(twice.attachmentHistory[0].detail,/não confirma exclusão/);
 assert.equal(compareAttachments(missing,normalizeAttachmentList([doc]),at).attachmentHistory.length,0);
});
test("invalid responses and failed requests preserve snapshot",async()=>{
 assert.throws(()=>normalizeAttachmentList([doc,doc]));
 assert.throws(()=>normalizeAttachmentList({error:"bad"}));
 const item={numeroControlePNCP:"53221701000117-1-000095/2026",...compareAttachments({},normalizeAttachmentList([doc]),at)};
 const failure=await checkAttachmentList(item,new Date(at),async()=>new Response("",{status:503}));
 assert.equal(failure.ok,false);
 assert.equal(failure.metadata.attachmentSnapshot,undefined);
 const success=await checkAttachmentList(item,new Date(at),async url=>{assert.ok(url.endsWith("/53221701000117/compras/2026/95/arquivos"));return Response.json([doc]);});
 assert.equal(success.ok,true);
 assert.equal(selectAttachmentChecks([item,{...item,numeroControlePNCP:"invalid"}],Date.parse(at)).length,1);
});
