import {documentStatus,type BiddingDocument} from "../bidding-documents.ts";
export const DOSSIER_MAX_BYTES=50*1024*1024;
export const DOSSIER_MAX_FILES=100;
type RequirementLink={documentId:string;description:string;category:string};
export function dossierIds(requirements:RequirementLink[],financialIds:string[]=[]){
 if(!requirements.length||requirements.some(req=>!req.documentId))throw new Error("Há exigências sem evidência vinculada.");
 const ids=[...new Set([...requirements.map(req=>req.documentId),...financialIds])];
 if(ids.length>DOSSIER_MAX_FILES||ids.some(id=>typeof id!=="string"||!id.trim()))throw new Error("Quantidade ou identificação de arquivos inválida.");
 return ids;
}
export function dossierManifest(ids:string[],docs:BiddingDocument[],company:string,tenderId:string,today?:string){
 const files=ids.map((id,index)=>{
  const doc=docs.find(d=>d.id===id);
  if(!doc||doc.companyId!==company||doc.tenderId&&doc.tenderId!==tenderId||documentStatus(doc,today)!=="Aprovado"||!doc.sha256||!/^[a-f0-9]{64}$/i.test(doc.sha256)||(!doc.validUntil&&!doc.noExpiry)||!Number.isSafeInteger(doc.size)||doc.size<=0||doc.size>10*1024*1024)throw new Error("Documento ausente, vencido, não aprovado ou vinculado a outro edital.");
  const extension=doc.mime==="application/pdf"?"pdf":doc.mime==="image/png"?"png":doc.mime==="image/jpeg"?"jpg":"";
  if(!extension)throw new Error("Formato de documento não permitido.");
  const safe=doc.name.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"-").slice(0,90)||"documento";
  return {id:doc.id,filename:String(index+1).padStart(3,"0")+"-"+safe+"."+extension,size:doc.size,sha256:doc.sha256.toLowerCase(),revision:doc._revision};
 });
 const total=files.reduce((sum,file)=>sum+file.size,0);
 if(total>DOSSIER_MAX_BYTES)throw new Error("O dossiê excede 50 MB. Baixe os arquivos individualmente.");
 return {files,total};
}
