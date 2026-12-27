import { jsPDF } from "jspdf";
import type {FieldOrderReceipt} from "./mobile-order-records";
import {drawCompanyReportHeader, finishCompanyReportPdf, reportColors} from "./company-report-pdf.ts";
import {safeSignatureImage} from "./service-order-signatures.ts";
const navy:[number,number,number]=[17,43,70],blue:[number,number,number]=[22,116,189],muted:[number,number,number]=[76,96,116];
export function buildServiceOrderReceiptPdf(receipt:FieldOrderReceipt,selectedPhotos:string[]=[],documentNote?:string) {
  const pdf=new jsPDF({unit:"mm",format:"a4",compress:true}),margin=10,width=190,bottom=277;
  let y=16;
  const clean=(value:unknown)=>String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"");
  const date=(value:string)=>{const parsed=new Date(value);return Number.isFinite(parsed.getTime())?parsed.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):value||"Não informado";};
  function header(continued=false){
    y=drawCompanyReportHeader(pdf,receipt.company,"Ordem de serviço",receipt.id,continued?"Continuação":receipt.status);
  }
  function room(height:number){if(y+height>bottom){pdf.addPage();header(true);}}
  function paragraph(value:string,size=10){pdf.setFont("helvetica","normal");pdf.setFontSize(size);pdf.setTextColor(...navy);const lines=pdf.splitTextToSize(clean(value||"Não informado"),width) as string[];for(const line of lines){room(5);pdf.setFont("helvetica","normal");pdf.setFontSize(size);pdf.setTextColor(...navy);pdf.text(line,margin,y);y+=5;}y+=3;}
  function section(title:string,color:readonly [number,number,number]=reportColors.blue){
    room(19);pdf.setFillColor(...color);pdf.roundedRect(margin,y-4,1.3,5,0.4,0.4,"F");
    pdf.setTextColor(...navy);pdf.setFont("helvetica","bold");pdf.setFontSize(9);
    pdf.text(title,margin+4,y);y+=4;
  }
  function detail(title:string,value:string,color:readonly [number,number,number]){
    const content=clean(value).trim(), pad=4,lineHeight=4.4;
    pdf.setFont("helvetica",content?"normal":"italic");pdf.setFontSize(10);
    const lines=pdf.splitTextToSize(content||"Não informado",width-2*pad) as string[];
    let index=0;
    while(index<lines.length){
      section(index===0?title:title+" (CONTINUAÇÃO)",color);
      const visible=Math.max(1,Math.floor((bottom-y-2*pad)/lineHeight));
      const count=Math.min(visible,lines.length-index), height=2*pad+count*lineHeight;
      pdf.setFillColor(...reportColors.pale);pdf.setDrawColor(...reportColors.border);
      if(!content)pdf.setLineDashPattern([1.4,1],0);
      pdf.roundedRect(margin,y,width,height,2,2,content?"S":"FD");pdf.setLineDashPattern([],0);
      pdf.setFont("helvetica",content?"normal":"italic");pdf.setFontSize(10);pdf.setTextColor(...(content?navy:muted));
      lines.slice(index,index+count).forEach((line, offset)=>pdf.text(line,margin+pad,y+pad+3+offset*lineHeight));
      index+=count;y+=height+8;
      if(index<lines.length){pdf.addPage();header(true);}
    }
  }
  function summary(){
    const gap=5,w=(width-gap)/2,pad=4;
    const schedule=receipt.scheduledDate.replace(/^(\d{4})-(\d{2})-(\d{2})/, "$3/$2/$1");
    const cards=[
      {title:"DADOS DO CLIENTE E LOCAL",fields:[
        ["Cliente",receipt.client],["Unidade / local",receipt.unit],...(receipt.contactPhone?[["Telefone",receipt.contactPhone]]:[]),["Endereço",receipt.address]
      ]},
      {title:"DADOS DO ATENDIMENTO",fields:[
        ["Técnico responsável",receipt.technician],["Agendamento",schedule],["Situação",receipt.status],
        ...(receipt.completedAt?[["Conclusão",date(receipt.completedAt)]]:[])
      ]}
    ].map(card=>({...card,fields:card.fields.map(([label,value])=>{
      pdf.setFont("helvetica","normal");pdf.setFontSize(9);
      return {label,lines:pdf.splitTextToSize(clean(value||"Não informado"),w-2*pad) as string[]};
    })}));
    const h=Math.max(...cards.map(card=>14+card.fields.reduce((sum,field)=>sum+7+4.2*(field.lines.length-1),0)));
    room(h+8);
    cards.forEach((card,index)=>{
      const x=margin+index*(w+gap);let top=y+7;
      pdf.setFillColor(...reportColors.pale);pdf.setDrawColor(...reportColors.border);pdf.roundedRect(x,y,w,h,2,2,"FD");
      pdf.setFont("helvetica","bold");pdf.setFontSize(8);pdf.setTextColor(...blue);pdf.text(card.title,x+pad,top);top+=6;
      for(const {label,lines} of card.fields){
        pdf.setFont("helvetica","bold");pdf.setFontSize(7);pdf.setTextColor(...muted);pdf.text(label.toLocaleUpperCase("pt-BR"),x+pad,top);
        pdf.setFont("helvetica","normal");pdf.setFontSize(9);pdf.setTextColor(...navy);
        lines.forEach((line,offset)=>pdf.text(line,x+pad,top+3.8+offset*4.2));top+=7+4.2*(lines.length-1);
      }
    });
    y+=h+8;
  }
  function image(source:string,x:number,top:number,maxWidth:number,maxHeight:number):boolean {if(!safeSignatureImage(source))return false;try{const properties=pdf.getImageProperties(source),scale=Math.min(maxWidth/properties.width,maxHeight/properties.height);pdf.addImage(source,properties.fileType,x+(maxWidth-properties.width*scale)/2,top+(maxHeight-properties.height*scale)/2,properties.width*scale,properties.height*scale,undefined,"FAST");return true;}catch{return false;}}
  header();
  summary();
  detail("SERVIÇO SOLICITADO",receipt.service,reportColors.blue);
  detail("DIAGNÓSTICO TÉCNICO",receipt.diagnosis,[184,115,16]);
  detail("SERVIÇO EXECUTADO",receipt.report,[18,129,89]);
  if(documentNote)paragraph(documentNote,8);
  room(71);section("ASSINATURAS DO ATENDIMENTO",reportColors.navy);
  const top=y,boxWidth=92,boxHeight=49;
  for(const [index,entry] of [receipt.signatures.client,receipt.signatures.technician].entries()){
    const x=margin+index*98;pdf.setDrawColor(191,207,222);pdf.roundedRect(x,top,boxWidth,boxHeight,2,2);
    const valid=image(entry.image,x+3,top+3,boxWidth-6,19);
    if(!valid){pdf.setTextColor(...muted);pdf.setFontSize(8);pdf.setFont("helvetica","normal");pdf.text("Assinatura não registrada",x+5,top+17);}
    pdf.setDrawColor(150,170,190);pdf.line(x+5,top+24,x+boxWidth-5,top+24);pdf.setTextColor(...navy);pdf.setFont("helvetica","bold");pdf.setFontSize(8);pdf.text(index===0?"CLIENTE / RESPONSÁVEL":"TÉCNICO RESPONSÁVEL",x+5,top+29);
    pdf.setFont("helvetica","normal");const names=pdf.splitTextToSize(clean(entry.name||"Nome não informado"),boxWidth-10) as string[];pdf.text(names.slice(0,3),x+5,top+34);pdf.setFontSize(7);pdf.setTextColor(...muted);if(entry.at)pdf.text(date(entry.at),x+5,top+46);
  }
  y=top+55;
  if(receipt.signatures.technician.source==="employee-default")paragraph("Técnico: assinatura padrão cadastrada, aplicada automaticamente no fechamento da OS.",8);
  paragraph("As assinaturas e os nomes correspondem aos registros deste atendimento.",8);
  const photos=receipt.photos.filter(photo=>selectedPhotos.includes(photo.id));
  const drawPhoto=(photo:typeof photos[number])=>{
    room(111);section("EVIDÊNCIA FOTOGRÁFICA");
    pdf.setFont("helvetica","bold");pdf.setFontSize(9);pdf.setTextColor(...blue);
    const label=pdf.splitTextToSize(clean(photo.label),width) as string[];pdf.text(label.slice(0,2),margin,y+3);y+=10;
    if(!image(photo.src,margin,y,width,90)){
      pdf.setFont("helvetica","normal");pdf.setFontSize(9);pdf.setTextColor(...muted);pdf.text("Imagem indisponível no registro.",margin,y+8);
    }
    y+=95;
  };
  for(const asset of receipt.equipmentWork??[]){
    detail("CHECKLIST DO EQUIPAMENTO", [asset.title,...asset.results].join("\n"),[18,129,89]);
    for(const photo of photos.filter(photo=>asset.photoIds.includes(photo.id)))drawPhoto(photo);
  }
  const groupedIds=new Set((receipt.equipmentWork??[]).flatMap(asset=>asset.photoIds));
  for(const photo of photos.filter(photo=>!groupedIds.has(photo.id)))drawPhoto(photo);
  finishCompanyReportPdf(pdf,receipt.completedAt?"ProAR | Comprovante de atendimento — não substitui documento fiscal.":"ProAR | Relatório da ordem de serviço — não substitui documento fiscal.");
  pdf.setProperties({title:`Ordem de serviço ${receipt.id}`,subject:"Relatório técnico e comprovante de atendimento",author:receipt.company?.legalName||receipt.company?.name||"ProAR",creator:"ProAR"});
  return pdf;
}
