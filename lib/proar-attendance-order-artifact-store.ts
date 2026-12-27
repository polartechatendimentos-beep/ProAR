import {get} from "@vercel/blob";
import {createHash} from "node:crypto";
import type {FieldOrderReceipt} from "./mobile-order-records";
import {ORDER_MEDIA_URL,orderMediaPath,orderMediaMime} from "./order-media-store.ts";
import {boundedRaster} from "./proar-budget-pdf.ts";
import {buildServiceOrderReceiptPdf} from "./service-order-receipt-pdf.ts";
const limit=260000;
async function readPhoto(companyId:string,src:string){
 if(src.startsWith("data:"))return src.length<=350000&&boundedRaster(src)?src:null;
 const match=ORDER_MEDIA_URL.exec(src);if(!match)return null;
 const result=await get(orderMediaPath(companyId,match[1],match[2]),{access:"private"}).catch(()=>null);
 if(!result||result.statusCode!==200||!result.stream)return null;
 const reader=result.stream.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();return null;}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=Buffer.concat(chunks);
 if(createHash("sha256").update(bytes).digest("hex")!==match[1])return null;
 const image="data:"+orderMediaMime(match[2])+";base64,"+bytes.toString("base64");
 return boundedRaster(image)?image:null;
}
/** Same native receipt renderer. No arbitrary remote URL. If full evidence
 * cannot fit the document, fail closed rather than export an incomplete report. */
export async function renderAttendanceOrderReceipt(receipt:FieldOrderReceipt,companyId:string,includePhotos:boolean,load=readPhoto){
 const clean=structuredClone(receipt);
 if(clean.company?.logo&&!boundedRaster(clean.company.logo))clean.company.logo="";
 for(const s of [clean.signatures.client,clean.signatures.technician])if(s.image&&!boundedRaster(s.image))throw Error("Assinatura não renderizável. Confira relatório original.");
 if(includePhotos){
  if(clean.photos.length>30)throw Error("Relatório completo excede o limite; use o relatório original da OS.");
  let total=0;
  for(const p of clean.photos){const image=await load(companyId,p.src);if(!image||!boundedRaster(image)||image.length>350000)throw Error("Há foto indisponível ou muito grande. Abra a OS para gerar o relatório completo ou escolha a versão sem fotos.");total+=image.length;if(total>4800000)throw Error("Relatório excede 4 MB. Abra a OS para gerar o relatório completo ou escolha a versão sem fotos.");p.src=image;}
 }else clean.photos=[];
 const pdf=buildServiceOrderReceiptPdf(clean,clean.photos.map(p=>p.id),includePhotos?undefined:"Versão sem evidências fotográficas. O relatório completo, quando disponível, permanece na OS.");
 const bytes=new Uint8Array(pdf.output("arraybuffer"));
 if(!bytes.length||bytes.length>4_000_000)throw Error("PDF excede 4 MB. Selecione a opção sem fotos ou consulte a OS.");
 return bytes;
}
