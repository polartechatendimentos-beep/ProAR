import {chatAutomationKeywordMatches,matchChatAutomation,validateChatAutomationFlows,type ChatAutomationFlow,type ChatSector} from "./chatdesk-local.ts";

export function diagnoseAutomationRules(flows:ChatAutomationFlow[],message:string,sector:ChatSector,includePaused=false){
  const candidates=includePaused?flows.map(f=>({...f,enabled:true})):flows;
  const winner=message.trim()?matchChatAutomation(candidates,message,sector):null;
  return flows.map((flow,i)=>{
    const hits=flow.keywords.filter(k=>chatAutomationKeywordMatches(message,k,flow.matchStrategy));
    const excluded=(flow.excludeKeywords||[]).filter(k=>chatAutomationKeywordMatches(message,k));
    const matches=Boolean(message.trim()&&matchChatAutomation([candidates[i]],message,sector));
    const reason=!message.trim()?"Sem mensagem":!flow.enabled&&!includePaused?"Pausado":flow.sector!=="Todos"&&flow.sector!==sector?"Setor diferente":excluded.length?"Expressão de exclusão":!matches?"Condição não atendida":winner?.id===flow.id?"Primeira regra compatível":"Outra regra tem prioridade";
    return {id:flow.id,name:flow.name,reason,hits,excluded,matches,winner:winner?.id===flow.id};
  });
}
export function simulateAutomationBatch(flows:ChatAutomationFlow[],raw:string,sector:ChatSector,includePaused=false){
  const lines=raw.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
  if(lines.length>20||lines.some(s=>s.length>1200))throw Error("Use até 20 mensagens de 1.200 caracteres.");
  return lines.map(message=>{
    const trace=diagnoseAutomationRules(flows,message,sector,includePaused);
    const winner=trace.find(t=>t.winner);
    const flow=flows.find(f=>f.id===winner?.id);
    return {message,winner:flow?.name??null,winnerId:flow?.id??null,targetSector:flow?.targetSector??sector,matches:trace.filter(t=>t.matches).length};
  });
}
export function exportAutomationRules(flows:ChatAutomationFlow[]){
  return JSON.stringify({format:"proar-chat-rules",version:2,flows:validateChatAutomationFlows(flows)},null,2);
}
export function prepareAutomationImport(raw:string,existing:ChatAutomationFlow[],makeId:()=>string){
  if(raw.length>180000)throw Error("Arquivo de regras muito grande.");
  let envelope:unknown;try{envelope=JSON.parse(raw);}catch{throw Error("JSON inválido.");}
  if(!envelope||typeof envelope!=="object"||Array.isArray(envelope))throw Error("Formato de backup inválido.");
  const data=envelope as Record<string,unknown>;
  if(data.format!=="proar-chat-rules"||(data.version!==1&&data.version!==2)||!Array.isArray(data.flows)||!data.flows.length)throw Error("Backup de regras incompatível ou vazio.");
  const allowed=new Set(["id","name","enabled","keywords","matchMode","matchStrategy","excludeKeywords","sector","response","targetSector","targetStage","addTags"]);
  for(const item of data.flows){
    if(!item||typeof item!=="object"||Array.isArray(item)||Object.keys(item).some(k=>!allowed.has(k)))throw Error("Regra contém campos inválidos.");
    const f=item as Record<string,unknown>;
    if(["id","name","sector","response"].some(k=>typeof f[k]!=="string")||typeof f.enabled!=="boolean"||!["any","all"].includes(String(f.matchMode)))throw Error("Campos obrigatórios inválidos.");
    if(f.matchStrategy!==undefined&&(!["contains","words","exact"].includes(String(f.matchStrategy))||data.version===1))throw Error("Correspondência incompatível com a versão do backup.");
    for(const [k,max] of [["keywords",20],["excludeKeywords",20],["addTags",10]] as const){
      const v=f[k];if(v===undefined&&k!=="keywords")continue;
      if(!Array.isArray(v)||v.length>max||v.some(x=>typeof x!=="string"))throw Error("Lista de palavras ou etiquetas inválida.");
    }
    for(const k of ["targetSector","targetStage"])if(f[k]!==undefined&&typeof f[k]!=="string")throw Error("Destino inválido.");
  }
  const imported=validateChatAutomationFlows(data.flows);
  if(existing.length+imported.length>50)throw Error("A importação ultrapassa o limite de 50 fluxos.");
  const ids=new Set(existing.map(f=>f.id));
  const additions=imported.map(f=>{const id=makeId();if(ids.has(id))throw Error("Identificação duplicada.");ids.add(id);return {...f,id,enabled:false};});
  validateChatAutomationFlows([...existing,...additions]);
  return additions;
}

export function automationExpectation(actual:string|null,expected:string|undefined){
  if(!expected)return "unconfigured";
  return (expected==="none"?actual===null:actual!==null&&expected==="flow:"+actual)?"passed":"failed";
}
