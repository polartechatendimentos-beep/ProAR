import test from "node:test";
import assert from "node:assert/strict";
import {prepareAudioEvidence,verifiedAudioMessage,normalizeAudioTranscript,attachReviewedAudioEvidence,reviewedAudioText} from "../lib/proar-attendance-audio-evidence.ts";
import {displayChatMessage,chatQueueSummary} from "../lib/chatdesk-local.ts";
const companyId="fixture",phone="5511999990200",origin={channel:"2",instance:"sim",accountNumber:"5511999990201"},now=Date.parse("2026-12-26T22:00:00Z"),at=new Date(now).toISOString(),message={id:"audio-fixture",origin,at,direction:"in",mediaKind:"áudio",text:"Mensagem sem texto. Consulte o anexo no WhatsApp."};
const chat={companyId,phone,name:"Fictício",channelId:"2",sector:"Técnico",stage:"Novo contato",assignee:"",botPaused:true,optOut:false,messages:[message],requests:[],revision:1,updatedAt:at};
const input={companyId,chat,messageId:message.id,origin,enabled:true,authorized:true,now};
function fixture(opts={}){
 let verifies=0,reads=0,calls=0;
 const deps={provider:"fixture-transcriber",verifyOrigin:async()=>{verifies++;return !opts.repaired||verifies===1;},readAttachment:async()=>{reads++;return {bytes:new Uint8Array([1,2,3]),mime:opts.mime||"audio/ogg",kind:"áudio"};},transcribe:async()=>{calls++;return opts.result??"O aparelho não está gelando";}};
 return {deps,counts:()=>({verifies,reads,calls})};
}
test("verified source produces review-required draft without rewriting audio, automatically replying or sending to real provider",async()=>{
 const f=fixture(),e=await prepareAudioEvidence(input,f.deps);
 assert.equal(e.status,"review_required");assert.equal(e.sourceId,message.id);assert.equal(e.companyId,companyId);assert.equal(e.phone,phone);assert.equal(e.text,"O aparelho não está gelando");assert.deepEqual(f.counts(),{verifies:2,reads:1,calls:1});
 assert.equal(chat.messages[0].audioEvidence,undefined);assert.equal(chat.messages[0].text,message.text);
});
test("rejects disabled, missing approval, mismatched company/channel/number, old/hidden message, opt-out, duplicate",async()=>{
 for(const i of [{...input,enabled:false},{...input,authorized:false},{...input,companyId:"other"},{...input,origin:{...origin,channel:"principal"}},{...input,origin:{...origin,accountNumber:"5511999990299"}},{...input,now:now+25*3600000},{...input,chat:{...chat,optOut:true}},{...input,chat:{...chat,messages:[{...message,hiddenLocally:{at,by:"fixture"}}]}},{...input,chat:{...chat,messages:[message,message]}}]){
  const f=fixture();assert.equal(verifiedAudioMessage(i),null);assert.equal(await prepareAudioEvidence(i,f.deps),null);assert.equal(f.counts().calls,0);
 }
});
test("blocked MIME or re-paired origin does not reach transcription; no fabricated text on inaudible output",async()=>{
 for(const opts of [{mime:"application/octet-stream"},{repaired:true}]){const f=fixture(opts);assert.equal(await prepareAudioEvidence(input,f.deps),null);assert.equal(f.counts().calls,0);}
 assert.equal(normalizeAudioTranscript("[inaudível]"),null);assert.equal(normalizeAudioTranscript(" ".repeat(10)),null);
 const f=fixture({result:"[silêncio]"});assert.equal(await prepareAudioEvidence(input,f.deps),null);
});
test("reviewed transcript is separate, account-bound and hidden when audio is removed",async()=>{
 const f=fixture(),draft=await prepareAudioEvidence(input,f.deps);
 assert.equal(attachReviewedAudioEvidence({...chat,companyId:"other"},draft,"staff","Texto confirmado",now),null);
 assert.equal(attachReviewedAudioEvidence({...chat,phone:"5511999990288"},draft,"staff","Texto confirmado",now),null);
 const reviewed=attachReviewedAudioEvidence(chat,draft,"staff","O aparelho não gela",now);
 assert.equal(reviewed.messages[0].text,message.text);assert.equal(reviewedAudioText(reviewed,message.id,origin),"O aparelho não gela");
 assert.equal(reviewedAudioText(reviewed,message.id,{...origin,instance:"other"}),null);assert.equal(attachReviewedAudioEvidence(reviewed,draft,"staff","Novo",now),null);
 const hidden={...reviewed.messages[0],hiddenLocally:{at,by:"staff"}};
 assert.equal(displayChatMessage(hidden).audioEvidence,undefined);assert.equal(reviewedAudioText({...reviewed,messages:[hidden]},message.id,origin),null);
 assert.equal(chatQueueSummary(reviewed).messages[0].audioEvidence,undefined);
});
