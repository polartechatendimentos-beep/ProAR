"use client";
import {useState} from "react";
import {buildProposalItems,csvCell,type ReviewPriceRow} from "@/lib/procurement/item-pricing";
type Item={lot:string;code:string;description:string;unit:string};
type Props={items:Item[];rows:ReviewPriceRow[];context?:{process?:string;agency?:string;object?:string};companyDefaults?:{name:string;cnpj:string;address?:string;email?:string}};
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const download=(content:string,name:string,type:string)=>{const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement("a");link.href=url;link.download=name;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);};
export function TenderLotProposal({items,rows,context,companyDefaults}:Props){
 const lots=Array.from(new Set(items.map(item=>item.lot)));
 const [lot,setLot]=useState("__all__"),[discount,setDiscount]=useState("0"),[company,setCompany]=useState(companyDefaults?.name||""),[cnpj,setCnpj]=useState(companyDefaults?.cnpj||""),[address,setAddress]=useState(companyDefaults?.address||""),[email,setEmail]=useState(companyDefaults?.email||""),[process,setProcess]=useState(context?.process||""),[agency,setAgency]=useState(context?.agency||""),[validity,setValidity]=useState(""),[condition,setCondition]=useState(""),[confirmedSignature,setConfirmedSignature]=useState(""),[error,setError]=useState("");
 let result:ReturnType<typeof buildProposalItems>|null=null;let calculationError="";
 try{result=buildProposalItems(items,rows,lot,discount);}catch(reason){calculationError=reason instanceof Error?reason.message:"Revise os dados.";}
 const total=result?.reduce((sum,item)=>sum+item.total,0)||0;
 const cost=result?.reduce((sum,item)=>sum+item.cost,0)||0;
 const signature=JSON.stringify([rows,lot,discount,company,cnpj,address,email,process,agency,validity,condition]);
 const [pdfBusy,setPdfBusy]=useState(false);
 const confirmed=confirmedSignature===signature;
 const reset=()=>{setConfirmedSignature("");setError("");};
 const ready=Boolean(result&&confirmed&&company.trim()&&cnpj.replace(/\D/g,"").length===14&&process.trim()&&agency.trim()&&validity.trim());
 async function generate(format:"txt"|"csv"|"pdf"|"xlsx"){
  if(!ready||!result){setError("Conclua a conferência dos dados comerciais e dos itens.");return;}
  if(format==="pdf"){setPdfBusy(true);setError("");try{const {proposalPdf}=await import("@/lib/procurement/proposal-pdf");const pdf=proposalPdf({company,cnpj,address,email,agency,process,object:context?.object||"Conforme instrumento convocatório",scope:lot==="__all__"?"Todos os itens selecionados no documento":lot||"Itens sem identificação de lote",discount,validity,conditions:condition||"Conforme edital, sujeito à conferência",items:result.map(({lot,code,description,unit,quantity,unitPrice,total})=>({lot,code,description,unit,quantity,unitPrice,total}))});pdf.save("minuta-proposta-readequada.pdf");}catch(reason){setError(reason instanceof Error?reason.message:"Falha ao gerar PDF.");}finally{setPdfBusy(false);}return;}
  const headers=["Lote","Item","Descrição","Unidade","Quantidade","Preço unitário readequado","Total"];
  const lines=result.map(item=>[item.lot,item.code,item.description,item.unit,item.quantity,item.unitPrice.toFixed(2).replace(".",","),item.total.toFixed(2).replace(".",",")]);
  if(format==="xlsx"){try{const {commercialXlsx}=await import("@/lib/procurement/commercial-xlsx");const bytes=commercialXlsx([["MINUTA COMERCIAL — REVISÃO"],["Empresa",company],["CNPJ",cnpj],["Órgão",agency],["Processo",process],["Validade",validity],["Condições",condition],headers,...result.map(item=>[item.lot,item.code,item.description,item.unit,item.quantity,item.unitPrice,item.total]),["","","TOTAL","","","",total]]);const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));const link=document.createElement("a");link.href=url;link.download="proposta-readequada-revisao.xlsx";link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(reason){setError(reason instanceof Error?reason.message:"Falha ao gerar Excel.");}return;}
  if(format==="csv"){download("\ufeff"+[headers,...lines,["","","TOTAL","","","",total.toFixed(2).replace(".",",")]].map(line=>line.map(csvCell).join(";")).join("\r\n"),"proposta-readequada-revisao.csv","text/csv;charset=utf-8");return;}
  const text=["MINUTA DE PROPOSTA READEQUADA — SUJEITA À REVISÃO",company,"CNPJ: "+cnpj,"Órgão: "+agency,"Processo: "+process,"Objeto: "+(context?.object||"Conforme instrumento convocatório"),"Escopo: "+(lot==="__all__"?"Todos os itens selecionados no documento":lot||"Itens sem identificação de lote"),"Desconto sobre os preços-base conferidos: "+discount+"%","Valores unitários arredondados para baixo ao centavo.",...result.map(item=>[item.lot&&"Lote "+item.lot,"Item "+item.code,item.description,item.quantity+" "+item.unit,money(item.unitPrice),money(item.total)].filter(Boolean).join(" | ")),"VALOR TOTAL: "+money(total),"Validade: "+validity,"Condições: "+(condition||"Conforme edital, sujeito à conferência"),"Local, data e assinatura: __________________","Documento de revisão. Não constitui envio ou assinatura de proposta."].join("\n\n");
  download(text,"minuta-proposta-readequada.txt","text/plain;charset=utf-8");
 }
 return <section className="panel" style={{padding:12,display:"grid",gap:12,minWidth:0}}>
 <h3>Readequação proporcional e proposta por lote</h3><small>Use somente quando o edital admitir esta metodologia. Confira a composição integral do lote e os valores exigidos pelo portal.</small>
 <label>Lote<select value={lot} onChange={e=>{setLot(e.target.value);reset();}}><option value="__all__">Todos os itens extraídos</option>{lots.map(value=><option key={value} value={value}>{value?"Lote "+value:"Sem lote identificado"}</option>)}</select></label>
 <label>Desconto sobre o preço-base (%)<input inputMode="decimal" value={discount} onChange={e=>{setDiscount(e.target.value);reset();}}/></label>
 {calculationError&&<p role="alert">{calculationError}</p>}
 {result&&<><b>Valor readequado: {money(total)}</b><small>Custo estimado interno: {money(cost)} • Margem: {total>0?((total-cost)/total*100).toFixed(2):"—"}% • {result.length} item(ns)</small>{result.some(item=>!item.ceilingKnown)&&<p role="alert">Há itens sem teto confirmado. Confira o edital antes de exportar.</p>}<details><summary>Conferir valores readequados</summary>{result.map((item,i)=><p key={i}>{item.code} — {item.description}: {money(item.unitPrice)} × {item.quantity} = {money(item.total)}</p>)}</details></>}
 <label>Razão social<input value={company} onChange={e=>{setCompany(e.target.value);reset();}}/></label><label>CNPJ<input value={cnpj} onChange={e=>{setCnpj(e.target.value);reset();}}/></label>
 <label>Endereço<input value={address} onChange={e=>{setAddress(e.target.value);reset();}}/></label><label>E-mail<input type="email" value={email} onChange={e=>{setEmail(e.target.value);reset();}}/></label>
 <label>Órgão<input value={agency} onChange={e=>{setAgency(e.target.value);reset();}}/></label><label>Processo<input value={process} onChange={e=>{setProcess(e.target.value);reset();}}/></label><label>Validade e referência exigidas no edital<input value={validity} onChange={e=>{setValidity(e.target.value);reset();}}/></label><label>Condições comerciais<textarea value={condition} onChange={e=>{setCondition(e.target.value);reset();}}/></label>
 <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmedSignature(e.target.checked?signature:"")}/> Conferi escopo integral, metodologia, preços, tetos e condições do edital.</label>
 {error&&<p role="alert">{error}</p>}
 <button type="button" className="primary-btn" disabled={!ready||pdfBusy} onClick={()=>void generate("pdf")}>{pdfBusy?"Gerando PDF…":"Baixar minuta em PDF (A4)"}</button><button type="button" className="outline-btn" disabled={!ready} onClick={()=>void generate("txt")}>Baixar minuta comercial</button><button type="button" className="outline-btn" disabled={!ready} onClick={()=>void generate("csv")}>Exportar preços readequados (CSV)</button><button type="button" className="outline-btn" disabled={!ready} onClick={()=>void generate("xlsx")}>Exportar planilha Excel (.xlsx)</button><small>Os arquivos comerciais não incluem os custos internos ou margem. Nenhuma proposta é assinada ou enviada.</small>
 </section>;
}
