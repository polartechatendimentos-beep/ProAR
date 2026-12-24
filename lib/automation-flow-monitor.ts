export type FlowMonitorRow={id:string;name:string;enabled:boolean;total:number;completed:number;pending:number;approval:number;ignored:number;rejected:number;failed:number;other:number;overdue:number;lastAt:string|null;lastStatus:string|null};
const count=(value:unknown)=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
export function parseFlowMonitorRows(rows:unknown):FlowMonitorRow[]|null{
 if(!Array.isArray(rows)||rows.length>500)return null;
 const ids=new Set<string>(),out:FlowMonitorRow[]=[];
 for(const raw of rows){if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;const r=raw as Record<string,unknown>;
  if(typeof r.id!=="string"||!r.id||ids.has(r.id)||typeof r.name!=="string"||!r.name.trim()||typeof r.enabled!=="boolean")return null;
  const keys=["total","completed","pending","approval","ignored","rejected","failed","other","overdue"] as const;
  if(!keys.every(key=>count(r[key])))return null;
  const v=r as unknown as FlowMonitorRow;
  if(v.total!==v.completed+v.pending+v.approval+v.ignored+v.rejected+v.failed+v.other||v.overdue>v.pending+v.approval)return null;
  if(v.total===0?(v.lastAt!==null||v.lastStatus!==null):(typeof v.lastAt!=="string"||!Number.isFinite(Date.parse(v.lastAt))||typeof v.lastStatus!=="string"||!v.lastStatus.trim()))return null;
  ids.add(v.id);out.push({...v});
 }
 return out;
}
export function summarizeFlowMonitor(rows:FlowMonitorRow[]){
 return rows.reduce((s,r)=>({flows:s.flows+1,active:s.active+(r.enabled?1:0),withActivity:s.withActivity+(r.total?1:0),total:s.total+r.total,completed:s.completed+r.completed,pending:s.pending+r.pending+r.approval,failed:s.failed+r.failed,rejected:s.rejected+r.rejected,ignored:s.ignored+r.ignored,other:s.other+r.other,overdue:s.overdue+r.overdue}),{flows:0,active:0,withActivity:0,total:0,completed:0,pending:0,failed:0,rejected:0,ignored:0,other:0,overdue:0});
}
export function flowMonitorReason(status:string|null){
 const labels:Record<string,string>={completed:"Etapa concluída no sistema",pending_task:"Aguardando execução da tarefa",awaiting_approval:"Aguardando aprovação",ignored:"Condição do fluxo não atendida",rejected:"Decisão rejeitada; não equivale a falha técnica",failed:"Falha registrada; detalhe técnico não disponível neste resumo",error:"Erro registrado; confira monitoramento preventivo"};
 return status===null?"Nenhum registro real no período":labels[status]??"Situação sem classificação no relatório";
}
