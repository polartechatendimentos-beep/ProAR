import test from "node:test";
import assert from "node:assert/strict";
import {technicalDialoguePlan,technicalAnswerRecord,technicalDialogueCodeEvidence,isNewTechnicalCase,mergeVerifiedTechnicalBursts} from "../lib/proar-technical-dialogue.ts";
import {localTriage,pilotReplyPlan,updateServiceIntake} from "../lib/chatdesk-local.ts";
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
 const e=inbound(f,"e","Midea",8);assert.equal(e.key,"tecnico:dialogo:frio:cidade");accepted(f,"e",e,9);
 const city=inbound(f,"f","Mirassol",10);assert.equal(city.key,"tecnico:dialogo:frio:bairro");accepted(f,"f",city,11);
 const end=inbound(f,"g","Santa Cruz",12);assert.equal(end.key,"tecnico:dialogo:frio:equipe");assert.equal(end.handoff,true);
 assert.equal(f.intake.city,"Mirassol");assert.equal(f.intake.district,"Santa Cruz");
 assert.equal(f.intake.technicalObservations.length,6);
 assert.deepEqual(f.intake.technicalObservations.map(x=>x.text),["Sim","2 dias","Não","Midea","Mirassol","Santa Cruz"]);
 assert.doesNotMatch(end.reply,/falta de gas|recarregar|capacitor|diagnóstico confirmado/i);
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

test("documentary response requires exact model, confirmed brand and code from the same dialogue",()=>{
 const f=fixture(),a=inbound(f,"a","Erro E4 Gree",0);
 assert.equal(a.key,"tecnico:dialogo:erro:modelo");assert.match(a.reply,/modelo completo/);assert.doesNotMatch(a.reply,/descarga elevada/);accepted(f,"a",a,1);
 const b=inbound(f,"b","GULD36ZD1/A-S",2);
 assert.equal(b.key,"tecnico:dialogo:erro:inicio");assert.match(b.reply,/Pelo acervo técnico/);assert.match(b.reply,/temperatura de descarga elevada/i);assert.match(b.reply,/não confirma a causa/);accepted(f,"b",b,3);
 const c=inbound(f,"c","Ontem",4);assert.equal(c.key,"tecnico:dialogo:erro:cidade");accepted(f,"c",c,5);
 const d=inbound(f,"d","Mirassol, Centro",6);
 assert.equal(d.handoff,true);assert.doesNotMatch(d.reply,/Pelo acervo técnico/);assert.equal(f.intake.district,"Centro");
});
test("unknown or ambiguous model/code never borrows interpretation from another series",()=>{
 const f=fixture(),a=inbound(f,"a","Erro E4 Gree",0);accepted(f,"a",a,1);
 const b=inbound(f,"b","GULD36ZD1/A-S-X",2);
 assert.doesNotMatch(b.reply,/descarga elevada/i);accepted(f,"b",b,3);
 const c=inbound(f,"c","Ontem",4);accepted(f,"c",c,5);
 const d=inbound(f,"d","Mirassol, Centro",6);assert.match(d.reply,/Não encontrei uma interpretação documental compatível/);assert.equal(d.handoff,true);
 for(const turns of [[{text:"Erro E4 Gree Carrier modelo GULD36ZD1/A-S"}],[{text:"Erro E4 e F1 Gree modelo GULD36ZD1/A-S"}],[{text:"Erro E4 Gree"},{text:"Carrier modelo GULD36ZD1/A-S",step:"modelo"}]])assert.equal(technicalDialogueCodeEvidence(turns).lookup,null);
});
test("a precise model in another account or failed question cannot be combined with a previous code",()=>{
 for(const extra of [{status:"unknown"},{origin:{...origin,accountNumber:"5517999998888"}}]){
  const f=fixture(),a=inbound(f,"a","Erro E4 Gree",0);accepted(f,"a",a,1,extra);
  assert.equal(inbound(f,"b","GULD36ZD1/A-S",2),null);
 }
});

