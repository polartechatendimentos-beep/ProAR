import {jsPDF} from "jspdf";
export type CommercialProposalItem={lot:string;code:string;description:string;unit:string;quantity:number;unitPrice:number;total:number};
export type CommercialProposal={company:string;cnpj:string;address?:string;email?:string;agency:string;process:string;object:string;scope:string;discount:string;validity:string;conditions:string;items:CommercialProposalItem[]};
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
/** Generates a reviewable commercial draft, containing no internal pricing data. */
export function proposalPdf(data:CommercialProposal){
 if(!data.company.trim()||!data.agency.trim()||!data.process.trim()||!data.validity.trim()||!/^\d{14}$/.test(data.cnpj.replace(/\D/g,""))||!data.items.length)throw new Error("Preencha os dados comerciais e os itens.");
 for(const item of data.items)if(!item.code.trim()||!item.unit.trim()||!item.description.trim()||!Number.isFinite(item.quantity)||item.quantity<=0||!Number.isFinite(item.unitPrice)||item.unitPrice<=0||!Number.isSafeInteger(Math.round(item.total*100))||Math.abs(item.total-Math.round(item.quantity*item.unitPrice*100)/100)>0.001)throw new Error("Revise os dados e totais dos itens.");
 const cents=data.items.reduce((sum,item)=>sum+Math.round(item.total*100),0);
 if(!Number.isSafeInteger(cents))throw new Error("Total fora da precisão monetária.");
 const pdf=new jsPDF({orientation:"portrait",unit:"mm",format:"a4",compress:true});
 const left=15,width=180,bottom=274;let y=0;
 const clean=(text:string)=>String(text??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g," ").slice(0,12000);
 const wrap=(text:string,w=width)=>pdf.splitTextToSize(clean(text),w) as string[];
 const header=()=>{
   pdf.setFillColor(12,50,67);pdf.rect(0,0,210,23,"F");pdf.setTextColor(255,255,255);pdf.setFont("helvetica","bold");pdf.setFontSize(15);pdf.text("PROPOSTA COMERCIAL READEQUADA",left,10);
   pdf.setFont("helvetica","normal");pdf.setFontSize(9);pdf.text("MINUTA PARA REVISÃO • NÃO ASSINADA",left,17);
   pdf.setTextColor(28,47,57);y=30;
 };
 const next=()=>{pdf.addPage();header();};
 const line=(text:string,bold=false,size=10)=>{
   pdf.setFont("helvetica",bold?"bold":"normal");pdf.setFontSize(size);
   for(const part of wrap(text)){if(y+5>bottom){next();pdf.setFont("helvetica",bold?"bold":"normal");pdf.setFontSize(size);}pdf.text(part,left,y);y+=5;}
 };
 const tableHead=()=>{
   if(y+12>bottom)next();
   pdf.setFillColor(12,83,104);pdf.rect(left,y,width,9,"F");pdf.setTextColor(255,255,255);pdf.setFont("helvetica","bold");pdf.setFontSize(8);
   pdf.text("LOTE / ITEM • DESCRIÇÃO",left+2,y+5.8);pdf.text("QTD / UN",132,y+5.8,{align:"right"});pdf.text("UNITÁRIO",161,y+5.8,{align:"right"});pdf.text("TOTAL",193,y+5.8,{align:"right"});
   y+=12;pdf.setTextColor(28,47,57);
 };
 header();
 line(data.company,true,12);line("CNPJ: "+data.cnpj);if(data.address)line(data.address);if(data.email)line(data.email);y+=3;
 line("Órgão: "+data.agency,true);line("Processo: "+data.process);line("Objeto: "+data.object);line("Escopo: "+data.scope);line("Desconto sobre preços-base conferidos: "+data.discount+"%");line("Arredondamento unitário para baixo ao centavo.");y+=3;tableHead();
 for(const item of data.items){
   pdf.setFontSize(9);pdf.setFont("helvetica","normal");
   const description=wrap([item.lot&&"Lote "+item.lot,"Item "+item.code,item.description].filter(Boolean).join(" • "),87);
   const qty=wrap(item.quantity.toLocaleString("pt-BR")+" "+item.unit,25);
   const unit=wrap(money(item.unitPrice),26),total=wrap(money(item.total),30);
   const n=Math.max(description.length,qty.length,unit.length,total.length);
   for(let start=0;start<n;){
     if(y+8>bottom){next();tableHead();}
     pdf.setFont("helvetica","normal");pdf.setFontSize(9);
     const count=Math.min(n-start,Math.max(1,Math.floor((bottom-y-3)/4.4)));
     const columns=[{lines:description,x:left+2,align:"left" as const},{lines:qty,x:132,align:"right" as const},{lines:unit,x:161,align:"right" as const},{lines:total,x:193,align:"right" as const}];
     columns.forEach(col=>col.lines.slice(start,start+count).forEach((text,i)=>pdf.text(text,col.x,y+i*4.4,{align:col.align})));
     y+=count*4.4+3;start+=count;pdf.setDrawColor(210,221,226);pdf.line(left,y-2,left+width,y-2);
     if(start<n){next();tableHead();}
   }
 }
 y+=5;line("VALOR TOTAL: "+money(cents/100),true,13);y+=4;
 line("Validade: "+data.validity);line("Condições: "+data.conditions);y+=5;
 line("Local e data: ___________________________________");y+=5;
 line("Representante legal / assinatura: _________________________________");line("Minuta sujeita à conferência e às exigências do edital.");
 for(let page=1;page<=pdf.getNumberOfPages();page++){pdf.setPage(page);pdf.setFont("helvetica","normal");pdf.setFontSize(8);pdf.setTextColor(82,104,116);pdf.text("ProAR • Documento de revisão",left,287);pdf.text(page+" / "+pdf.getNumberOfPages(),195,287,{align:"right"});}
 return pdf;
}
