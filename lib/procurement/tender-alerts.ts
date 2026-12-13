import {procurementDateIso,searchText} from "./search-relevance.ts";
import type {PipelineRecord,PipelineTender} from "../tender-pipeline";
export const DEADLINE_HOURS=[72,48,24,1] as const;
type AlertTender=PipelineTender&{situacaoCompraNome?:string;officialCheckedAt?:string;officialCheckError?:string;changeHistory?:Array<{at:string;summary:string}>;attachmentHistory?:Array<{at:string;id:number;title:string;kind:string;detail:string}>};
export type TenderAlert={key:string;tender:AlertTender;kind:"prazo"|"alteração"|"anexo"|"conferência";title:string;detail:string;at:string;hours?:number};
const identity=(t:AlertTender)=>t.numeroControlePNCP?.trim()||[t.sourcePortal,t.orgaoEntidade?.cnpj,t.orgaoEntidade?.razaoSocial,t.objetoCompra,t.linkSistemaOrigem].map(x=>String(x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim()).join("|");
export function buildTenderAlerts(tenders:AlertTender[],records:PipelineRecord[],now=Date.now()){
 const latest=new Map(tenders.map(t=>[identity(t),t]));
 const alerts:TenderAlert[]=[];const seen=new Set<string>();
 const push=(alert:TenderAlert)=>{if(!seen.has(alert.key)){seen.add(alert.key);alerts.push(alert);}};
 for(const record of records){
  const tracking=record.tracking;
  if(!tracking||["HOMOLOGADO","ENCERRADO"].includes(tracking.stage)||(!tracking.favorite&&tracking.stage==="RADAR"))continue;
  const fresh=latest.get(tracking.tenderKey),tender:AlertTender=fresh||tracking.tender;
  const id=tracking.tenderKey,deadline=procurementDateIso(tender.dataEncerramentoProposta),remaining=deadline?(Date.parse(deadline)-now)/3600000:NaN;
  const stopped=tender.validationStatus==="history"||/suspens|cancelad|revogad|anulad|homologad|encerrad|fracassad|desert/.test(searchText(tender.situacaoCompraNome));
  if(!stopped&&remaining>0&&remaining<=72){
   const hours=[...DEADLINE_HOURS].reverse().find(h=>remaining<=h)!;
   push({key:JSON.stringify([id,"deadline",deadline,hours]),tender,kind:"prazo",title:"Encerra em até "+hours+"h",detail:fresh?"Prazo exibido no radar; confirme no portal antes de participar.":"Prazo do acompanhamento salvo; situação atual não confirmada.",at:deadline!,hours});
  }
  if(!fresh&&remaining>0&&remaining<=72)push({key:JSON.stringify([id,"stale",deadline]),tender,kind:"conferência",title:"Conferir situação na origem",detail:"Certame não está no resultado atual; isso não comprova suspensão ou cancelamento.",at:deadline!});
  const recent=(at:string)=>{const time=Date.parse(at);return Number.isFinite(time)&&time<=now&&time>=now-7*86400000;};
  for(const change of tender.changeHistory||[])if(recent(change.at))push({key:JSON.stringify([id,"change",change.at,change.summary]),tender,kind:"alteração",title:change.summary,detail:"Alteração registrada pelo monitor. Consulte o portal oficial.",at:change.at});
  for(const doc of tender.attachmentHistory||[])if(recent(doc.at))push({key:JSON.stringify([id,"attachment",doc.at,doc.id,doc.kind]),tender,kind:"anexo",title:doc.kind+" • "+doc.title,detail:doc.detail,at:doc.at});
 }
 return alerts.sort((a,b)=>(a.kind==="prazo"?0:1)-(b.kind==="prazo"?0:1)||(a.kind==="prazo"&&b.kind==="prazo"?Date.parse(a.at)-Date.parse(b.at):Date.parse(b.at)-Date.parse(a.at))).slice(0,200);
}