test("location already reported in current dialogue is not asked again",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar não gela em Mirassol, bairro Centro",0);accepted(f,"a",a,1);
 const b=inbound(f,"b","Sim",2);accepted(f,"b",b,3);
 const c=inbound(f,"c","2 dias",4);accepted(f,"c",c,5);
 const d=inbound(f,"d","Não",6);accepted(f,"d",d,7);
 assert.equal(inbound(f,"e","Midea",8).key,"tecnico:dialogo:frio:equipe");
});
test("uncertain location is marked as missing, not invented or demanded repeatedly",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar só ventila",0);accepted(f,"a",a,1);
 const b=inbound(f,"b","Ontem",2);accepted(f,"b",b,3);
 const c=inbound(f,"c","Não",4);accepted(f,"c",c,5);
 const d=inbound(f,"d","Midea",6);assert.equal(d.key,"tecnico:dialogo:frio:cidade");accepted(f,"d",d,7);
 const e=inbound(f,"e","Não sei",8);assert.equal(e.key,"tecnico:dialogo:frio:bairro");accepted(f,"e",e,9);
 const end=inbound(f,"f","Não sei",10);assert.equal(end.handoff,true);
 assert.equal(f.intake.city,undefined);assert.equal(f.intake.district,undefined);assert.ok(f.intake.pending.includes("município"));
});
test("a bare location answer from the wrong account never updates a location from the guided question",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar só ventila",0);accepted(f,"a",a,1);
 const b=inbound(f,"b","Ontem",2);accepted(f,"b",b,3);
 const c=inbound(f,"c","Não",4);accepted(f,"c",c,5);
 const d=inbound(f,"d","Midea",6);accepted(f,"d",d,7);
 assert.equal(inbound(f,"e","Sertãozinho",8,{origin:{...origin,accountNumber:"5517999998888"}}),null);
 assert.equal(f.intake.city,undefined);
});

test("bad odor dialogue collects actual observations and localizes the visit without suggesting disassembly",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar está com mau cheiro",0);
 assert.equal(localTriage("Meu ar está com mau cheiro").sector,"Técnico");
 assert.equal(a.key,"tecnico:dialogo:cheiro:tipo_cheiro");assert.equal(f.intake.service,"Avaliação técnica");accepted(f,"a",a,1);
 const b=inbound(f,"b","Mofo",2);assert.equal(b.key,"tecnico:dialogo:cheiro:momento_cheiro");accepted(f,"b",b,3);
 const c=inbound(f,"c","Só ao ligar",4);assert.equal(c.key,"tecnico:dialogo:cheiro:inicio");accepted(f,"c",c,5);
 const d=inbound(f,"d","2 dias",6);assert.equal(d.key,"tecnico:dialogo:cheiro:modelo");accepted(f,"d",d,7);
 const e=inbound(f,"e","Midea",8);assert.equal(e.key,"tecnico:dialogo:cheiro:cidade");accepted(f,"e",e,9);
 const end=inbound(f,"g","Mirassol, Centro",10);assert.equal(end.handoff,true);assert.match(end.reply,/equipe precisa avaliar/);assert.doesNotMatch(end.reply,/solte|desmonte o equipamento para|aplique/);
 assert.equal(f.intake.city,"Mirassol");assert.equal(f.intake.district,"Centro");
 assert.deepEqual(f.intake.technicalObservations.map(x=>x.text),["Mofo","Só ao ligar","2 dias","Midea","Mirassol, Centro"]);
});
test("burnt smell and tripped breaker go directly to safety handoff, not odor troubleshooting",()=>{
 for(const message of ["Meu ar tem odor de queimado","Ar cheirando queimado","Disjuntor desarmou","Disjuntor cai toda vez que liga","Cheiro de plástico queimado"]){
  assert.equal(localTriage(message).urgent,true,message);
  const f=fixture();inbound(f,"a",message,1);
  assert.equal(technicalDialoguePlan(f.messages,"a",start+1000,true,f.intake),null,message);
  const p=pilotReplyPlan(f.messages,"a",at(0),start+1000,false,false,f.intake);
  assert.equal(p.key,"urgent",message);assert.equal(p.handoff,true);assert.match(p.reply,/segurança/);
 }
});
test("explicit odor type/onset are not requested again; stale facts from another intake are not reused",()=>{
 const f=fixture(),a=inbound(f,"a","Cheiro de mofo desde ontem ao ligar em Mirassol, bairro Centro",0);
 assert.equal(a.key,"tecnico:dialogo:cheiro:modelo");accepted(f,"a",a,1);
 assert.equal(inbound(f,"b","Samsung",2).handoff,true);
 const current={id:"new",direction:"in",origin,text:"Meu ar faz barulho",at:at(1)};
 const p=technicalDialoguePlan([current],"new",start+1000,true,{updatedAt:at(0),pending:[],since:"Ontem",appliance:"Modelo antigo ABC123"});
 assert.equal(p.key,"tecnico:dialogo:ruido:local");
 const next={id:"local:new",direction:"out",origin,text:p.reply,actor:"local-assistant",status:"accepted",assistantReplyKey:p.key,at:at(2)};
 const answer={id:"b",direction:"in",origin,text:"Dentro",at:at(3)};
 assert.equal(technicalDialoguePlan([current,next,answer],"b",start+3000,false,{updatedAt:at(0),pending:[],since:"Ontem",appliance:"Modelo antigo ABC123"}).key,"tecnico:dialogo:ruido:inicio");
});

