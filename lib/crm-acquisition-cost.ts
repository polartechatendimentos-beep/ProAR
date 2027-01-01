import {crmAcquisitionSources,type CrmAcquisitionSource} from "./crm-acquisition-source.ts";
export const ACQUISITION_COST_MODULE="Custos gerenciais de aquisição";
export const acquisitionCostEvidence=["Extrato de campanha conferido","Documento de fornecedor conferido","Conciliação interna conferida"] as const;
export const acquisitionCostPermissions=["comercial.editar","financeiro.visualizar","financeiro.editar","aprovacoes.aprovar"] as const;
type Row=Record<string,unknown>;
type Source=Exclude<CrmAcquisitionSource,"Não informada">;
export type AcquisitionCost={id:string;period:string;source:Source;amountCents:number;evidence:typeof acquisitionCostEvidence[number];reference:string;reason:string;supersedes:string|null;version:number;recordedBy:string;recordedAt:string;operationId:string};
const month=(v:unknown):v is string=>typeof v==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
const amount=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=100_000_000_000;
const source=(v:unknown):v is Source=>crmAcquisitionSources.some(s=>s===v);
const note=(v:unknown,min:number,max:number):v is string=>typeof v==="string"&&v===v.trim()&&v.length>=min&&v.length<=max&&!/[\u0000-\u001f]/.test(v);
const operation=(v:unknown):v is string=>typeof v==="string"&&/^[a-zA-Z0-9_-]{8,100}$/.test(v);
function valid(row:Row):row is AcquisitionCost{
 return !!row&&operation(row.operationId)&&row.id==="CAC-"+row.operationId&&month(row.period)&&source(row.source)&&amount(row.amountCents)&&acquisitionCostEvidence.some(e=>e===row.evidence)&&note(row.reference,4,100)&&note(row.reason,12,240)&&typeof row.version==="number"&&Number.isSafeInteger(row.version)&&row.version>0&&(row.supersedes===null||typeof row.supersedes==="string")&&note(row.recordedBy,1,160)&&typeof row.recordedAt==="string"&&Number.isFinite(Date.parse(row.recordedAt));
}
export function acquisitionCostHistory(rows:Row[],period:string,channel:string){
 const matching=rows.filter(r=>r?.period===period&&r?.source===channel);
 const ids=new Set(rows.map(r=>r?.id));
 if(ids.size!==rows.length||matching.some(r=>!valid(r)))return {status:"review" as const,latest:null,history:[] as AcquisitionCost[]};
 const history=(matching as AcquisitionCost[]).slice().sort((a,b)=>a.version-b.version);
 if(history.some((row,i)=>row.version!==i+1||row.supersedes!==(i?history[i-1].id:null)))return {status:"review" as const,latest:null,history:[] as AcquisitionCost[]};
 return {status:"ok" as const,latest:history.at(-1)??null,history};
}
export function acquisitionCostReport(rows:Row[],period:string){
 return crmAcquisitionSources.map(channel=>{const result=acquisitionCostHistory(rows,period,channel);return {source:channel,amountCents:result.latest?.amountCents??null,status:result.status==="review"?"Conferir histórico":result.latest?"Valor conferido":"Não informado",cacCents:null as number|null};});
}
export function prepareAcquisitionCost(state:{_companyId?:unknown;_revision?:unknown;moduleRecords?:Record<string,Row[]>},data:Row,actor:string,now:string,operationId:string){
 const {period,source:channel,amountCents,evidence,reference,reason}=data;
 if(typeof data.companyId!=="string"||!data.companyId||state._companyId!==undefined&&state._companyId!==data.companyId||!Number.isSafeInteger(data.stateRevision)||data.stateRevision!==state._revision)throw Error("Empresa ou revisão alterada. Atualize antes de registrar.");
 const today=new Date(now);const currentMonth=Number.isFinite(today.getTime())?new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"}).format(today):"";
 if(!month(period)||!currentMonth||period>currentMonth||!source(channel)||!amount(amountCents)||!acquisitionCostEvidence.some(e=>e===evidence)||!note(reference,4,100)||!note(reason,12,240)||data.confirmed!==true||!operation(operationId)||!note(actor,1,160))throw Error("Confirme período, canal, valor, referência e evidência. Mês futuro não é permitido.");
 const records=state.moduleRecords?.[ACQUISITION_COST_MODULE]??[];
 if(!Array.isArray(records))throw Error("Histórico de custos inconsistente.");
 const history=acquisitionCostHistory(records,period,channel);
 if(history.status!=="ok"||data.expectedPreviousId!==(history.latest?.id??null)||records.some(r=>r.id==="CAC-"+operationId))throw Error("Histórico ou valor anterior alterado. Atualize e confira.");
 if(history.latest&&history.latest.amountCents===amountCents&&history.latest.evidence===evidence&&history.latest.reference===reference)throw Error("Este valor e evidência já foram registrados.");
 return {id:"CAC-"+operationId,period,source:channel,amountCents,evidence,reference,reason,supersedes:history.latest?.id??null,version:(history.latest?.version??0)+1,recordedBy:actor,recordedAt:now,operationId} as AcquisitionCost;
}
