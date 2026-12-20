"use client";
import {useEffect,useRef,useState} from "react";
import {returnKinds,returnKindLabels,returnMessageSuggestion,inactiveWindows,maintenanceWindows,quoteWindows,type ReturnRow,type ReturnSummary,type ReturnKind} from "@/lib/customer-return-portfolio";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";

type View={summary:ReturnSummary;items:ReturnRow[];hiddenOptOut:number;total:number;offset:number;nextOffset:number|null;checkedAt:string};
const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
const br=(d:string)=>d?d.split("-").reverse().join("/"):"—";
const maskPhone=(p:string)=>p.replace(/^55(\d{2})(\d{4,5})(\d{4})$/,"($1) $2-$3");
const refLink=(row:ReturnRow)=>row.refType==="os"?"/?tab=os&registro="+encodeURIComponent(row.refId):row.refType==="orcamento"?"/?tab=orcamento&registro="+encodeURIComponent(row.refId):"/?tab=clientes";
const refLabel=(row:ReturnRow)=>row.refType==="os"?"Ver OS":row.refType==="orcamento"?"Ver orçamento":"Ver clientes";

/**
 * Lista toda a carteira de clientes que vale procurar. O botão só abre a conversa (confere o WhatsApp,
 * sem enviar nada) e coloca um texto sugerido no campo; quem envia é a pessoa da equipe.
 */
export function CustomerReturnPortfolio({companyId,companyName,onStart}:{companyId:string;companyName:string;onStart:(phone:string,suggestion:string)=>Promise<void>|void}){
 const [kind,setKind]=useState<ReturnKind|"">(""),[inactive,setInactive]=useState<number>(365),[maintenance,setMaintenance]=useState<number>(180),[quote,setQuote]=useState<number>(7);
 const [data,setData]=useState<View|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[started,setStarted]=useState<Record<string,boolean>>({});
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function load(offset:number){
  active.current?.abort();
  const controller=new AbortController();active.current=controller;setBusy(true);setNotice("");
  try{
   const params=new URLSearchParams({offset:String(offset),inativo:String(inactive),manutencao:String(maintenance),orcamento:String(quote),...(kind?{tipo:kind}:{})});
   const response=await fetch("/api/atendimento/carteira?"+params,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const body=await response.json();
   if(!response.ok)throw Error(body.error||"Carteira indisponível.");
   if(!controller.signal.aborted)setData(body);
  }catch(error){if(!controller.signal.aborted)setNotice(error instanceof Error?error.message:"Carteira indisponível.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 async function start(row:ReturnRow){
  if(busy)return;
  setBusy(true);setNotice("");
  try{await onStart(row.phone,returnMessageSuggestion(row,companyName));setStarted(previous=>({...previous,[row.customerId]:true}));}
  catch(error){setNotice(error instanceof Error?error.message:"Não foi possível abrir a conversa.");}
  finally{setBusy(false);}
 }
 const reset=()=>setData(null);
 return <section className={styles.panel} aria-label="Carteira de clientes para retorno">
  <h2>Carteira para retorno</h2>
  <p>Clientes de toda a base que vale procurar agora: orçamento sem resposta, PMOC vencendo, manutenção preventiva, quem está sem serviço há muito tempo e cadastros que nunca compraram. Não depende de o cliente já ter conversado pelo WhatsApp.</p>
  <p><small>Nada é enviado por aqui. “Abrir conversa” confere o WhatsApp do cliente e deixa um texto sugerido no campo de mensagem; a equipe revisa e aperta Enviar. Ficam de fora clientes inativos, sem telefone, com telefone repetido em outro cadastro, com OS ou orçamento em andamento e quem pediu para não receber mensagens.</small></p>
  <div className={prospect.fields}>
   <label>Mostrar<select disabled={busy} value={kind} onChange={e=>{setKind(e.target.value as ReturnKind|"");reset();}}><option value="">Todos os motivos</option>{returnKinds.map(k=><option key={k} value={k}>{returnKindLabels[k]}</option>)}</select></label>
   <label>Orçamento parado há<select disabled={busy} value={quote} onChange={e=>{setQuote(Number(e.target.value));reset();}}>{quoteWindows.map(d=><option key={d} value={d}>{d} dias ou mais</option>)}</select></label>
   <label>Manutenção a cada<select disabled={busy} value={maintenance} onChange={e=>{setMaintenance(Number(e.target.value));reset();}}>{maintenanceWindows.map(d=><option key={d} value={d}>{d} dias</option>)}</select></label>
   <label>Sem serviço há<select disabled={busy} value={inactive} onChange={e=>{setInactive(Number(e.target.value));reset();}}>{inactiveWindows.map(d=><option key={d} value={d}>{d} dias ou mais</option>)}</select></label>
  </div>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void load(0)}>{busy&&!data?"Consultando…":data?"Atualizar carteira":"Ver carteira"}</button></div>
  {notice&&<p role="status">{notice}</p>}
  {data&&<>
   <div className={prospect.metrics}>{returnKinds.map(k=><article key={k}><span><small>{returnKindLabels[k]}</small><strong>{data.summary.byKind[k]}</strong></span></article>)}</div>
   <p>{data.summary.rows} de {data.summary.customers} clientes para procurar{data.summary.quotedCents?` · ${money(data.summary.quotedCents)} em orçamentos sem resposta`:""}. Fora da lista: {data.summary.skipped.openOrder} com OS em aberto, {data.summary.skipped.openQuote} com orçamento em andamento, {data.summary.skipped.noPhone} sem telefone, {data.summary.skipped.sharedPhone} com telefone repetido, {data.summary.skipped.inactive} inativos.{data.hiddenOptOut?` ${data.hiddenOptOut} desta página não aparecem porque pediram para não receber mensagens.`:""}</p>
   {data.items.length===0&&<p>Nenhum cliente para procurar com estes filtros.</p>}
   {data.items.length>0&&<div className={prospect.tableWrap}><table><thead><tr><th>Cliente</th><th>Motivo</th><th>Data</th><th>Ações</th></tr></thead><tbody>{data.items.map(row=><tr key={row.customerId}>
    <td>{row.customerName}<br/><small>{maskPhone(row.phone)}{row.financialAlert?" · Confira o financeiro antes":""}</small></td>
    <td><strong>{returnKindLabels[row.kind]}</strong><br/><small>{row.reason}{row.valueCents?" "+money(row.valueCents):""}</small></td>
    <td>{br(row.due||row.refDate)}{row.overdue&&row.due?<><br/><small>já passou</small></>:null}</td>
    <td><a href={refLink(row)}>{refLabel(row)}</a> <button type="button" disabled={busy} onClick={()=>void start(row)}>{started[row.customerId]?"Abrir de novo":"Abrir conversa"}</button></td>
   </tr>)}</tbody></table></div>}
   {(data.offset>0||data.nextOffset!==null)&&<div className={prospect.actions}><button type="button" disabled={busy||data.offset===0} onClick={()=>void load(Math.max(0,data.offset-40))}>Anterior</button><span>{data.offset+1}–{Math.min(data.offset+40,data.total)} de {data.total}</span><button type="button" disabled={busy||data.nextOffset===null} onClick={()=>data.nextOffset!==null&&void load(data.nextOffset)}>Próxima</button></div>}
  </>}
 </section>;
}
