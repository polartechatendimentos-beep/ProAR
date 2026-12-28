"use client";
import type {ChatConversation} from "@/lib/chatdesk-local";
import {useState,type ReactNode} from "react";
import {customerMatchForChat,inboundMatchTarget,type InboundCustomerMatch,type InboundCustomerMatchStatus} from "@/lib/proar-inbound-customer";
const labels:Record<InboundCustomerMatchStatus,[string,string]>={found:["Cadastro localizado","#10b981"],not_found:["Nenhum cadastro pelo número","#38bdf8"],ambiguous:["Mais de um cadastro ou vínculo inconsistente","#f59e0b"],inactive:["Cadastro inativo ou não confirmado","#f59e0b"],unavailable:["Consulta indisponível","#ef4444"],invalid_phone:["Número não elegível para busca","#94a3b8"]};
type Props={chat:ChatConversation;companyId:string;channel:string;accountNumber?:string;compact?:boolean};
export function InboundCustomerBadge(props:Props){
 const last=props.chat.messages.findLast(m=>m.direction==="in");
 return <CustomerCheck key={JSON.stringify([props.companyId,props.channel,props.accountNumber,props.chat.phone,last?.id,last?.at,last?.origin?.instance,last?.hiddenLocally,last?.editedAt])} {...props}/>;
}
function CustomerCheck({chat,companyId,channel,accountNumber,compact}:Props){
 const [fresh,setFresh]=useState<InboundCustomerMatch|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const last=chat.messages.findLast(m=>m.direction==="in");
 const eligible=Boolean(accountNumber&&last?.origin?.accountNumber===accountNumber&&last.origin.channel===channel&&inboundMatchTarget(chat,companyId,chat.phone,last.origin,last.id));
 const previous=customerMatchForChat(chat,companyId,channel,accountNumber);
 const verified=fresh?customerMatchForChat({...chat,inboundCustomerMatch:fresh},companyId,channel,accountNumber):null;
 const match=eligible&&!error?(verified&&(!previous||Date.parse(verified.checkedAt)>=Date.parse(previous.checkedAt))?verified:previous):null;
 async function refresh(){
  if(!eligible||busy||!accountNumber||!last)return;
  setBusy(true);setError("");setFresh(null);
  try{
   const query=new URLSearchParams({phone:chat.phone,account:accountNumber,channel,event:last.id});
   const res=await fetch("/api/atendimento/conferir-cadastro?"+query,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
   const data=await res.json();
   if(!res.ok)throw Error(data.error||"Não foi possível conferir.");
   if(!data.match||!customerMatchForChat({...chat,inboundCustomerMatch:data.match},companyId,channel,accountNumber))throw Error("A conversa mudou. Atualize antes de conferir.");
   setFresh(data.match);
  }catch(e){setError(e instanceof Error?e.message:"Não foi possível conferir.");}
  finally{setBusy(false);}
 }
 const controls=<><button type="button" disabled={!eligible||busy} onClick={()=>void refresh()} style={{width:"fit-content",fontSize:12}}>{busy?"Consultando…":"Conferir cadastro e OS"}</button>{error&&<small role="alert" style={{color:"#ef4444"}}>{error}</small>}{verified&&!error&&<small role="status" style={{color:"#10b981"}}>Consulta atualizada com sucesso.</small>}</>;
 const wrap=(label:string,body:ReactNode)=>compact?<details style={{minWidth:0}}><summary style={{cursor:"pointer",fontSize:12,fontWeight:650,overflowWrap:"anywhere"}}>{busy?"Consultando cadastro…":error?"Falha na consulta do cadastro":label}</summary><div style={{paddingTop:6}}>{body}</div></details>:body;
 if(!match)return wrap(eligible?"Cadastro: conferir":"Cadastro: origem a conferir",<div style={{display:"grid",gap:3}}><small>Cadastro: consulta ainda não confirmada. {eligible?"Confira pelo número acima.":"Confira a origem da conversa antes de consultar."}</small>{controls}</div>);
 const [label,color]=labels[match.status];
 const at=new Date(match.checkedAt),stamp=Number.isFinite(at.getTime())?at.toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"America/Sao_Paulo"}):"Horário não confirmado";
 const orders=match.orders,open=orders?.openCount??0,late=orders?.lateCount??0,drafts=orders?.draftCount??0;
 const review=orders?.status==="needs_review"||orders?.legacyUnlinked;
 const history=verified&&!error?verified.history:undefined;
 const coverage=verified&&!error?verified.coverage:undefined;
 return wrap(label,<div aria-label="Conferência do cadastro pelo telefone" style={{borderLeft:"3px solid "+color,paddingLeft:8,display:"grid",gap:2}}><strong style={{color,fontSize:12}}>{label}</strong><small>Consulta interna pelo telefone · {stamp}</small><small>{match.status==="found"?"Confirme o titular antes de informar dados ou usar o cadastro.":match.status==="not_found"?"Confira a ficha antes de cadastrar; não foi criado cliente automaticamente.":"A equipe deve conferir antes de abrir uma nova OS."}</small>{match.status==="found"&&<div style={{display:"grid",gap:2,marginTop:4}} aria-label="Consulta de ordens de serviço">{orders?.status==="verified"?<><strong style={{fontSize:12,color:late?"#ef4444":open||drafts?"#f59e0b":"#10b981"}}>{open?open+" OS em aberto": "Nenhuma OS em aberto identificada"}{late?" · "+late+" atrasada(s)":""}{drafts?" · "+drafts+" rascunho(s)":""}</strong>{(open>0||drafts>0)&&<small>Confira o atendimento existente antes de criar outra OS.</small>}</>:<small>Histórico de OS a conferir.</small>}{review&&<small style={{color:"#f59e0b"}}>Há vínculo de OS inconsistente ou antigo sem identificação. Confira manualmente.</small>}{history&&<div aria-label="Histórico vinculado" style={{display:"grid",gap:3,borderTop:"1px solid #334155",paddingTop:5}}><strong style={{color:"#38bdf8",fontSize:12}}>Histórico interno</strong>{history.service.status==="verified"?<small>{history.service.returning?"Cliente com serviço anterior vinculado":"Nenhum serviço concluído vinculado"} · {history.service.completedCount??0} OS concluída(s){history.service.legacyUnlinked?" · vínculos antigos a conferir":""}</small>:<small>Histórico precisa de conferência.</small>}{history.equipment?.status==="verified"?<><small>{history.equipment.count??0} equipamento(s) vinculado(s)</small><small style={{color:"#f59e0b"}}>{history.equipment.estimatedWarrantyWithin??0} com prazo estimado vigente · {history.equipment.expired??0} expirado(s) · {history.equipment.unconfirmed??0} sem prazo confirmado. Não confirma cobertura de garantia.</small>{history.equipment.legacyUnlinked&&<small>Há equipamento antigo sem vínculo confirmado.</small>}</>:history.equipment?<small>Equipamentos precisam de conferência.</small>:null}</div>}{coverage&&<div aria-label="Contratos, PMOC e locais vinculados" style={{display:"grid",gap:3,borderTop:"1px solid #334155",paddingTop:5}}><strong style={{color:"#38bdf8",fontSize:12}}>Vínculos operacionais</strong>{coverage.locations&&<small>{coverage.locations.units===undefined?"Locais não confirmados":`${coverage.locations.units} unidade(s) · ${coverage.locations.sectors} setor(es) · ${coverage.locations.rooms} ambiente(s)`}{coverage.locations.status==="needs_review"||coverage.locations.legacyUnlinked?" · cadastro a conferir":""}</small>}{coverage.pmoc&&<small>{coverage.pmoc.active===undefined?"Planos PMOC não confirmados":`${coverage.pmoc.active} plano(s) PMOC vigente(s) identificado(s)`}{coverage.pmoc.status==="needs_review"||coverage.pmoc.legacyUnlinked?" · confira vínculos e vigência":""}. Não comprova conformidade.</small>}{coverage.publicContracts&&<small>{coverage.publicContracts.active===undefined?"Contratos públicos não confirmados":`${coverage.publicContracts.active} contrato(s) público(s) dentro da vigência cadastrada`}{coverage.publicContracts.status==="needs_review"||coverage.publicContracts.legacyUnlinked?" · revisão necessária":""}.</small>}</div>}<small>Resultado da consulta em {stamp}. Confira novamente antes de registrar uma operação.</small></div>}{controls}</div>);
}
