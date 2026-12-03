"use client";
import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {X} from "lucide-react";
import {CurrencyInput} from "./CurrencyInput";
import {formatBrazilDate} from "@/lib/date-format";
import {centsToMoney,moneyToCents} from "@/lib/money-input";
import {PDV_SETTLEMENT_METHODS,dueDay,openReceivableCents,validPdvDate,type Receivable} from "@/lib/pdv-receivables";
import {pdvSaleDay} from "@/lib/pdv-payments";
import type {OperationalCommand} from "@/lib/operational-ledger";

const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});

export function PdvReceivables({saleId,customer,titles,accounts,canSettle,online,onConfirm,onClose}:{
  saleId:string;customer:string;titles:Receivable[];accounts:{id:string;name:string;status?:string}[];
  canSettle:boolean;online:boolean;onConfirm:(command:OperationalCommand)=>Promise<void>;onClose:()=>void;
}){
  const [selected,setSelected]=useState("");
  const [principal,setPrincipal]=useState(0);
  const [method,setMethod]=useState<string>(PDV_SETTLEMENT_METHODS[0]);
  const [accountId,setAccount]=useState("");
  const [date,setDate]=useState(pdvSaleDay);
  const [error,setError]=useState("");
  const [success,setSuccess]=useState("");
  const [saving,setSaving]=useState(false);
  const busy=useRef(false);
  const retry=useRef<{fingerprint:string;key:string;record:Receivable}|null>(null);
  const dialog=useRef<HTMLDivElement>(null);
  const title=titles.find(row=>row.id===selected);
  const open=title?openReceivableCents(title):0;
  const activeAccounts=accounts.filter(row=>row.status==="Ativo");
  const valid=Boolean(title&&open>0&&moneyToCents(principal)>0&&moneyToCents(principal)<=open&&activeAccounts.some(row=>row.id===accountId)&&validPdvDate(date)&&date<=pdvSaleDay());
  useEffect(()=>{
    const previous=document.activeElement;
    dialog.current?.focus();
    return ()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
  },[]);
  const choose=(row:Receivable)=>{
    setSelected(row.id);setPrincipal(centsToMoney(openReceivableCents(row)));setAccount("");setMethod(PDV_SETTLEMENT_METHODS[0]);setDate(pdvSaleDay());setError("");setSuccess("");retry.current=null;
  };
  const submit=async()=>{
    if(!title||!canSettle||!online||!valid||busy.current)return;
    const data={principal,method,accountId,paymentDate:date,pdvSaleId:saleId};
    const fingerprint=JSON.stringify({id:title.id,data});
    if(retry.current?.fingerprint!==fingerprint)retry.current={fingerprint,key:crypto.randomUUID(),record:title};
    busy.current=true;setSaving(true);setError("");setSuccess("");
    try{
      await onConfirm({action:"settle",idempotencyKey:retry.current.key,recordId:title.id,expectedRecord:retry.current.record,data});
      setSuccess(`Recebimento de ${money(principal)} registrado na parcela ${title.installmentNumber||1}.`);
      setSelected("");retry.current=null;
    }catch(error){
      setError(error instanceof Error?error.message:"Baixa não confirmada. Confira a parcela antes de repetir.");
    }finally{busy.current=false;setSaving(false);}
  };
  return createPortal(<div className="modal-layer" role="dialog" aria-modal="true" aria-label="Parcelas da venda">
    <button className="modal-backdrop" aria-label="Fechar parcelas" tabIndex={-1} disabled={saving} onClick={onClose}/>
    <div className="modal settlement-modal pdv-receivables-modal" ref={dialog} tabIndex={-1} onKeyDown={event=>{
      if(event.key==="Escape"&&!saving){event.preventDefault();onClose();}
      if(event.key!=="Tab")return;
      const nodes=[...event.currentTarget.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled),select:not(:disabled)")].filter(el=>el.getClientRects().length);
      if(!nodes.length)return;
      if(event.shiftKey&&(document.activeElement===nodes[0]||document.activeElement===event.currentTarget)){event.preventDefault();nodes.at(-1)?.focus();}
      if(!event.shiftKey&&document.activeElement===nodes.at(-1)){event.preventDefault();nodes[0].focus();}
    }}>
      <div className="modal-head"><div><span>PDV • CONTAS A RECEBER</span><h2>Parcelas da venda</h2><small>{customer||"Cliente"} · {saleId}</small></div><button type="button" aria-label="Fechar" disabled={saving} onClick={onClose}><X size={18}/></button></div>
      <div className="pdv-receivables-list">
        {titles.map(row=>{const balance=openReceivableCents(row);return <article key={row.id}>
          <div><strong>Parcela {row.installmentNumber||1}/{row.installmentCount||titles.length}</strong><small>Vencimento {formatBrazilDate(dueDay(row))} · {row.status||"Em aberto"}</small></div>
          <div><strong>{money(row.value||0)}</strong>{balance>0&&balance!==moneyToCents(row.value)&&<small>Falta {money(centsToMoney(balance))}</small>}</div>
          {canSettle&&balance>0&&<button type="button" className="outline-btn" aria-label={`Dar baixa na parcela ${row.installmentNumber||1}`} disabled={!online||saving} onClick={()=>choose(row)}>Dar baixa</button>}
        </article>;})}
      </div>
      {!online&&<p role="status">Sem conexão. O registro de recebimento precisa do banco online.</p>}
      {!canSettle&&<p>Seu perfil pode consultar as parcelas, mas não pode registrar recebimentos.</p>}
      {title&&canSettle&&<form onSubmit={event=>{event.preventDefault();void submit();}}>
        <p>Confirme o recebimento na conta, caixa ou maquininha antes de registrar. Esta ação não cobra o cliente.</p>
        <fieldset className="settlement-form" disabled={saving||!online}>
          <legend>Recebimento da parcela {title.installmentNumber||1}</legend>
          <label>Valor recebido<CurrencyInput value={principal} onValueChange={setPrincipal}/></label>
          <label>Forma de pagamento<select value={method} onChange={event=>setMethod(event.target.value)}>{PDV_SETTLEMENT_METHODS.map(value=><option key={value}>{value}</option>)}</select></label>
          <label>Conta de recebimento<select required value={accountId} onChange={event=>setAccount(event.target.value)}><option value="">Selecione a conta</option>{activeAccounts.map(account=><option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
          <label>Data do recebimento<input required type="date" max={pdvSaleDay()} value={date} onChange={event=>setDate(event.target.value)}/></label>
        </fieldset>
        <div className="modal-actions"><button type="button" className="outline-btn" disabled={saving} onClick={()=>{setSelected("");setError("");}}>Voltar às parcelas</button><button type="submit" className="primary-btn" disabled={!valid||saving||!online}>{saving?"Registrando…":"Confirmar baixa"}</button></div>
      </form>}
      {error&&<p role="alert">{error}</p>}{success&&<p role="status">{success}</p>}
    </div>
  </div>,document.body);
}
