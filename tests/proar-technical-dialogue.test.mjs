import test from "node:test";
import assert from "node:assert/strict";
import {technicalDialoguePlan,technicalAnswerRecord} from "../lib/proar-technical-dialogue.ts";
import {pilotReplyPlan,updateServiceIntake} from "../lib/chatdesk-local.ts";
const origin={channel:"principal",instance:"fixture",accountNumber:"551721222806"},start=Date.parse("2026-12-26T20:00:00Z"),at=n=>new Date(start+n*1000).toISOString();
const fixture=()=>({messages:[],intake:undefined});
function inbound(f,id,text,t,extra={}){
 f.messages.push({id,direction:"in",text,at:at(t),origin,...extra});f.intake=updateServiceIntake(f.intake,f.messages,id);
 return technicalDialoguePlan(f.messages,id,start+t*1000,f.messages.length===1,f.intake);
}
function accepted(f,id,plan,t,extra={}){
 assert.ok(plan);f.messages.push({id:"local:"+id,direction:"out",actor:"local-assistant",assistantReplyKey:plan.key,text:plan.reply,at:at(t),status:"accepted",origin,...extra});
}
test("cooling dialogue asks one question per turn, retains facts, and hands off without inventing a diagnosis",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar não gela",0);assert.equal(a.key,"tecnico:dialogo:frio:fluxo");assert.equal((a.reply.match(/\?/g)||[]).length,1);accepted(f,"a",a,1);
 const b=inbound(f,"b","Sim",2);assert.equal(b.key,"tecnico:dialogo:frio:inicio");accepted(f,"b",b,3);
 const c=inbound(f,"c","2 dias",4);assert.equal(c.key,"tecnico:dialogo:frio:gelo_codigo");accepted(f,"c",c,5);
 const d=inbound(f,"d","Não",6);assert.equal(d.key,"tecnico:dialogo:frio:modelo");accepted(f,"d",d,7);
 const e=inbound(f,"e","Midea",8);assert.equal(e.key,"tecnico:dialogo:frio:equipe");assert.equal(e.handoff,true);
 assert.equal(f.intake.technicalObservations.length,4);
 assert.deepEqual(f.intake.technicalObservations.map(x=>x.text),["Sim","2 dias","Não","Midea"]);
 assert.doesNotMatch(e.reply,/falta de gas|recarregar|capacitor|diagnóstico confirmado/i);
});
test("error code is never decoded without model and photos are not falsely interpreted",()=>{
 const f=fixture(),p=inbound(f,"a","Aparece erro E4 no ar",0);assert.equal(p.key,"tecnico:dialogo:erro:modelo");accepted(f,"a",p,1);
 const q=inbound(f,"b","",2,{mediaKind:"foto"});assert.equal(q.key,"tecnico:dialogo:erro:inicio");
 assert.equal(f.intake.technicalObservations[0].text,"Foto recebida; conferir visualmente.");
 assert.doesNotMatch(q.reply,/sensor|pressão|compressor/i);
});
test("different account, a failed response or unrelated subject never continues a diagnosis",()=>{
 for(const extra of [{status:"unknown"},{deliveryStatus:"failed"},{origin:{...origin,instance:"other"}},{actor:"Operador"}]){
  const f=fixture(),p=inbound(f,"a","Meu ar não gela",0);accepted(f,"a",p,1,extra);
  assert.equal(inbound(f,"b","Sim",2),null);assert.equal(f.intake.technicalObservations,undefined);
 }
 const f=fixture(),p=inbound(f,"a","Meu ar não gela",0);accepted(f,"a",p,1);
 assert.equal(inbound(f,"b","Quanto custa uma instalação?",2),null);
});
test("risk is routed immediately by existing pilot and does not ask for dangerous troubleshooting",()=>{
 const f=fixture();inbound(f,"a","Não liga e tem cheiro de queimado",1);
 assert.equal(technicalDialoguePlan(f.messages,"a",start+1000,true,f.intake),null);
 const p=pilotReplyPlan(f.messages,"a",at(0),start+1000,false,false,f.intake);
 assert.equal(p.key,"urgent");assert.equal(p.handoff,true);assert.match(p.reply,/segurança/i);
});