test("explicit new equipment starts an independent technical case without reusing old address or model",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar não gela desde ontem em Mirassol, bairro Centro",0);accepted(f,"a",a,1);
 const b=inbound(f,"b","Sim",2);accepted(f,"b",b,3);
 const c=inbound(f,"c","Não",4);accepted(f,"c",c,5);
 assert.equal(c.key,"tecnico:dialogo:frio:modelo");
 const next=inbound(f,"d","Tenho outro aparelho que não gela",6);
 assert.equal(next.key,"tecnico:dialogo:frio:fluxo");assert.equal(f.intake.city,undefined);assert.equal(f.intake.district,undefined);assert.equal(f.intake.since,undefined);
 assert.equal(f.intake.technicalObservations,undefined);accepted(f,"d",next,7);
 const follow=inbound(f,"e","Sim",8);assert.equal(follow.key,"tecnico:dialogo:frio:inicio");
 assert.equal(f.intake.technicalObservations.length,1);
 assert.equal(f.messages.filter(m=>m.direction==="in").length,5);
 assert.equal(isNewTechnicalCase("Não é outro aparelho"),false);
});
test("an explicit second appliance with no symptom asks only for its own issue",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar não gela",0);accepted(f,"a",a,1);
 const fresh=inbound(f,"b","Tenho outro aparelho",2);assert.equal(fresh.key,"tecnico:novo-caso");assert.match(fresh.reply,/separar esse aparelho/);assert.equal(fresh.handoff,false);
 assert.equal(f.intake.symptom,undefined);assert.equal(f.intake.technicalObservations,undefined);
});
test("a correction in an active verified technical model question continues the same guided flow without inventing a code interpretation",()=>{
 const f=fixture(),a=inbound(f,"a","Erro E4 Gree",1);accepted(f,"a",a,2);
 const b=inbound(f,"b","Na verdade é Samsung",3);
 const p=pilotReplyPlan(f.messages,"b",at(0),start+3000,false,false,f.intake);
 assert.ok(p.key.startsWith("tecnico:dialogo:erro:"));
 assert.equal(p.key,b.key);assert.doesNotMatch(p.reply,/descarga elevada|compressor/);
 assert.match(f.intake.appliance,/Samsung/i);
});

test("rapid technical fragments remain a single planning turn while stored messages are unchanged",()=>{
 const f=fixture(),a=inbound(f,"a","Meu ar não gela",0);
 assert.equal(a.key,"tecnico:dialogo:frio:fluxo");
 inbound(f,"b","Samsung",1);
 const p=inbound(f,"c","12000 BTUs",2);
 const before=structuredClone(f.messages);assert.equal(p.key,"tecnico:dialogo:frio:fluxo");
 const merged=mergeVerifiedTechnicalBursts(f.messages,"c");
 assert.equal(merged.length,1);assert.equal(merged[0].id,"c");assert.match(merged[0].text,/Samsung, 12000/);
 assert.deepEqual(f.messages,before);
 accepted(f,"c",p,3);
 const next=inbound(f,"d","Sim",4);assert.equal(next.key,"tecnico:dialogo:frio:inicio");
});
test("brand and exact model sent in two messages answer the same verified code question",()=>{
 const f=fixture(),a=inbound(f,"a","Erro E4 no ar",0);accepted(f,"a",a,1);
 inbound(f,"b","Gree",2);
 const p=inbound(f,"c","GULD36ZD1/A-S",3);
 assert.equal(p.key,"tecnico:dialogo:erro:inicio");assert.match(p.reply,/Pelo acervo técnico/);
 assert.match(f.intake.technicalObservations[0].text,/Gree, GULD36ZD1/);
 accepted(f,"c",p,4);
 const q=inbound(f,"d","Ontem",5);assert.equal(q.key,"tecnico:dialogo:erro:cidade");assert.doesNotMatch(q.reply,/Pelo acervo técnico/);
});
test("burst refuses another account, a stale fragment, a new subject or a separate equipment",()=>{
 for(const tail of [
  {text:"Samsung",origin:{...origin,accountNumber:"5517999991111"},at:at(2)},
  {text:"Samsung",origin,at:at(60)},
  {text:"Quanto custa uma instalação?",origin,at:at(2)},
  {text:"Tenho outro aparelho",origin,at:at(2)},
  {text:"Samsung",origin,at:at(2),hiddenLocally:{at:at(2),by:"test"}}
 ]){
  const raw=[{id:"a",direction:"in",text:"Meu ar não gela",origin,at:at(0)},{id:"b",direction:"in",...tail}];
  assert.equal(mergeVerifiedTechnicalBursts(raw,"b").length,2);
 }
});
test("risk in a preceding rapid message is not lost when the last text is an equipment detail",()=>{
 const f=fixture();inbound(f,"a","Cheiro de queimado",1);inbound(f,"b","Samsung",2);
 const p=pilotReplyPlan(f.messages,"b",at(0),start+2000,false,false,f.intake);
 assert.equal(p.key,"urgent");assert.equal(p.handoff,true);
});
