import {procurementDateIso,searchText} from "./search-relevance.ts";
export type MonitoredTender={numeroControlePNCP?:string;objetoCompra?:string;dataEncerramentoProposta?:string;valorTotalEstimado?:number;situacaoCompraNome?:string;officialCheckedAt?:string;officialCheckAttemptAt?:string;officialCheckError?:string;officialUpdatedAt?:string};
export function officialStatus(value?:string){
 const text=searchText(value);
 if(/suspens/.test(text))return "suspensa";
 if(/cancelad|revogad|anulad/.test(text))return "cancelada";
 if(/homologad|encerrad|fracassad|desert/.test(text))return "encerrada";
 return text||"desconhecida";
}
export function compareOfficial(previous:MonitoredTender,next:MonitoredTender){
 const changes:string[]=[];
 const oldDeadline=procurementDateIso(previous.dataEncerramentoProposta),newDeadline=procurementDateIso(next.dataEncerramentoProposta);
 if(oldDeadline&&newDeadline&&oldDeadline!==newDeadline)changes.push("Prazo alterado");
 if(typeof previous.valorTotalEstimado==="number"&&typeof next.valorTotalEstimado==="number"&&previous.valorTotalEstimado!==next.valorTotalEstimado)changes.push("Valor estimado alterado");
 if(previous.objetoCompra&&next.objetoCompra&&searchText(previous.objetoCompra)!==searchText(next.objetoCompra))changes.push("Objeto alterado");
 if(next.situacaoCompraNome&&officialStatus(previous.situacaoCompraNome)!==officialStatus(next.situacaoCompraNome))changes.push("Situação oficial: "+next.situacaoCompraNome);
 if(previous.officialUpdatedAt&&next.officialUpdatedAt&&previous.officialUpdatedAt!==next.officialUpdatedAt&&!changes.length)changes.push("Registro atualizado na origem; conferir eventuais retificações");
 return changes.join(" • ");
}
export function selectOfficialChecks<T extends MonitoredTender>(items:T[],now=Date.now(),limit=6){
 return items.filter(item=>/^\d{14}-1-\d{1,12}\/\d{4}$/.test(item.numeroControlePNCP||"")&&(!item.dataEncerramentoProposta||Date.parse(procurementDateIso(item.dataEncerramentoProposta)||"")>now-90*86400000)).sort((a,b)=>(a.officialCheckAttemptAt||"").localeCompare(b.officialCheckAttemptAt||"")).slice(0,limit);
}
export async function checkOfficialTender<T extends MonitoredTender>(previous:T,now=new Date(),fetcher:typeof fetch=fetch){
 const at=now.toISOString(),match=previous.numeroControlePNCP?.match(/^(\d{14})-1-(\d{1,12})\/(\d{4})$/);
 const failed=(message:string)=>({item:{...previous,officialCheckAttemptAt:at,officialCheckError:message},summary:"",ok:false});
 if(!match)return failed("Identificador PNCP inválido.");
 try{
  const [,cnpj,sequence,year]=match;
  const response=await fetcher("https://pncp.gov.br/api/consulta/v1/orgaos/"+cnpj+"/compras/"+Number(year)+"/"+Number(sequence),{headers:{Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(6500)});
  if(!response.ok)return failed("PNCP HTTP "+response.status+"; situação não confirmada.");
  const data=await response.json();
  if(data?.numeroControlePNCP!==previous.numeroControlePNCP||typeof data.situacaoCompraNome!=="string"||!data.situacaoCompraNome.trim())return failed("Resposta oficial incompleta ou divergente.");
  const next={...previous,situacaoCompraNome:data.situacaoCompraNome.trim(),dataEncerramentoProposta:procurementDateIso(data.dataEncerramentoProposta)||previous.dataEncerramentoProposta,objetoCompra:typeof data.objetoCompra==="string"&&data.objetoCompra.trim()?data.objetoCompra:previous.objetoCompra,valorTotalEstimado:typeof data.valorTotalEstimado==="number"&&Number.isFinite(data.valorTotalEstimado)&&data.valorTotalEstimado>=0?data.valorTotalEstimado:previous.valorTotalEstimado,officialUpdatedAt:procurementDateIso(data.dataAtualizacao)||previous.officialUpdatedAt,officialCheckedAt:at,officialCheckAttemptAt:at,officialCheckError:undefined};
  return {item:next,summary:compareOfficial(previous,next),ok:true};
 }catch{return failed("Consulta direta indisponível; última situação preservada.");}
}
