"use client";
import {useState} from "react";
import {ClipboardList,Download,AlertCircle} from "lucide-react";
import {buildWorkQuoteMap,workQuoteCsv} from "@/lib/work-quote-map";
import type {WorkMaterialPlanning} from "@/lib/work-material-estimate";
type Props={workName:string;plan?:WorkMaterialPlanning;totalHouses:number;records:unknown;products:Record<string,unknown>[];purchases:Record<string,unknown>[];sourceStatus:"synced"|"offline"|"pending";};
const format=(n:number)=>n.toLocaleString("pt-BR",{maximumFractionDigits:9});
export function WorkQuoteMapPanel({workName,plan,totalHouses,records,products,purchases,sourceStatus}:Props){
 const [message,setMessage]=useState("");
 const map=buildWorkQuoteMap(plan,totalHouses,records,products,purchases);
 const available=sourceStatus==="synced"&&map.ready;
 const download=()=>{
  if(!available)return;
  const csv=workQuoteCsv(workName,map);
  if(!csv)return;
  try {
   const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
   const link=document.createElement("a");link.href=url;link.download="mapa-interno-cotacao.csv";document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
   setMessage("Planilha preparada para conferência.");
  }catch{setMessage("Não foi possível preparar a planilha. Tente novamente.");}
 };
 return <section className="work-stage-schedule"><header><div><span><ClipboardList size={17}/> Mapa interno de cotação</span><h3>Materiais aprovados para compras</h3></div><small>{map.approved} aprovada(s) · {map.pending} pendente(s)</small></header>
 <p>Consolida as requisições aprovadas da obra por material e código do produto. As pendentes não entram na cotação. É uma lista de preparação, não um pedido nem uma reserva de estoque; não envia aos fornecedores.</p>
 {sourceStatus!=="synced"&&<p role="status"><AlertCircle size={14}/> Dados de compras não sincronizados. Atualize o sistema antes de exportar.</p>}
 {map.errors.map(error=><p key={error} role="alert">{error}</p>)}
 {map.lines.length?<div className="work-requisition-list">{map.lines.map(line=><details key={line.key}><summary><b>{line.issues.length?"REVISAR":"CONFERIDO"}</b> · {line.label} · {format(line.quantity)} {line.unit}</summary><p>{line.productName} · {line.productId||"Sem vínculo"}</p><small>{line.references.length} requisição(ões) aprovada(s)</small>{line.issues.map(issue=><p key={issue} role="alert">{issue}</p>)}</details>)}</div>:!map.errors.length&&<p>Nenhuma requisição aprovada disponível para cotação.</p>}
 <div className="work-requisition-actions"><button type="button" className="primary-btn" disabled={!available} onClick={download}><Download size={15}/> Exportar lista de cotação (CSV)</button><small>Confira a versão atual e os pedidos existentes antes de comprar.</small></div>
 {message&&<p role="status">{message}</p>}
 </section>;
}
