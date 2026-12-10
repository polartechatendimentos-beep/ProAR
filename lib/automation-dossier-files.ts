import {createHash} from "node:crypto";
import {get,put} from "@vercel/blob";
import {DOCUMENT_LIMIT,fileSignatureMatches} from "./bidding-documents";
import {parseProcurementId} from "./automation-dossier";
export function officialPdfUrl(cnpj:string,year:number,sequence:number,document:number){
 const id=parseProcurementId({cnpj,year,sequence});
 if(!Number.isInteger(document)||document<1||document>2147483647)throw Error("Anexo inválido.");
 return "https://pncp.gov.br/api/pncp/v1/orgaos/"+id.cnpj+"/compras/"+id.year+"/"+id.sequence+"/arquivos/"+document;
}
export function dossierPath(company:string,version:string,seq:number,hash:string){
 if(!/^[0-9a-f-]{36}$/i.test(version)||!Number.isInteger(seq)||seq<1||!/^[a-f0-9]{64}$/.test(hash))throw Error("Identificação inválida.");
 return "proar-private/dossiers/"+createHash("sha256").update(company).digest("hex")+"/"+version+"/"+seq+"/"+hash+".pdf";
}
export async function readPdf(stream:ReadableStream<Uint8Array>){
 const reader=stream.getReader(),parts:Uint8Array[]=[];let size=0;
 try{for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>DOCUMENT_LIMIT)throw Error("Arquivo excede 10 MB.");parts.push(r.value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=Buffer.concat(parts);
 if(!fileSignatureMatches(bytes,"application/pdf"))throw Error("O anexo retornado não é um PDF reconhecido.");
 return {bytes,size,sha256:createHash("sha256").update(bytes).digest("hex")};
}
export async function fetchOfficialPdf(cnpj:string,year:number,seq:number,doc:number){
 const response=await fetch(officialPdfUrl(cnpj,year,seq,doc),{headers:{Accept:"application/pdf, application/octet-stream"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
 if(!response.ok||!response.body||Number(response.headers.get("content-length")||0)>DOCUMENT_LIMIT)throw Error("Anexo oficial indisponível ou acima do limite.");
 return readPdf(response.body);
}
export async function saveOfficialPdf(pathname:string,file:Awaited<ReturnType<typeof readPdf>>){
 try{await put(pathname,file.bytes,{access:"private",contentType:"application/pdf",addRandomSuffix:false,allowOverwrite:false});}catch{/* A concurrent or previous upload may already exist. Verify actual bytes below. */}
 const stored=await get(pathname,{access:"private",useCache:false});
 if(!stored||stored.statusCode!==200)throw Error("Armazenamento privado indisponível.");
 const checked=await readPdf(stored.stream);
 if(checked.sha256!==file.sha256||checked.size!==file.size)throw Error("Integridade do arquivo não confirmada.");
}
