"use client";
import {useState} from "react";
import styles from "../automation.module.css";
type Account={id:string;name:string};
type Preview={simulation:true;persisted:false;titleId:string;amountCents:number;balanceBeforeCents:number;balanceAfterCents:number;simulatedStatus:string;reconciliationValidated:boolean;accountName:string;simulatedAt:string};
const brl=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
export default function BtgSettlementPreview({chargeId}:{chargeId:string}){
 const [accounts,setAccounts]=useState<Account[]|null>(null),[accountId,setAccountId]=useState(""),[preview,setPreview]=useState<Preview|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){setBusy(true);setMessage("");setPreview(null);try{const r=await fetch("/api/automation/btg-pix/settlement-preview",{cache:"no-store"});const b=await r.json();if(!r.ok)throw Error(b.error);setAccounts(b.accounts);setAccountId("");}catch(e){setMessage(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}}
 async function simulate(){if(!accountId||!window.confirm("Simular baixa e conciliação apenas em memória, sem modificar o Financeiro?"))return;setBusy(true);setPreview(null);setMessage("");try{
 const r=await fetch("/api/automation/btg-pix/settlement-preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:chargeId,accountId,confirm:true})});const b=await r.json();
 if(!r.ok||b.preview?.simulation!==true||b.preview?.persisted!==false)throw Error(b.error||"Simulação não confirmada.");
 setPreview(b.preview);
 }catch(e){setMessage(e instanceof Error?e.message:"Simulação indisponível.");}finally{setBusy(false);}}
 return <div><h3>Simulação de baixa e conciliação</h3><p>Somente para confirmação sandbox vinculada a um título. A conta selecionada serve para testar as regras do ERP, não confirma que pertence ao BTG.</p>
 <button type="button" disabled={busy} onClick={()=>void load()}>{accounts?"Atualizar contas":"Preparar simulação"}</button>
 {accounts&&<><label>Conta bancária de referência<select disabled={busy} value={accountId} onChange={e=>{setAccountId(e.target.value);setPreview(null);}}><option value="">Selecione</option>{accounts.map(a=><option value={a.id} key={a.id}>{a.name}</option>)}</select></label>{!accounts.length&&<p>Nenhuma conta bancária ativa disponível.</p>}<button type="button" disabled={busy||!accountId} onClick={()=>void simulate()}>Simular sem gravar</button></>}
 {message&&<p className={styles.error} role="alert">{message}</p>}
 {preview&&<div className={styles.panel}><strong>RESULTADO HIPOTÉTICO — NÃO GRAVADO</strong><p>Título: {preview.titleId} • Conta de referência: {preview.accountName}</p><p>Valor simulado: {brl(preview.amountCents)} • Saldo antes: {brl(preview.balanceBeforeCents)} • Saldo depois: {brl(preview.balanceAfterCents)}</p><p>Estado hipotético: {preview.simulatedStatus} • Regra de conciliação: {preview.reconciliationValidated?"Validada":"Conferir"}</p><p>Calculado em {new Date(preview.simulatedAt).toLocaleString("pt-BR")}. Nenhum título, baixa ou saldo foi alterado. Não é comprovante de recebimento.</p></div>}</div>;
}
