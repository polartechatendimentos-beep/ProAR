import {regionalScanBatch} from "./regional-scan.ts";
import {hvacRelevant,pncpProposalQuery,procurementDateIso} from "./search-relevance.ts";
import type {PncpTender} from "../licitacoes-search";
export const REGIONAL_MODALITIES=[4,5,6,7,8,9,12] as const;
export function scheduledScanMode(now:Date){return now.getUTCHours()%4===0&&now.getUTCMinutes()<10?"general":"regional";}
export function regionalBatchPlan(offset:number){
 const initial=regionalScanBatch(200,0);
 return Number.isSafeInteger(offset)&&offset>=0&&offset<initial.total?regionalScanBatch(200,offset):initial;
}
type Diagnostic={source:string;status:"ok"|"error";attempts:number;durationMs:number;count:number;error?:string;pagesRead:number};
export async function scanRegionalPncp(offset:number,now=new Date(),fetcher:typeof fetch=fetch){
 const batch=regionalBatchPlan(offset),deadline=Date.now()+65000,end=new Date(now.getTime()+366*86400000).toISOString().slice(0,10).replaceAll("-","");
 const tasks=batch.cities.flatMap(city=>REGIONAL_MODALITIES.map(modality=>({city,modality})));
 const results:Array<{items:PncpTender[];diagnostic:Diagnostic}>=new Array(tasks.length);let cursor=0;
 async function worker(){
  for(;;){
   const index=cursor++;if(index>=tasks.length)return;
   const {city,modality}=tasks[index],started=Date.now(),source="PNCP-"+city.uf+"-"+city.ibge+"-modalidade-"+modality;
   const items:PncpTender[]=[];let pagesRead=0,attempts=0,error:string|undefined;
   for(let page=1;page<=5;page++){
    try{
     if(Date.now()>deadline-7500)throw new Error("Limite de tempo; consulta parcial.");
     attempts++;
     const response=await fetcher("https://pncp.gov.br/api/consulta/v1/contratacoes/proposta?"+pncpProposalQuery(end,city.uf,modality,page,city.ibge),{headers:{Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(6500)});
     if(response.status===204){pagesRead++;break;}
     if(!response.ok)throw new Error("PNCP HTTP "+response.status);
     const payload=await response.json();
     if(!Array.isArray(payload?.data))throw new Error("Resposta PNCP sem lista válida.");
     pagesRead++;
     for(const raw of payload.data as PncpTender[]){
      if(String(raw.unidadeOrgao?.codigoIbge??"")!==city.ibge){error="Resposta fora do município solicitado; revise a fonte.";continue;}
      const closing=procurementDateIso(raw.dataEncerramentoProposta);
      if(!raw.numeroControlePNCP||!hvacRelevant(raw.objetoCompra||"")||!closing||Date.parse(closing)<=now.getTime()||Date.parse(closing)>Date.parse(end.slice(0,4)+"-"+end.slice(4,6)+"-"+end.slice(6)+"T23:59:59-03:00"))continue;
      items.push({...raw,dataEncerramentoProposta:closing,distanciaMirassol:city.distance,sourcePortal:raw.sourcePortal||"PNCP"});
     }
     const total=Number(payload.totalPaginas);
     if((payload.totalPaginas!=null&&Number.isFinite(total))?page>=total:payload.data.length<50)break;
     if(page===5)error="Limite de páginas; consulta parcial.";
    }catch(reason){error=reason instanceof Error?reason.message:"Falha de consulta.";break;}
   }
   results[index]={items,diagnostic:{source,status:error?"error":"ok",attempts,durationMs:Date.now()-started,count:items.length,pagesRead,error}};
  }
 }
 await Promise.all(Array.from({length:Math.min(6,tasks.length)},worker));
 const diagnostics=results.map(r=>r.diagnostic);
 const completeCities=batch.cities.filter(city=>REGIONAL_MODALITIES.every(modality=>diagnostics.some(d=>d.source==="PNCP-"+city.uf+"-"+city.ibge+"-modalidade-"+modality&&d.status==="ok"))).map(city=>city.ibge);
 return {data:[...new Map(results.flatMap(r=>r.items).map(item=>[item.numeroControlePNCP,item])).values()],diagnostics,failedSources:diagnostics.filter(d=>d.status==="error").map(d=>d.source),batch,completeCities};
}
