
export const triggers = {
  manual:"Execução manual", "obra.criada":"Nova obra", "licitacao.criada":"Licitação salva no acompanhamento",
  "documento.cadastrado":"Documento de licitação recebido", "checklist.criado":"Nova exigência do edital",
  "orcamento.aprovado":"Orçamento aprovado", "os.criada":"OS criada pelo ERP",
  "os.agendada":"OS agendada pelo ERP", "os.concluida":"OS concluída pelo ERP",
  "venda.confirmada":"Venda confirmada pelo ERP", "compra.recebida":"Compra recebida", "pmoc.criado":"Novo plano de PMOC",
} as const;
export type Trigger = keyof typeof triggers;
const fields = ["status","cidade","uf","risco","tipo"] as const;
export type Field = typeof fields[number];
export type Fact = Partial<Record<Field,string>>;
type Condition = {field:Field; equals:string};
export type Rule = {id:string; name:string; trigger:Trigger; conditions:Condition[]; match:"all"|"any"; action:"task"|"approval"; title:string; detail:string; enabled:boolean};
type RunStatus = "simulated"|"ignored"|"pending"|"review"|"completed"|"rejected";
export type Run = {id:string; eventId:string; ruleId:string; ruleName:string; status:RunStatus; title:string; detail:string; trigger:Trigger; source:string; at:string; audit:Array<{at:string;actor:string;status:RunStatus}>};
export type Event = {id:string; trigger:Trigger; source:string; facts:Fact; at:string; actor:string};
type Queued = Event & {ruleIds:string[]};
export type Automation360 = {companyId:string; revision:number; rules:Rule[]; queue:Queued[]; runs:Run[]; processed:string[]};
export class AutomationInput extends Error {}
const object = (value:unknown):Record<string,unknown> => value && typeof value==="object" && !Array.isArray(value)?value as Record<string,unknown>:{};
const txt = (value:unknown) => typeof value==="string"?value.trim():"";
const normalized = (value:unknown) => txt(value).normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR");
const idValid = (value:string) => /^[a-z0-9_-]{1,100}$/i.test(value);
const requireText = (value:unknown,max:number) => {
  const s=txt(value);
  if (!s || s.length>max) throw new AutomationInput("Revise os campos obrigatórios e seus limites.");
  return s;
};
export const emptyAutomation = (companyId:string):Automation360 => ({companyId,revision:0,rules:[],queue:[],runs:[],processed:[]});
export function parseRule(input:unknown):Rule {
  const r=object(input);
  const id=txt(r.id);
  if(!idValid(id)||typeof r.trigger!=="string"||!Object.hasOwn(triggers,r.trigger)||!["task","approval"].includes(String(r.action))||!["all","any"].includes(String(r.match))||typeof r.enabled!=="boolean"||!Array.isArray(r.conditions)||r.conditions.length>5||typeof r.detail!=="string"||r.detail.length>800) throw new AutomationInput("Regra inválida.");
  const conditions=r.conditions.map(value=>{
    const c=object(value);
    if(!fields.includes(c.field as Field))throw new AutomationInput("Campo da condição inválido.");
    return {field:c.field as Field,equals:requireText(c.equals,100)};
  });
  return {id,name:requireText(r.name,100),trigger:r.trigger as Trigger,conditions,match:r.match as Rule["match"],action:r.action as Rule["action"],title:requireText(r.title,140),detail:r.detail.trim(),enabled:r.enabled};
}
export const matches = (rule:Rule,facts:Fact) => {
  if(!rule.conditions.length)return true;
  const test=(c:Condition)=>normalized(facts[c.field])===normalized(c.equals);
  return rule.match==="any"?rule.conditions.some(test):rule.conditions.every(test);
};
function recordRun(event:Event,rule:Rule,test:boolean,at:string,actor:string):Run {
  const status=!matches(rule,event.facts)?"ignored":test?"simulated":rule.action==="approval"?"review":"pending";
  return {id:event.id+":"+rule.id,eventId:event.id,ruleId:rule.id,ruleName:rule.name,status,title:rule.title,detail:rule.detail,trigger:event.trigger,source:event.source,at,audit:[{at,actor,status}]};
}
export function readFacts(input:unknown):Fact {
  const row=object(input);
  return Object.fromEntries(fields.flatMap(key=>typeof row[key]==="string"&&txt(row[key])?[[key,txt(row[key]).slice(0,100)]]:[]));
}
export function queueEvents(state:Automation360,events:Event[]) {
  const known=new Set([...state.processed,...state.queue.map(e=>e.id)]);
  const queue=[...state.queue];
  for(const e of events){
    if(known.has(e.id))continue;
    const rules=state.rules.filter(rule=>rule.enabled&&rule.trigger===e.trigger);
    if(!rules.length)continue;
    if(queue.length>=250)throw new AutomationInput("Fila cheia. Processe as pendências antes de adicionar novos eventos.");
    known.add(e.id);
    queue.push({...e,ruleIds:rules.map(r=>r.id)});
  }
  return queue.length!==state.queue.length?{...state,queue}:state;
}
function appendRuns(state:Automation360,runs:Run[]){
  const all=[...runs,...state.runs];
  const pending=all.filter(r=>r.status==="pending"||r.status==="review");
  if(pending.length>400)throw new AutomationInput("Limite de tarefas e aprovações abertas. Conclua as pendências e tente novamente.");
  const recent=new Set(all.filter(r=>r.status!=="pending"&&r.status!=="review").slice(0,200).map(r=>r.id));
  return all.filter(r=>r.status==="pending"||r.status==="review"||recent.has(r.id));
}
export function processQueue(state:Automation360, at:string){
  if(!state.queue.length)return state;
  let available=400-state.runs.filter(r=>r.status==="pending"||r.status==="review").length;
  const processed:string[]=[];
  const newRuns:Run[]=[];
  for(const event of state.queue.slice(0,10)){
    const runs=state.rules.filter(rule=>event.ruleIds.includes(rule.id)&&rule.enabled&&rule.trigger===event.trigger).map(rule=>recordRun(event,rule,false,at,event.actor));
    const required=runs.filter(r=>r.status==="pending"||r.status==="review").length;
    if(required>available)break;
    available-=required;
    newRuns.push(...runs);
    processed.push(event.id);
  }
  if(!processed.length)throw new AutomationInput("Conclua tarefas abertas antes de processar mais eventos.");
  return {...state,queue:state.queue.slice(processed.length),runs:appendRuns(state,newRuns.reverse()),processed:[...processed.reverse(),...state.processed].slice(0,1000)};
}
export function changeAutomation(state:Automation360,input:unknown,actor:string,at:string):Automation360 {
  const b=object(input);
  if(b.operation==="save"){
    const rule=parseRule(b.rule);
    const prev=state.rules.find(r=>r.id===rule.id);
    if(!prev&&(rule.enabled||state.rules.length>=40))throw new AutomationInput("Crie o fluxo pausado. Limite: 40 fluxos por empresa.");
    const rules=prev?state.rules.map(r=>r.id===rule.id?rule:r):[...state.rules,rule];
    return {...state,rules};
  }
  if(b.operation==="process")return processQueue(state,at);
  if(b.operation==="test"||b.operation==="run"){
    const op=txt(b.operation);
    const token=txt(b.token), rule=state.rules.find(r=>r.id===txt(b.id));
    if(!idValid(token)||!rule)throw new AutomationInput("Selecione um fluxo e uma execução válidos.");
    const id=op+":"+token;
    if(state.processed.includes(id))return state;
    if(op==="run"&&(!rule.enabled||rule.trigger!=="manual"))throw new AutomationInput("Ative um fluxo manual para executar.");
    const run=recordRun({id,trigger:rule.trigger,source:op==="test"?"Simulação":"Manual",facts:readFacts(b.facts),at,actor},rule,op==="test",at,actor);
    return {...state,runs:appendRuns(state,[run]),processed:[id,...state.processed].slice(0,1000)};
  }
  if(b.operation==="decide"){
    const run=state.runs.find(r=>r.id===txt(b.id));
    const decision=txt(b.decision);
    const status=run?.status==="review"?(decision==="approve"?"pending":decision==="reject"?"rejected":null):run?.status==="pending"&&decision==="complete"?"completed":null;
    if(!run||!status)throw new AutomationInput("Esta etapa não está disponível. Atualize o painel.");
    return {...state,runs:state.runs.map(r=>r.id===run.id?{...r,status,audit:[...r.audit,{actor,at,status}]}:r)};
  }
  throw new AutomationInput("Ação não reconhecida.");
}
type RecordLike=Record<string,unknown>;
export const newRecords=(before:unknown,after:unknown)=> {
  const prev=new Set((Array.isArray(before)?before:[]).map(item=>String(object(item).id??"")));
  return (Array.isArray(after)?after:[]).map(object).filter(row=>row.id!=null&&String(row.id).trim()&&!prev.has(String(row.id)));
};
export const recordEvent=(trigger:Trigger,row:RecordLike,actor:string,at:string,namespace=""):Event|null=>{
  const source=String(row.id??"").trim();
  if(!source||source.length>200)return null;
  return {id:JSON.stringify([trigger,namespace,source]),trigger,source,facts:readFacts({...row,status:row.status??row.situacao,cidade:row.cidade??row.city,tipo:row.tipo??row.category??row.type}),at,actor};
};
export function operationalEvents(before:RecordLike|undefined,after:RecordLike,actor:string,at:string):Event[]{
  if(!before)return [];
  const a=object(before.moduleRecords),b=object(after.moduleRecords);
  const result:Event[]=[];
  const add=(trigger:Trigger,row:RecordLike)=>{const ev=recordEvent(trigger,row,actor,at);if(ev)result.push(ev);};
  for(const [key,trigger] of [["Certames","licitacao.criada"],["Acompanhamento de licitações","licitacao.criada"],["Oportunidades importadas","licitacao.criada"],["PMOC","pmoc.criado"]] as const)
    for(const row of newRecords(a[key],b[key]))add(trigger,row);
  for(const row of newRecords(before.serviceOrders,after.serviceOrders))add("os.criada",row);
  const onStatus=(prev:unknown,next:unknown,pattern:RegExp,trigger:Trigger)=>{
    const old=new Map((Array.isArray(prev)?prev:[]).map(r=>[String(object(r).id),normalized(object(r).status)]));
    for(const item of Array.isArray(next)?next:[]){
      const row=object(item);
      if(pattern.test(normalized(row.status))&&!pattern.test(old.get(String(row.id))??""))add(trigger,row);
    }
  };
  onStatus(a["Orçamentos"],b["Orçamentos"],/^aprovad[ao]$/, "orcamento.aprovado");
  onStatus(before.serviceOrders,after.serviceOrders,/^agendad[ao]$/, "os.agendada");
  onStatus(before.serviceOrders,after.serviceOrders,/^concluid[ao]$/, "os.concluida");
  onStatus(a.Vendas,b.Vendas,/^confirmad[ao]$/, "venda.confirmada");
  onStatus(a.Compras,b.Compras,/^recebid[ao]$/, "compra.recebida");
  return result;
}
