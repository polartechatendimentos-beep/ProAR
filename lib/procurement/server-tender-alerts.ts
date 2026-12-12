import {buildTenderAlerts,type TenderAlert} from "./tender-alerts.ts";
import {procurementDateIso} from "./search-relevance.ts";
import type {PipelineRecord,PipelineTender} from "../tender-pipeline";
type MonitorTender=PipelineTender&{officialCheckedAt?:string;officialCheckError?:string;updatedAt?:string;changeHistory?:Array<{at:string;summary:string}>;attachmentHistory?:Array<{at:string;id:number;title:string;kind:string;detail:string}>};
export function serverTenderAlerts(tenders:MonitorTender[],records:PipelineRecord[],now=Date.now()){
 // Send only monitored PNCP tenders; saved local snapshots are not sufficient.
 const official=tenders.filter(t=>/^\d{14}-1-\d{1,12}\/\d{4}$/.test(t.numeroControlePNCP||""));
 const byId=new Map(official.map(t=>[t.numeroControlePNCP,t]));
 return buildTenderAlerts(official,records,now).filter(a=>{
  const item=byId.get(a.tender.numeroControlePNCP);
  if(!item||a.kind==="conferência")return false;
  if(a.kind==="prazo"){
   const checked=Date.parse(item.officialCheckedAt||""),deadline=Date.parse(procurementDateIso(item.dataEncerramentoProposta)||"");
   return !item.officialCheckError&&Number.isFinite(checked)&&checked<=now&&now-checked<=4*3600000&&deadline>now;
  }
  const changed=Date.parse(a.at);return Number.isFinite(changed)&&changed<=now&&now-changed<=24*3600000;
 });
}
export function tenderAlertRecipient(configured:string,explicit:string){
 const normalize=(value:string)=>{const n=value.replace(/\D/g,"");return /^\d{10,11}$/.test(n)?"55"+n:n;};
 const to=normalize(configured),allowed=normalize(explicit);
 return /^[1-9]\d{9,14}$/.test(to)&&to===allowed?to:null;
}
export function tenderAlertText(alert:TenderAlert){
 const m=alert.tender.numeroControlePNCP?.match(/^(\d{14})-1-(\d{1,12})\/(\d{4})$/);
 if(!m)throw new Error("Identificador PNCP inválido.");
 const [,cnpj,sequence,year]=m;
 const time=new Date(alert.at).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"});
 return ["ProAR • RadarClima",alert.title.slice(0,220),(alert.tender.objetoCompra||"Licitação pública").slice(0,300),"Processo: "+alert.tender.numeroControlePNCP,(alert.kind==="prazo"?"Prazo: ":"Registro: ")+time,alert.detail.slice(0,300),"Confira a fonte oficial: https://pncp.gov.br/app/editais/"+cnpj+"/"+Number(year)+"/"+Number(sequence)].join("\n");
}
