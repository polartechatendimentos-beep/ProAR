"use client";
import {useState} from "react";
import {captureBudgetOption,compareBudgetOptions,optionTermsFingerprint,optionTiers,reviewBudgetOptionMargin,type OptionDraft,type OptionLine,type OptionTier} from "@/lib/budget-option-comparison";
import type {CatalogMarginInput} from "@/lib/catalog-margin-audit";
const brl=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export function BudgetOptionComparison<T extends OptionLine>({scope,items,discount,surcharge,catalog,onApply,options,setOptions,disabled=false}:{scope:string;items:T[];discount:number;surcharge:number;catalog:(CatalogMarginInput&{id:string})[];onApply:(option:OptionDraft<T>)=>void;options:OptionDraft<T>[];setOptions:(updater:(previous:OptionDraft<T>[])=>OptionDraft<T>[])=>void;disabled?:boolean}){
 const [tier,setTier]=useState<OptionTier>("bom");
 const [description,setDescription]=useState("");
 const [confirmed,setConfirmed]=useState("");
 const [notice,setNotice]=useState("");
 const fingerprint=optionTermsFingerprint(scope,items,discount,surcharge);
 const changedScope=options.some(option=>option.scope!==scope);
 const ready=Boolean(scope)&&items.length>0&&confirmed===fingerprint&&!changedScope;
 const comparison=compareBudgetOptions(options,scope);
 function capture(){
  const result=captureBudgetOption({tier,scope,description,items,discount,surcharge,confirmedFingerprint:confirmed});
  if(!result.ok){setNotice(result.error);return;}
  setOptions(previous=>[...previous.filter(option=>option.tier!==tier),result.option]);setConfirmed("");setDescription("");setNotice(optionTiers.find(row=>row.id===tier)!.label+" guardada nesta comparação interna.");
 }
 return <details className="budget-pricing-check wide budget-options-review" aria-label="Comparar opções de orçamento">
  <summary><strong>Comparar opções Bom / Melhor / Ótimo</strong><span>{options.length}/3</span></summary>
  <p>Monte cada composição nos itens acima, ajuste seus valores e capture a opção. Guarde as alternativas com Salvar rascunho para retomá-las mais tarde. Não publica, não grava aceite e não envia mensagens.</p>
  <div className="budget-option-capture"><label>Opção<select aria-label="Opção comercial" value={tier} onChange={event=>{setTier(event.target.value as OptionTier);setConfirmed("");}}>{optionTiers.map(option=><option key={option.id} value={option.id}>{option.label}</option>)}</select></label><label>Descrição interna opcional<input maxLength={300} value={description} onChange={event=>setDescription(event.target.value)} placeholder="Ex.: instalação com materiais confirmados"/></label>
  <label className="budget-option-confirm"><input type="checkbox" checked={confirmed===fingerprint} disabled={!scope||!items.length||disabled} onChange={event=>setConfirmed(event.target.checked?fingerprint:"")}/> Conferi preços, quantidades e condições atuais, inclusive valores preenchidos pelo cadastro.</label>
  <button type="button" className="outline-btn compact" disabled={!ready||disabled} onClick={capture}>{options.some(option=>option.tier===tier)?"Atualizar opção com itens atuais":"Guardar opção com itens atuais"}</button></div>
  {changedScope&&<p role="alert">Cliente, unidade, validade ou condições comerciais mudaram. Volte às condições anteriores ou remova as opções antes de salvar.</p>}
  {options.length>0&&<button type="button" className="outline-btn compact" disabled={disabled} onClick={()=>{setOptions(()=>[]);setConfirmed("");setNotice("Comparação removida nesta edição. Salve o rascunho para confirmar o descarte.");}}>Descartar comparação</button>}
  {notice&&<p role="status">{notice}</p>}
  <div className="budget-options-grid">{optionTiers.map(t=>{const option=options.find(row=>row.tier===t.id);const margin=option?reviewBudgetOptionMargin(option,catalog):null;return <article key={t.id} data-tier={t.id}><h3>{t.label}</h3>{option&&margin?<><strong>{brl(option.total)}</strong><small>{option.items.length} item(ns) · desconto {brl(option.discount)} · acréscimo {brl(option.surcharge)}</small>{option.description&&<p>{option.description}</p>}<small data-margin-state={margin.state}>{margin.state==="manager-review"?margin.reason:margin.state==="unknown-cost"?margin.unknownCount+" item(ns) sem custo comprovado. Conferir margem.":"Margem estimada conforme custos cadastrados. Aprovação final no orçamento."}</small><div><button type="button" className="outline-btn compact" disabled={Boolean(comparison)||disabled} onClick={()=>{if(compareBudgetOptions(options,scope))return;onApply({...option,items:option.items.map(item=>({...item}))});setNotice(t.label+" copiada para o orçamento em edição. Nenhum registro foi salvo e o cliente ainda não aceitou.");}}>Usar {t.label} no orçamento</button><button type="button" className="outline-btn compact" disabled={disabled} onClick={()=>{setOptions(rows=>rows.filter(row=>row.tier!==t.id));setConfirmed("");}}>Remover {t.label}</button></div></>:<small>Sem composição</small>}</article>;})}</div>
  {options.length>0&&comparison&&<p role="status">{comparison}</p>}
  <small>Para finalizar um orçamento único, copie uma opção, descarte a comparação e salve o rascunho. O link com escolha do cliente ainda não está ativo.</small>
 </details>;
}
