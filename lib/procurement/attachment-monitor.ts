import {procurementDateIso} from "./search-relevance.ts";
export type AttachmentMetadata={id:number;title:string;kind:string;publishedAt:string;updatedAt:string;hash:string};
export type AttachmentEvent={at:string;id:number;title:string;kind:"novo"|"metadados alterados"|"não listado novamente";detail:string};
export type AttachmentMonitor={attachmentSnapshot?:AttachmentMetadata[];attachmentHistory?:AttachmentEvent[];attachmentCheckedAt?:string;attachmentAttemptAt?:string;attachmentError?:string;attachmentMissing?:number[]};
type TenderRef=AttachmentMonitor&{numeroControlePNCP?:string;dataEncerramentoProposta?:string};
const str=(v:unknown,max=250)=>typeof v==="string"?v.trim().slice(0,max):"";
export function normalizeAttachmentList(payload:unknown):AttachmentMetadata[]{
 const data=Array.isArray(payload)?payload:payload&&typeof payload==="object"&&(Array.isArray((payload as {data?:unknown}).data))?(payload as {data:unknown[]}).data:null;
 if(!data||data.length>100)throw new Error("Lista de anexos incompleta, inválida ou acima do limite de 100.");
 const ids=new Set<number>();
 return data.map(value=>{
  if(!value||typeof value!=="object")throw new Error("Anexo sem metadados válidos.");
  const row=value as Record<string,unknown>,id=Number(row.sequencialDocumento);
  if(!Number.isSafeInteger(id)||id<=0||ids.has(id))throw new Error("Identificação de anexo inválida ou duplicada.");
  ids.add(id);
  const title=str(row.titulo)||str(row.tipoDocumentoNome);
  if(!title)throw new Error("Anexo sem título ou tipo.");
  return {id,title,kind:str(row.tipoDocumentoNome)||str(row.tipoDocumentoId),publishedAt:procurementDateIso(str(row.dataPublicacaoPncp))||"",updatedAt:procurementDateIso(str(row.dataAtualizacao))||"",hash:str(row.hash,128)};
 }).sort((a,b)=>a.id-b.id);
}
export function compareAttachments(previous:AttachmentMonitor,next:AttachmentMetadata[],at:string):AttachmentMonitor{
 const initial=previous.attachmentSnapshot===undefined;
 const old=new Map((previous.attachmentSnapshot||[]).map(doc=>[doc.id,doc]));
 const incoming=new Map(next.map(doc=>[doc.id,doc]));
 const events:AttachmentEvent[]=[];
 const missing:number[]=[];
 for(const doc of next){
  const before=old.get(doc.id);
  if(!before&&!initial)events.push({at,id:doc.id,title:doc.title,kind:"novo",detail:"Novo identificador retornado pela lista oficial."});
  else if(before&&JSON.stringify(before)!==JSON.stringify(doc))events.push({at,id:doc.id,title:doc.title,kind:"metadados alterados",detail:"Título, tipo, data ou hash informado pela origem mudou; confira o arquivo original."});
 }
 // Preserve the previous entry for one missing response; a second omission is not proof of deletion.
 for(const doc of old.values())if(!incoming.has(doc.id)){
  if(previous.attachmentMissing?.includes(doc.id))events.push({at,id:doc.id,title:doc.title,kind:"não listado novamente",detail:"Ausente em duas consultas válidas consecutivas; não confirma exclusão ou cancelamento."});
  else{missing.push(doc.id);incoming.set(doc.id,doc);}
 }
 const snapshot=[...incoming.values()].sort((a,b)=>a.id-b.id);
 if(snapshot.length>100)throw new Error("Histórico de anexos acima do limite; confira manualmente.");
 return {attachmentSnapshot:snapshot,attachmentMissing:missing,attachmentCheckedAt:at,attachmentAttemptAt:at,attachmentError:undefined,attachmentHistory:[...events,...(previous.attachmentHistory||[])].slice(0,30)};
}
export function selectAttachmentChecks<T extends TenderRef>(items:T[],now=Date.now(),limit=3){
 return items.filter(item=>/^\d{14}-1-\d{1,12}\/\d{4}$/.test(item.numeroControlePNCP||"")&&(!item.dataEncerramentoProposta||Date.parse(procurementDateIso(item.dataEncerramentoProposta)||"")>now-7*86400000)).sort((a,b)=>(a.attachmentAttemptAt||"").localeCompare(b.attachmentAttemptAt||"")).slice(0,limit);
}
export async function checkAttachmentList<T extends TenderRef>(item:T,now=new Date(),fetcher:typeof fetch=fetch){
 const at=now.toISOString(),match=item.numeroControlePNCP?.match(/^(\d{14})-1-(\d{1,12})\/(\d{4})$/);
 const failed=(error:string)=>({key:item.numeroControlePNCP,ok:false,metadata:{attachmentAttemptAt:at,attachmentError:error} as AttachmentMonitor});
 if(!match)return failed("Identificador inválido.");
 try{
  const [,cnpj,sequence,year]=match;
  const response=await fetcher("https://pncp.gov.br/api/pncp/v1/orgaos/"+cnpj+"/compras/"+Number(year)+"/"+Number(sequence)+"/arquivos",{headers:{Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(6500)});
  if(!response.ok)return failed("PNCP HTTP "+response.status+"; histórico preservado.");
  const payload=await response.json();
  return {key:item.numeroControlePNCP,ok:true,metadata:compareAttachments(item,normalizeAttachmentList(payload),at)};
 }catch(error){return failed(error instanceof Error?error.message:"Lista oficial indisponível.");}
}
