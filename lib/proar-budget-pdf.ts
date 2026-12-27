import {jsPDF} from "jspdf";
import type {BudgetLinkPayload} from "./budget-link";
import {reportCompanyProfile,type ReportCompanyProfile} from "./report-company-profile.ts";
type PublicQuote=Pick<BudgetLinkPayload,"companyName"|"companyCnpj"|"companyPhone"|"client"|"reference"|"validUntil"|"createdAt"|"total"|"discount"|"surcharge"|"otherCharges"|"paymentMethod"|"notes"|"items"|"version">;
const clean=(v:unknown)=>String(v??"").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g," ").trim();
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}).replace(/\u00a0/g," ");
const day=(v?:string)=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split("-").reverse().join("/"):"";
/** Bound dimensions before jsPDF parses/decompresses a registered logo. */
export function boundedRaster(logo:string){
 const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(logo);
 if(!m||logo.length>2_666_720)return false;
 const b=Buffer.from(m[2],"base64"),fit=(w:number,h:number)=>w>0&&h>0&&w<=4096&&h<=4096;
 if(b.length<24||b.length>2_000_000)return false;
 if(m[1]==="png")return b.toString("ascii",12,16)==="IHDR"&&fit(b.readUInt32BE(16),b.readUInt32BE(20));
 if(m[1]==="jpeg"){
  if(b[0]!==255||b[1]!==216)return false;
  for(let i=2;i+4<b.length;){if(b[i++]!==255)return false;while(b[i]===255)i++;const marker=b[i++];if(marker===217||marker===218)return false;if(i+2>b.length)return false;const size=b.readUInt16BE(i);if(size<2||i+size>b.length)return false;
   if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))return size>=7&&fit(b.readUInt16BE(i+5),b.readUInt16BE(i+3));i+=size;
  }return false;
 }
 if(b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,12)!=="WEBP")return false;
 const type=b.toString("ascii",12,16);
 if(type==="VP8X"&&b.length>=30)return fit(1+b.readUIntLE(24,3),1+b.readUIntLE(27,3));
 if(type==="VP8 "&&b.length>=30&&b[23]===157&&b[24]===1&&b[25]===42)return fit(b.readUInt16LE(26)&16383,b.readUInt16LE(28)&16383);
 if(type==="VP8L"&&b.length>=25&&b[20]===47){const bits=b.readUInt32LE(21);return fit((bits&16383)+1,((bits>>>14)&16383)+1);}
 return false;
}
/** Compact A4 with company registration profile, repeated table header
 * and bounded page breaks. No ERP-private cost rows, tokens or IDs are used. */
