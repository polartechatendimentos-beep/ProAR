import test from "node:test";
import assert from "node:assert/strict";
import {scanBroadcastAudiencePages} from "../lib/chatdesk-campaign-pagination.ts";

const companyId="fixture-a",prefix="chat-fixture-a:";
const checkedAt=new Date("2026-12-20T12:00:00Z");
const row=(n,extra={})=>{
 const phone=`551199000000${n}`;
 return {id:prefix+phone,payload:{companyId,phone,optOut:false,sector:"Comercial",stage:"Concluído",
   marketingConsent:{channel:"whatsapp",purpose:"marketing",status:"granted",recordedAt:"2026-12-19T12:00:00Z",evidenceId:"fixture:consent"},...extra}};
};
const A=row(1),B=row(2),C=row(3),D=row(4,{sector:"PMOC"});
const incomplete={eligible:null,complete:false};

async function scan(pages,other={}){
 const calls=[];
 const result=await scanBroadcastAudiencePages({companyId,prefix,checkedAt,pageSize:2,maxPages:3,segment:{sector:"Comercial"},...other,
   readPage:async (after,limit)=>{calls.push([after,limit]);return pages[calls.length-1];}});
 return {result,calls};
}
test("V98: filtra segmento e percorre a próxima página pelo último registro consumido",async()=>{
 const {result,calls}=await scan([[A,B,C],[C,D]]);
 assert.deepEqual(result,{eligible:3,complete:true,checkedAt:checkedAt.toISOString()});
 assert.deepEqual(calls,[["",3],[B.id,3]]);
});
test("V98: nunca publica contagem parcial no limite de páginas, mudança de limite ou resposta malformada",async()=>{
 for(const pages of [[[A,B,C]],[[A,B,C],[]],[[A,B,C],[D]],[[A,B,C],[C,null]],[[A,B,C,D]],[{}]]){
  assert.deepEqual((await scan(pages)).result,incomplete);
 }
 assert.deepEqual((await scan([[A,B,C]],{maxPages:1})).result,incomplete);
 assert.equal((await scan([[]])).result.eligible,0);
});
test("V98: registro de outra empresa, telefone incompatível, cursor repetido ou ordem errada invalidam a leitura",async()=>{
 for(const pages of [[[A,B,row(3,{companyId:"fixture-b"})]],[[A,B,row(3,{phone:A.payload.phone})]],[[A,B,B]],[[B,A]],[[A,B,C],[B,C]]]){
  assert.deepEqual((await scan(pages)).result,incomplete);
 }
});
