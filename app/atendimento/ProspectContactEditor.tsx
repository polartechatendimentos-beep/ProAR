"use client";
import {useState,type FormEvent} from "react";
import {Building2,ShieldCheck,Save,X} from "lucide-react";
import {emptyProspectContact,parseProspectContact,type ProspectContact} from "@/lib/chatdesk-prospect-contact";
import type {ProspectLead} from "@/lib/chatdesk-prospect-plans";
import styles from "./workspace.module.css";
import prospect from "./prospect.module.css";
export function ProspectContactEditor({lead,onSave,onClose}:{lead:ProspectLead;onSave:(contact:ProspectContact)=>void;onClose:()=>void}){
 const [contact,setContact]=useState<ProspectContact>(lead.contact||emptyProspectContact);
 const [error,setError]=useState("");
 function field(key:keyof ProspectContact,value:string){setContact(previous=>({...previous,[key]:value,...(key!=="review"&&previous.review==="revisado"?{review:"pendente" as const}:{})}));setError("");}
 function save(event:FormEvent<HTMLFormElement>){event.preventDefault();try{const checked=parseProspectContact(contact);if(checked.review==="nao_contatar"&&lead.contact?.review!=="nao_contatar"&&!window.confirm("Ao salvar a pesquisa, a recusa será mantida no módulo mesmo após excluir a pesquisa. Continuar?"))return;if(lead.sdrDraft&&!window.confirm("Alterar a ficha remove o rascunho SDR anterior para nova revisão. Continuar?"))return;onSave(checked);}catch(reason){setError(reason instanceof Error?reason.message:"Ficha inválida.");}}
 return <section className={styles.panel} aria-label={"Ficha comercial de "+lead.name}>
  <h2><Building2 size={20}/> Ficha comercial — {lead.name}</h2>
  <p>{lead.city} · {lead.distance} km. Utilize apenas canais institucionais disponibilizados pela empresa. Não registre informações pessoais de funcionários, pacientes ou terceiros.</p>
  <form onSubmit={save}>
   <div className={prospect.fields}>
    <label>Site institucional<input type="url" maxLength={300} value={contact.website} onChange={e=>field("website",e.target.value)} placeholder="https://empresa.com.br"/></label>
    <label>E-mail institucional<input type="email" maxLength={160} value={contact.email} onChange={e=>field("email",e.target.value)} placeholder="contato@empresa.com.br"/></label>
    <label>Telefone comercial / WhatsApp a conferir<input type="tel" maxLength={40} value={contact.phone} onChange={e=>field("phone",e.target.value)} placeholder="(17) 00000-0000"/></label>
    <label>Origem dos contatos ou da decisão<input maxLength={300} value={contact.source} onChange={e=>field("source",e.target.value)} placeholder="Site institucional, diretório autorizado…"/></label>
   </div>
   <label>Situação da revisão<select value={contact.review} onChange={e=>field("review",e.target.value)}><option value="pendente">Revisão pendente</option><option value="revisado">Dados revisados manualmente</option><option value="nao_contatar">Não contatar — registrar bloqueio ao salvar</option></select></label>
   <label>Observações comerciais<textarea maxLength={500} rows={3} value={contact.notes} onChange={e=>field("notes",e.target.value)} placeholder="Anote a verificação da fonte e informações comerciais pertinentes."/></label>
   <p className={prospect.notice}><ShieldCheck size={19}/> Revisar dados não comprova consentimento, validade do WhatsApp ou base legal. Nenhuma opção desta ficha autoriza envio. Ao salvar a pesquisa, a recusa registra bloqueio persistente no módulo para o e-mail, telefone e identificador cartográfico disponíveis. Sem esses identificadores, a restrição permanece local. Bloqueios do Atendimento também precisam ser verificados.</p>
   <div className={prospect.actions}><button type="submit"><Save size={16}/> Aplicar ficha ao rascunho</button><button type="button" onClick={onClose}><X size={16}/> Fechar sem aplicar</button></div>
   {error&&<p role="alert">{error}</p>}
  </form>
 </section>;
}
