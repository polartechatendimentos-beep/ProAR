export function parseProcurementId(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Identificação inválida.");
 const v=value as Record<string,unknown>,cnpj=typeof v.cnpj==="string"?v.cnpj.trim():"",year=v.year,sequence=v.sequence;
 if(!/^\d{14}$/.test(cnpj)||typeof year!=="number"||!Number.isInteger(year)||year<2021||year>2100||typeof sequence!=="number"||!Number.isSafeInteger(sequence)||sequence<1||sequence>2147483647)throw Error("Informe CNPJ, ano e sequencial válidos.");
 return {cnpj,year,sequence};
}
export type ProcurementId=ReturnType<typeof parseProcurementId>;
const record=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const text=(x:unknown,max=500)=>typeof x==="string"?x.trim().slice(0,max):"";
export function normalizeDossier(id:ProcurementId,detail:unknown,files:unknown){
 const d=record(detail),org=record(d.orgaoEntidade),unit=record(d.unidadeOrgao);
 if(d.anoCompra!==id.year||d.sequencialCompra!==id.sequence||org.cnpj!==id.cnpj)throw Error("Identificação retornada pelo PNCP não corresponde à solicitação.");
 if(!text(d.objetoCompra,12000))throw Error("Objeto da contratação ausente.");
 const raw=Array.isArray(files)?files:Array.isArray(record(files).data)?record(files).data as unknown[]:null;
 if(raw===null)throw Error("Formato dos anexos não reconhecido.");
 const docs=new Map<number,{sequence:number;title:string;type:string;published:string;url:string}>();
 for(const item of raw.slice(0,100)){
  const f=record(item),n=Number(f.sequencialDocumento??f.numeroSequencialDocumento);
  if(!Number.isSafeInteger(n)||n<1||n>2147483647)continue;
  docs.set(n,{sequence:n,title:text(f.titulo??f.nomeArquivo,200)||"Documento "+n,type:text(f.tipoDocumentoNome,100),published:text(f.dataPublicacaoPncp,40),url:"https://pncp.gov.br/api/pncp/v1/orgaos/"+id.cnpj+"/compras/"+id.year+"/"+id.sequence+"/arquivos/"+n});
 }
 return {title:text(d.objetoCompra,12000),organization:text(org.razaoSocial,300),city:text(unit.municipioNome,100),uf:text(unit.ufSigla,2),modality:text(d.modalidadeNome,100),closing:text(d.dataEncerramentoProposta,40),estimatedValue:typeof d.valorTotalEstimado==="number"&&Number.isFinite(d.valorTotalEstimado)&&d.valorTotalEstimado>=0?d.valorTotalEstimado:null,officialUrl:"https://pncp.gov.br/app/editais/"+id.cnpj+"/"+id.year+"/"+id.sequence,documents:[...docs.values()].sort((a,b)=>a.sequence-b.sequence),sourceDocumentCount:raw.length,truncated:raw.length>100||docs.size!==raw.length};
}
async function boundedJson(url:string){
 const res=await fetch(url,{headers:{Accept:"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error("Fonte oficial indisponível.");
 const reader=res.body?.getReader();if(!reader)throw Error("Resposta vazia.");
 const chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const r=await reader.read();if(r.done)break;total+=r.value.length;if(total>2*1024*1024)throw Error("Resposta muito grande.");chunks.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
 return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}
export async function collectDossier(id:ProcurementId){
 const path="/orgaos/"+id.cnpj+"/compras/"+id.year+"/"+id.sequence;
 const [detail,files]=await Promise.all([boundedJson("https://pncp.gov.br/api/consulta/v1"+path),boundedJson("https://pncp.gov.br/api/pncp/v1"+path+"/arquivos")]);
 return normalizeDossier(id,detail,files);
}
