import test from "node:test";import assert from "node:assert/strict";
import {extraDraftKey,setExtraDraft,changeExtraDraftText,changeExtraDraftQuote,emptyExtraDraft} from "../lib/chatdesk-extra-drafts.ts";
import {visiblePresence,mergePresence} from "../lib/chatdesk-team-presence.ts";
test("drafts are isolated by company, operator, sender account, channel, contact and reply mode",()=>{
 const a=extraDraftKey("empresa","bruna","2","551721222806","5517000000000"), b=extraDraftKey("empresa","bruna","2","5517996736274","5517000000000");
 assert.notEqual(a,b);assert.notEqual(a,extraDraftKey("empresa","tiago","2","551721222806","5517000000000"));assert.equal(extraDraftKey("empresa","bruna","2",undefined,"5517000000000"),"");
 let store=setExtraDraft({},a,e=>changeExtraDraftText({...e,replyId:"old-id"},"reply","Teste"));
 store=setExtraDraft(store,a,e=>({...e,replyId:"id-pendente"}));store=setExtraDraft(store,a,e=>changeExtraDraftText(e,"note","Privado"));
 assert.equal(store[a].reply,"Teste");assert.equal(store[a].note,"Privado");assert.equal(store[a].replyId,"id-pendente");assert.equal(store[b],undefined);
 assert.equal(changeExtraDraftText(store[a],"reply","alterado").replyId,undefined);
 assert.equal(changeExtraDraftQuote(store[a],{id:"1",direction:"in",text:"x"}).replyId,undefined);
 assert.deepEqual(setExtraDraft(store,"",()=>emptyExtraDraft),store);
});
test("presence is recent, not inferred and filtered by permitted sector",()=>{
 const now=2000000;const a={operatorKey:"a",displayName:"A",sectors:["Geral"],status:"online",at:now-5000},b={operatorKey:"b",displayName:"B",sectors:["Financeiro"],status:"busy",at:now-1000},c={operatorKey:"c",displayName:"C",sectors:["Geral"],status:"available",at:now-180000};
 assert.deepEqual(visiblePresence([a,b,c],now,{operatorKey:"a",admin:false,sectors:["Geral"]}).map(x=>[x.operatorKey,x.status]),[["a","online"],["c","unknown"]]);
 assert.equal(visiblePresence([a,b,c],now,{operatorKey:"a",admin:true,sectors:[]}).length,3);
 assert.equal(mergePresence([a,b],{...a,status:"busy",at:now},now).filter(x=>x.operatorKey==="a").length,1);
});
