"use client";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {customerMatchForChat,type InboundCustomerMatchStatus} from "@/lib/proar-inbound-customer";
const labels:Record<InboundCustomerMatchStatus,[string,string]>={found:["Cadastro localizado","#10b981"],not_found:["Nenhum cadastro pelo número","#38bdf8"],ambiguous:["Mais de um cadastro ou vínculo inconsistente","#f59e0b"],inactive:["Cadastro inativo ou não confirmado","#f59e0b"],unavailable:["Consulta indisponível","#ef4444"],invalid_phone:["Número não elegível para busca","#94a3b8"]};
export function InboundCustomerBadge({chat,companyId,channel,accountNumber}:{chat:ChatConversation;companyId:string;channel:string;accountNumber?:string}){
 const match=customerMatchForChat(chat,companyId,channel,accountNumber);
 if(!match)return <small>Cadastro: consulta ainda não confirmada. Abra a ficha para conferir.</small>;
 const [label,color]=labels[match.status];
 const at=new Date(match.checkedAt),stamp=Number.isFinite(at.getTime())?at.toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"Horário não confirmado";
 const orders=match.orders,open=orders?.openCount??0,late=orders?.lateCount??0,drafts=orders?.draftCount??0;
 const review=orders?.status==="needs_review"||orders?.legacyUnlinked;
 return <div aria-label="Conferência do cadastro pelo telefone" style={{borderLeft:"3px solid "+color,paddingLeft:8,display:"grid",gap:2}}><strong style={{color,fontSize:12}}>{label}</strong><small>Consulta interna pelo telefone · {stamp}</small><small>{match.status==="found"?"Confirme o titular antes de informar dados ou usar o cadastro.":match.status==="not_found"?"Confira a ficha antes de cadastrar; não foi criado cliente automaticamente.":"A equipe deve conferir antes de abrir uma nova OS."}</small>{match.status==="found"&&<div style={{display:"grid",gap:2,marginTop:4}} aria-label="Consulta de ordens de serviço">{orders?.status==="verified"?<><strong style={{fontSize:12,color:late?"#ef4444":open||drafts?"#f59e0b":"#10b981"}}>{open?open+" OS em aberto": "Nenhuma OS em aberto identificada"}{late?" · "+late+" atrasada(s)":""}{drafts?" · "+drafts+" rascunho(s)":""}</strong>{(open>0||drafts>0)&&<small>Confira o atendimento existente antes de criar outra OS.</small>}</>:<small>Histórico de OS a conferir.</small>}{review&&<small style={{color:"#f59e0b"}}>Há vínculo de OS inconsistente ou antigo sem identificação. Confira manualmente.</small>}<small>Resultado da conferência anterior, não substitui a consulta atual.</small></div>}</div>;
}
