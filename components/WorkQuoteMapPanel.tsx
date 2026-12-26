"use client";
import {useState} from "react";
import {ClipboardList,Download,AlertCircle} from "lucide-react";
import {buildWorkQuoteMap,workQuoteCsv} from "@/lib/work-quote-map";
import type {WorkMaterialPlanning} from "@/lib/work-material-estimate";
type Props={companyId:string;workId:string;revision:number;workName:string;plan?:WorkMaterialPlanning;totalHouses:number;records:unknown;products:Record<string,unknown>[];purchases:Record<string,unknown>[];sourceStatus:"synced"|"offline"|"pending";};
const format=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:9});
export function WorkQuoteMapPanel({companyId,workId,revision,workName,plan,totalHouses,records,products,purchases,sourceStatus}:Props){
 const [message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const map=buildWorkQuoteMap(plan,totalHouses,records,products,purchases);
 const available=sourceStatus==="synced"&&map.ready&&revision>0;
 const download=async()=>{
  if(!available||busy)return;
  setBusy(true);setMessage("");
  try {
   const response=await fetch(`/api/work-projects?company=${encodeURIComponent(companyId)}&refresh=${Date.now()}`,{cache:"no-store"});
   const data=await response.json();
   const project=Array.isArray(data.state?.projects)?data.state.projects.find((p:Record<string,unknown>)=>p.id===workId):null;
   if(!response.ok||!project||data.state.revision!==revision){setMessage("A obra mudou ou está indisponível. Recarregue antes de exportar.");return;}
   const blocks=Array.isArray(project.blocks)?project.blocks:[];
   if(!blocks.length||blocks.some((b:{houses?:number})=>!Number.isSafeInteger(b.houses)||Number(b.houses)<0)){setMessage("Revise as unidades cadastradas na obra.");return;}
   const confirmed=buildWorkQuoteMap(project.materialPlanning,blocks.reduce((sum:number,b:{houses:number})=>sum+b.houses,0),project.materialRequisitions??[],products,purchases);
   const csv=workQuoteCsv(workName,confirmed);
   if(!csv||JSON.stringify(confirmed)!==JSON.stringify(map)){setMessage("Os dados da cotação mudaram. Recarregue e confira a obra.");return;}
   const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="mapa-interno-cotacao.csv";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setMessage("Planilha preparada para conferência.");
  }catch{setMessage("Não foi possível preparar a planilha. Tente novamente.");}finally{setBusy(false);}
 };
 return <section className="work-stage-schedule"><header><div><span><ClipboardList size={17}/> Mapa interno de cotação</span><h3>Materiais aprovados para compras</h3></div><small>{map.approved} aprovada(s) · {map.pending} pendente(s)</small></header>
 <p>Consolida as requisições aprovadas da obra por material e código do produto. As pendentes não entram na cotação. É uma lista de preparação, não um pedido nem uma reserva de estoque; não envia aos fornecedores.</p>
 {sourceStatus!=="synced"&&<p role="status"><AlertCircle size={14}/> Dados de compras não sincronizados. Atualize o sistema antes de exportar.</p>}
 {map.errors.map(error=><p key={error} role="alert">{error}</p>)}
 {map.lines.length?<div className="work-requisition-list">{map.lines.map(line=><details key={line.key}><summary><b>{line.issues.length?"REVISAR":"CONFERIDO"}</b> · {line.label} · {format(line.quantity)} {line.unit}</summary><p>{line.productName} · {line.productId||"Sem vínculo"}</p><small>{line.references.length} requisição(ões) aprovada(s)</small>{line.issues.map(issue=><p key={issue} role="alert">{issue}</p>)}</details>)}</div>:!map.errors.length&&<p>Nenhuma requisição aprovada disponível para cotação.</p>}
 <div className="work-requisition-actions"><button type="button" className="primary-btn" disabled={!available||busy} onClick={()=>void download()}><Download size={15}/> Exportar lista de cotação (CSV)</button><small>Confira a versão atual e os pedidos existentes antes de comprar.</small></div>
 {message&&<p role="status">{message}</p>}
 </section>;
}
