import test from "node:test";
import assert from "node:assert/strict";
import {automationAiPaused,automationDraftInput,automationDraftText,safeAutomationCounters} from "../lib/automation-ai-governance.ts";
import {prepareCopilotDraft} from "../lib/automation-copilot-draft.ts";

const modelResponse=text=>({status:"completed",output:[{type:"message",role:"assistant",status:"completed",content:[{type:"output_text",text}]}]});
test("impede envio de identificadores evidentes sem bloquear rotina genérica",()=>{
 assert.equal(automationDraftInput("Ao concluir uma unidade, conferir as fotos.").ok,true);
 for(const v of ["atenda em (17) 99123-4567","avisar em pessoa@example.test","informar CPF 000.000.000-00","chave sk-proj-abcdef0123456789012345","use Bearer valor.privado.1000"]){
  const result=automationDraftInput(v);
  assert.equal(result.ok,false);
  assert.ok(!JSON.stringify(result).includes(v));
 }
 assert.equal(automationDraftInput("curta").ok,false);
 assert.equal(automationDraftInput("a".repeat(1201)).ok,false);
});
test("entrada de conselhos aceita somente chaves canônicas e contagens válidas",()=>{
 const raw={tasks:2,crmOpen:8,reconciliation:0,approvals:-1,completed:1.2,overdue:"10",activeFlows:Infinity,name:"Cliente",token:87};
 assert.deepEqual(safeAutomationCounters(raw),{tasks:2,reconciliation:0,crmOpen:8});
 assert.deepEqual(safeAutomationCounters(Object.create({tasks:9})),{});
 assert.deepEqual(safeAutomationCounters(null),{});
});
test("pausa explícita preserva compatibilidade do comportamento padrão",()=>{
 for(const v of ["true","1","sim"," TRUE "])assert.equal(automationAiPaused(v),true);
 for(const v of [undefined,"","false","0","nao",true])assert.equal(automationAiPaused(v),false);
});
test("saída recusada, incompleta, mista ou desmedida nunca vira rascunho",()=>{
 const good=modelResponse('{"name":"Revisão"}');
 assert.equal(JSON.parse(automationDraftText(good)).name,"Revisão");
 for(const response of [{...good,status:"incomplete"},{...good,output:[...good.output,{type:"function_call"}]},
   {...good,output:[{...good.output[0],content:[{type:"refusal",refusal:"negado"}]}]},modelResponse(""),modelResponse("a".repeat(24001))]){
  assert.throws(()=>automationDraftText(response));
 }
});
test("rascunhos de obra normalizam aliases e rejeitam status inventado",()=>{
 const trigger="unidade_obra.status_alterado";
 const raw={name:"Conferir obra",trigger,fromStatus:"ag acabamento",enabled:true,advanced:{join:"all",rules:[{field:"status",operator:"eq",equals:"fim"}],onTrue:[{kind:"task",title:"Conferir execução",detail:"Revisar evidências",responsible:"",delayMinutes:0,slaMinutes:0}],onFalse:[]}};
 const normalized=prepareCopilotDraft(raw,[trigger]);
 assert.equal(normalized.fromStatus,"AG. ACABAMENTO");
 assert.equal(normalized.advanced.rules[0].equals,"SERVIÇO CONCLUÍDO");
 assert.equal(normalized.enabled,false);
 assert.throws(()=>prepareCopilotDraft({...raw,fromStatus:"Etapa inventada"},[trigger]),/etapa de obra reconhecida/);
 assert.throws(()=>prepareCopilotDraft({...raw,advanced:{...raw.advanced,rules:[{field:"status",operator:"eq",equals:"Etapa inventada"}]}},[trigger]),/etapa de obra reconhecida/);
});
