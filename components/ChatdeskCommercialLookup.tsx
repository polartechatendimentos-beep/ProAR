"use client";
import {useEffect,useRef,useState} from "react";
import {Calculator,Copy,Package,Search,Trash2} from "lucide-react";
import styles from "../app/atendimento/workspace.module.css";
type CatalogRow={id:string;name:string;kind:string;unit:string;unitPrice:number|null;stock:number|null;quantity:number;priceRule:string;total:number|null};
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function ChatdeskCommercialLookup({companyId,disabled=false,onService}:{companyId:string;disabled?:boolean;onService:(text:string)=>void}){
 const [query,setQuery]=useState(""),[quantity,setQuantity]=useState("1"),[rows,setRows]=useState<CatalogRow[]>([]),[lines,setLines]=useState<CatalogRow[]>([]),[checkedAt,setCheckedAt]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const sequence=useRef(0),controller=useRef<AbortController|null>(null);
 useEffect(()=>()=>{sequence.current++;controller.current?.abort();},[]);
 function invalidate(){sequence.current++;controller.current?.abort();setBusy(false);setRows([]);setCheckedAt("");setNotice("");}
 async function search(){
  invalidate();const current=++sequence.current,abort=new AbortController();controller.current=abort;setBusy(true);
  try{
   const r=await fetch("/api/atendimento/acoes?"+new URLSearchParams({catalogQuery:query,quantity}),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:abort.signal});
   const d=await r.json();if(!r.ok)throw Error(d.error||"Consulta indisponível.");
   if(current!==sequence.current)return;setRows(d.catalog||[]);setCheckedAt(d.checkedAt||"");setNotice(d.catalog?.length?"Resultados da tabela padrão. Confira as condições antes de enviar.":"Nenhum item disponível ao seu perfil para esta busca.");
  }catch(e){if(current===sequence.current&&!abort.signal.aborted)setNotice(e instanceof Error?e.message:"Consulta indisponível.");}finally{if(current===sequence.current)setBusy(false);}
 }
 const total=lines.reduce((sum,row)=>sum+(row.total??0),0);
 const draft=lines.length?["Prévia de cotação — sujeita à conferência de estoque, preço, local e condições comerciais.",...lines.map(row=>row.name+" • "+row.quantity+" "+row.unit+" × "+money(row.unitPrice!)+" = "+money(row.total!)),"Total estimado: "+money(total),"Nenhum pedido ou horário reservado."].join("\n"):"";
 return <section className={styles.voiceCapture} aria-label="Consulta comercial e cotação">
  <span className={styles.badge}><Package size={14}/> CATÁLOGO REAL • TABELA PADRÃO</span><h3>Consulta comercial</h3><p>Consulte produtos e serviços do cadastro autorizado, com preço aplicável à quantidade. Não inclui frete, desconto ou condições especiais.</p>
  <form className={styles.actions} onSubmit={e=>{e.preventDefault();void search();}}><label>Produto ou serviço<input value={query} minLength={2} maxLength={100} required placeholder="Nome, código, marca ou categoria" onChange={e=>{invalidate();setQuery(e.target.value);}}/></label><label>Quantidade<input type="number" min="0.001" max="10000" step="0.001" required value={quantity} onChange={e=>{invalidate();setQuantity(e.target.value);}}/></label><button disabled={disabled||busy}><Search size={15}/> {busy?"Consultando…":"Consultar catálogo"}</button></form>
  {checkedAt&&<small>Consultado em {new Date(checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})} • até 30 resultados</small>}
  {rows.length>0&&<div className={styles.tableWrap}><table><thead><tr><th>Item</th><th>Preço unitário</th><th>Estoque</th><th>Subtotal</th><th>Ação</th></tr></thead><tbody>{rows.map(row=><tr key={row.kind+row.id}><td><b>{row.name}</b><br/><small>{row.kind} • {row.id} • {row.priceRule}</small></td><td>{row.unitPrice===null?"A confirmar":money(row.unitPrice)} / {row.unit}</td><td>{row.kind==="Serviço"?"Não se aplica":row.stock===null?"Não informado":row.stock+" "+row.unit}{row.stock!==null&&row.stock<row.quantity&&<small> • quantidade insuficiente</small>}</td><td>{row.total===null?"A confirmar":money(row.total)}</td><td><button type="button" disabled={disabled||row.total===null||(row.stock!==null&&row.stock<row.quantity)} onClick={()=>setLines(previous=>[...previous.filter(item=>item.kind!==row.kind||item.id!==row.id),row])}>Incluir na prévia</button>{row.kind==="Serviço"&&<button type="button" disabled={disabled} onClick={()=>onService(row.name)}>Usar no agendamento</button>}</td></tr>)}</tbody></table></div>}
  {lines.length>0&&<section className={styles.actionReview}><h3><Calculator size={17}/> Prévia de cotação</h3><p>Rascunho local para revisão; não grava orçamento nem reserva estoque. Consulte novamente se houver alteração de preço.</p>{lines.map(row=><div key={row.kind+row.id}><span>{row.name} • {row.quantity} {row.unit} • {money(row.total!)}</span> <button type="button" aria-label={"Remover "+row.name} onClick={()=>setLines(previous=>previous.filter(item=>item.kind!==row.kind||item.id!==row.id))}><Trash2 size={14}/></button></div>)}<p><b>Total estimado: {money(total)}</b></p><label>Texto para conferir e enviar<textarea readOnly rows={5} value={draft}/></label><button type="button" onClick={()=>void navigator.clipboard.writeText(draft).then(()=>setNotice("Prévia copiada. Revise antes de enviar.")).catch(()=>setNotice("Selecione e copie o texto da prévia manualmente."))}><Copy size={15}/> Copiar prévia</button><button type="button" onClick={()=>setLines([])}>Limpar prévia</button></section>}
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
