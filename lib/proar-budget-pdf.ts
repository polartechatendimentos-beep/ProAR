import {jsPDF} from "jspdf";
import type {BudgetLinkPayload} from "./budget-link";
import {reportCompanyProfile,type ReportCompanyProfile} from "./report-company-profile.ts";
type PublicQuote=Pick<BudgetLinkPayload,"companyName"|"companyCnpj"|"companyPhone"|"client"|"reference"|"validUntil"|"createdAt"|"total"|"discount"|"surcharge"|"otherCharges"|"paymentMethod"|"notes"|"items"|"version">;
const clean=(v:unknown)=>String(v??"").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g," ").trim();
const money=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"}).replace(/\u00a0/g," ");
const day=(v?:string)=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split("-").reverse().join("/"):"";
/** Compact A4 with company registration profile, repeated table header
 * and bounded page breaks. No ERP-private cost rows, tokens or IDs are used. */
export function createBudgetPdf(quote:PublicQuote,company:ReportCompanyProfile={}){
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
  try{if(/^data:image\/(?:png|jpeg|webp);base64,/.test(brand.logo)&&brand.logo.length<=2_666_720){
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
  if(quote.reference){let lines=wrap("Referência: "+quote.reference,184);doc.text(lines,13,y);y+=lines.length*4;}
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
