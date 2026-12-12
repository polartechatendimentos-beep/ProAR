"use client";
import {useState} from "react";
import {fillDeclaration,declarationReady,type DeclarationFields,type DeclarationTemplate} from "@/lib/procurement/declaration-draft";
export function TenderDeclarationDrafts({templates,company,process,agency,source}:{templates:DeclarationTemplate[];company?:{name:string;cnpj:string};process?:string;agency?:string;source:string}){
 const [fields,setFields]=useState<DeclarationFields>({RAZAO_SOCIAL:company?.name||"",CNPJ:company?.cnpj||"",REPRESENTANTE:"",PROCESSO:process||"",ORGAO:agency||"",LOCAL_DATA:""});
 const [index,setIndex]=useState(-1),[title,setTitle]=useState(""),[body,setBody]=useState(""),[reference,setReference]=useState(source),[signature,setSignature]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const current=templates[index],preview=fillDeclaration(body,fields);
 const snapshot=JSON.stringify([fields,title,body,reference,index]);
 const confirmed=signature===snapshot;
 const ready=declarationReady({title,text:preview,source:reference,fields,confirmed});
 const choose=(i:number)=>{setIndex(i);const item=templates[i];setTitle(item?.title||"");setBody(item?.template||"");setReference([source,item?.page?"p. "+item.page:""].filter(Boolean).join(" • "));setSignature("");setError("");};
 async function download(format:"txt"|"pdf"){
  if(!ready||busy)return;setBusy(true);setError("");
  try{
   const text=["MINUTA PARA REVISÃO — NÃO ASSINADA",title,fields.RAZAO_SOCIAL+" • CNPJ "+fields.CNPJ,"Órgão: "+fields.ORGAO,"Processo: "+fields.PROCESSO,preview,"Representante: "+fields.REPRESENTANTE,"Local e data: "+fields.LOCAL_DATA,"Assinatura: __________________________________","Referência para conferência: "+reference].join("\n\n");
   if(format==="txt"){const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="minuta-declaracao.txt";a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);return;}
   const {jsPDF}=await import("jspdf");const pdf=new jsPDF({format:"a4",unit:"mm"});let y=32;
   const header=()=>{pdf.setFillColor(12,50,67);pdf.rect(0,0,210,24,"F");pdf.setTextColor(255,255,255);pdf.setFontSize(13);pdf.text("DECLARAÇÃO — MINUTA PARA REVISÃO",15,14);pdf.setTextColor(28,47,57);pdf.setFontSize(10);y=32;};header();
   for(const line of pdf.splitTextToSize(text,180) as string[]){if(y>275){pdf.addPage();header();}pdf.text(line,15,y);y+=5;}
   for(let p=1;p<=pdf.getNumberOfPages();p++){pdf.setPage(p);pdf.setFontSize(8);pdf.text("ProAR • Não assinada",15,287);pdf.text(p+" / "+pdf.getNumberOfPages(),195,287,{align:"right"});}pdf.save("minuta-declaracao.pdf");
  }catch(reason){setError(reason instanceof Error?reason.message:"Não foi possível gerar a minuta.");}finally{setBusy(false);}
 }
 const names:Record<keyof DeclarationFields,string>={RAZAO_SOCIAL:"Razão social",CNPJ:"CNPJ",REPRESENTANTE:"Representante legal",PROCESSO:"Processo",ORGAO:"Órgão",LOCAL_DATA:"Local e data"};
 return <section className="panel" style={{padding:12,display:"grid",gap:10,minWidth:0}}><h3>Declarações do edital</h3><p>Compare o modelo extraído com o anexo oficial. A IA não confirma fatos da empresa nem substitui a redação obrigatória. Use a opção manual se o modelo não foi localizado.</p>
 <label>Modelo<select value={index} onChange={e=>choose(Number(e.target.value))}><option value={-1}>Inserir texto do anexo manualmente</option>{templates.map((t,i)=><option key={i} value={i}>{t.title}{t.complete?"":" • incompleto"}</option>)}</select></label>
 {current&&<p>{current.complete?"Modelo sugerido pela IA; confira integralmente.":"Modelo parcial ou exigência sem redação integral; complete com o anexo original."} {current.page?"Página "+current.page:"Página a conferir"} • {current.excerpt}</p>}
 <label>Título<input value={title} onChange={e=>setTitle(e.target.value)}/></label>
 <label>Referência do anexo e página<input value={reference} onChange={e=>setReference(e.target.value)}/></label>
 {(Object.keys(names) as Array<keyof DeclarationFields>).map(key=><label key={key}>{names[key]}<input value={fields[key]} onChange={e=>setFields(old=>({...old,[key]:e.target.value}))}/></label>)}
 <label>Redação do modelo<textarea rows={10} maxLength={20000} value={body} onChange={e=>setBody(e.target.value)}/></label><small>Campos automáticos: use [[RAZAO_SOCIAL]], [[CNPJ]], [[REPRESENTANTE]], [[PROCESSO]], [[ORGAO]], [[LOCAL_DATA]] nas lacunas apropriadas.</small>
 <details><summary>Conferir texto preenchido</summary><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{preview}</p></details>
 <label><input type="checkbox" checked={confirmed} onChange={e=>setSignature(e.target.checked?snapshot:"")}/> Conferi a redação integral com o anexo, as alternativas, os fatos declarados e os dados da empresa.</label>
 {error&&<p role="alert">{error}</p>}
 <button type="button" className="primary-btn" disabled={!ready||busy} onClick={()=>void download("pdf")}>Baixar minuta PDF</button><button type="button" className="outline-btn" disabled={!ready||busy} onClick={()=>void download("txt")}>Baixar texto editável</button><small>Não assina, não envia ao portal e não inclui a minuta automaticamente no dossiê aprovado.</small>
 </section>;
}