export function createBudgetPdf(quote:PublicQuote,company:ReportCompanyProfile={}){
 if(!quote.items.length||quote.items.length>200||!Number.isFinite(quote.total)||quote.total<=0||quote.total>1e10||quote.items.some(i=>![i.quantity,i.unitValue,i.total].every(v=>Number.isFinite(v)&&v>=0&&v<=1e10)))throw Error("Valores fora do limite de visualização do documento.");
 const doc=new jsPDF({unit:"mm",format:"a4",compress:false});
 doc.setProperties({title:"Orçamento comercial",author:clean(quote.companyName),subject:"Proposta comercial"});
 const brand=reportCompanyProfile({name:quote.companyName,cnpj:quote.companyCnpj,phone:quote.companyPhone,...company}),navy:[number,number,number]=[17,40,70],blue:[number,number,number]=[38,176,218];
 let y=0;
 const wrap=(v:unknown,width:number):string[]=>doc.splitTextToSize(clean(v),width) as string[];
 const text=(v:unknown,x:number,at:number,opts?:{align:"right"|"center"|"left"})=>doc.text(clean(v),x,at,opts);
 const header=()=>{
  doc.setFillColor(...blue);doc.rect(13,12,184,1.3,"F");
  doc.setTextColor(...navy);doc.setFont("helvetica","bold");doc.setFontSize(16);
  let logo=false;
  try{if(boundedRaster(brand.logo)){
   const info=doc.getImageProperties(brand.logo);if(info.width>0&&info.height>0&&info.width<=4096&&info.height<=4096){const scale=Math.min(32/info.width,23/info.height);doc.addImage(brand.logo,info.fileType,13,17,info.width*scale,info.height*scale);logo=true;}
  }}catch{/* A malformed/unrenderable registered logo must not corrupt the PDF. */}
  if(!logo)text(brand.initials,13,25);
  doc.setFontSize(11);const name=wrap(brand.name,139);doc.text(name,49,19);let at=19+name.length*4;
  doc.setFont("helvetica","normal");doc.setFontSize(8);
  for(const item of [brand.registrations,brand.address,brand.contacts])if(item){const lines=wrap(item,139);doc.text(lines,49,at);at+=lines.length*3.6;}
  y=Math.max(42,at+4);
  doc.setDrawColor(...navy);doc.line(13,y,197,y);y+=8;
  doc.setFont("helvetica","bold");doc.setFontSize(15);text("ORÇAMENTO COMERCIAL",13,y);y+=7;
  doc.setFont("helvetica","normal");doc.setFontSize(9);const client=wrap("Cliente: "+quote.client,184);doc.text(client,13,y);y+=client.length*4;
  if(quote.reference){const lines=wrap("Referência: "+quote.reference,184);doc.text(lines,13,y);y+=lines.length*4;}
  if(day(quote.createdAt)||day(quote.validUntil)){text([day(quote.createdAt)&&"Emissão: "+day(quote.createdAt),day(quote.validUntil)&&"Validade: "+day(quote.validUntil)].filter(Boolean).join("   |   "),13,y);y+=5;}
  doc.setFontSize(8);text("Versão: "+quote.version,13,y);y+=7;
 };
 const tableHeader=()=>{doc.setFillColor(...navy);doc.rect(13,y,184,7,"F");doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(9);text("Descrição",15,y+4.8);text("Qtd.",130,y+4.8,{align:"right"});text("Valor unit.",164,y+4.8,{align:"right"});text("Total",195,y+4.8,{align:"right"});y+=11;doc.setTextColor(...navy);doc.setFont("helvetica","normal");};
 const nextPage=(table:boolean)=>{doc.addPage();header();if(table)tableHeader();};
 header();tableHeader();
 for(const [index,item] of quote.items.entries()){
  const lines=wrap(item.description,106),height=Math.max(8,lines.length*4+4);
  if(y+height>274)nextPage(true);
  if(index%2===0){doc.setFillColor(242,247,251);doc.rect(13,y-3.5,184,height,"F");}
  doc.setTextColor(...navy);doc.setFont("helvetica","normal");doc.setFontSize(9);
  doc.text(lines,15,y+1);text(item.quantity.toLocaleString("pt-BR"),130,y+1,{align:"right"});text(money(item.unitValue),164,y+1,{align:"right"});text(money(item.total),195,y+1,{align:"right"});
  y+=height;
 }
 if(y+32>274)nextPage(false);
 doc.setFontSize(9);
 for(const [label,value] of [["Desconto",quote.discount],["Acréscimo",quote.surcharge],["Outros ajustes da proposta",quote.otherCharges]] as const)if(value){text(label,13,y);text(money(value),195,y,{align:"right"});y+=5;}
 doc.setFillColor(...navy);doc.rect(13,y,184,10,"F");doc.setTextColor(255,255,255);doc.setFont("helvetica","bold");doc.setFontSize(12);text("TOTAL",15,y+6.5);text(money(quote.total),195,y+6.5,{align:"right"});y+=17;
 doc.setTextColor(...navy);doc.setFont("helvetica","normal");doc.setFontSize(9);
 for(const item of [quote.paymentMethod?"Pagamento: "+quote.paymentMethod:"",quote.notes?"Observações: "+quote.notes:""])if(item){for(const line of wrap(item,184)){if(y+5>274)nextPage(false);text(line,13,y);y+=4.5;}y+=3;}
 const pages=doc.getNumberOfPages();
 for(let i=1;i<=pages;i++){doc.setPage(i);doc.setDrawColor(...blue);doc.line(13,282,197,282);doc.setFontSize(8);doc.setTextColor(...navy);text("Documento comercial gerado pelo ProAR",13,287);text("Página "+i+" de "+pages,197,287,{align:"right"});}
 return {bytes:doc.output("arraybuffer"),pages};
}
