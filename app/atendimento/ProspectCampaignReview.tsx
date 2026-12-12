"use client";
import {useEffect,useRef,useState} from "react";
import {ShieldCheck,Search,X} from "lucide-react";
import type {ReviewRow,ReviewStatus} from "@/lib/chatdesk-prospect-campaign";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
const labels:Record<ReviewStatus,string>={bloqueado:"Bloqueado / recusa",fora_raio:"Fora do raio",nao_qualificado:"Não qualificado",sem_rascunho:"Sem abordagem SDR",canal_desativado:"Canal desativado",canal_nao_revisado:"Canal não revisado",duplicado:"Canal duplicado",email_pendente:"E-mail: base legal e bloqueios a verificar",whatsapp_pendente:"WhatsApp: autorização não confirmada",whatsapp_consentido:"WhatsApp: consentimento registrado"};
type Snapshot={rows:ReviewRow[];checkedAt:string;revision:number;planName:string;complete:boolean;checkedPhones:number;totalPhones:number;blockCount:number;mode:"review-only"};
export function ProspectCampaignReview({companyId,planId,planName,onClose}:{companyId:string;planId:string;planName:string;onClose:()=>void}){
 const [result,setResult]=useState<Snapshot|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[filter,setFilter]=useState("todos");
 const active=useRef<AbortController|null>(null);
 useEffect(()=>()=>active.current?.abort(),[]);
 async function check(){
  if(busy)return;
  const controller=new AbortController();active.current=controller;setBusy(true);setResult(null);setNotice("");
  try{
   const response=await fetch("/api/atendimento/prospeccao/campanhas?id="+encodeURIComponent(planId),{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
   const data=await response.json();
   if(controller.signal.aborted)return;
   if(!response.ok||data.mode!=="review-only"||!Array.isArray(data.rows))throw Error(data.error||"Conferência indisponível.");
   setResult(data);
  }catch(e){if(!controller.signal.aborted)setNotice(e instanceof Error?e.message:"Falha na conferência.");}
  finally{if(!controller.signal.aborted)setBusy(false);}
 }
 const rows=result?.rows||[],visible=rows.filter(r=>filter==="todos"||r.status===filter);
 const counts={total:rows.length,consent:rows.filter(r=>r.status==="whatsapp_consentido").length,blocked:rows.filter(r=>r.status==="bloqueado").length,pending:rows.filter(r=>r.status!=="bloqueado"&&r.status!=="whatsapp_consentido").length};
 return <section className={styles.panel} aria-label="Revisão de campanha">
  <h2><ShieldCheck size={20}/> Revisão de campanha — {planName}</h2>
  <p>Consulta a pesquisa salva no servidor, não alterações locais. Esta etapa apenas verifica rascunhos, duplicidades, bloqueios conhecidos e consentimento de marketing existente na Central de Atendimento.</p>
  <div className={prospect.actions}><button type="button" disabled={busy} onClick={()=>void check()}><Search size={16}/>{busy?"Conferindo…":"Conferir público salvo"}</button><button type="button" onClick={onClose}><X size={16}/> Fechar</button></div>
  {result&&<>
   <div className={prospect.metrics}>{Object.entries({Empresas:counts.total,"Consentimento WhatsApp":counts.consent,"Bloqueadas":counts.blocked,"Outras pendências":counts.pending}).map(([label,value])=><article key={label}><span><small>{label}</small><strong>{value}</strong></span></article>)}</div>
   <p>Pesquisa consultada: {result.planName} · {new Date(result.checkedAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}. {result.blockCount} identificadores bloqueados no módulo.</p>
   {!result.complete&&<p role="alert">Verificação parcial: {result.checkedPhones} de {result.totalPhones} telefones consultados. Os demais permanecem sem confirmação. Divida a pesquisa para revisar mais contatos.</p>}
   <label>Filtrar situação<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="todos">Todas</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <div className={prospect.tableWrap}><table><thead><tr><th>Empresa</th><th>Canal planejado</th><th>Resultado da revisão</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td>{row.name}</td><td>{row.channel==="email"?"E-mail":row.channel==="whatsapp"?"WhatsApp":"—"}</td><td>{labels[row.status]}</td></tr>)}</tbody></table></div>
   {!visible.length&&<p>Nenhuma empresa nesta visão.</p>}
  </>}
  <p className={prospect.notice}><ShieldCheck size={18}/> Conferência pontual, não autorização de envio. Nenhum disparo, aprovação definitiva ou agendamento foi criado. Para e-mail, a base legal permanece pendente.</p>
  {notice&&<p role="status">{notice}</p>}
 </section>;
}
