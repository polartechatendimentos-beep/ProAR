"use client";
import {useState,useEffect} from "react";
import {parseBankCsv,parseBankOfx,bankReference,type BankRow,type StatementRow,type PreviewLine} from "@/lib/automation-bank-preview";
import styles from "../automation.module.css";
type Preview=PreviewLine&{status:string};
const labels:Record<string,string>={unique:"Correspondência única sugerida",ambiguous:"Ambígua — revisão necessária",none:"Sem correspondência"};
export default function BankBatchPreview({accounts}:{accounts:{id:string;name:string}[]}){
 const [account,setAccount]=useState(""),[rows,setRows]=useState<BankRow[]>([]),[preview,setPreview]=useState<Preview[]|null>(null),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const [linkedAccount,setLinkedAccount]=useState<string|null>(null),[from,setFrom]=useState(""),[to,setTo]=useState(""),[partial,setPartial]=useState(false);
 const [importedReferences,setImportedReferences]=useState<Record<number,string>>({});
 useEffect(()=>{let active=true;void fetch("/api/automation/bank-statement",{cache:"no-store"}).then(async r=>{if(r.ok){const b=await r.json();if(active)setLinkedAccount(typeof b.accountId==="string"?b.accountId:null);}}).catch(()=>{});return()=>{active=false;};},[]);
 function clear(){setRows([]);setPreview(null);setReferences({});setImportedReferences({});setPartial(false);setMessage("");}
 function loadStatement(items:StatementRow[]){setRows(items.map(({date,amount})=>({date,amount})));setImportedReferences(Object.fromEntries(items.map((r,i)=>[i+1,r.reference])));}
 async function open(file?:File){clear();if(!file)return;setBusy(true);try{
  const ofx=file.name.toLowerCase().endsWith(".ofx");
  if(file.size>(ofx?262144:65536))throw Error("Arquivo acima do limite.");
  const content=await file.text();
  if(ofx)loadStatement(parseBankOfx(content));else setRows(parseBankCsv(content));
 }catch(e){setMessage(e instanceof Error?e.message:"Arquivo inválido.");}finally{setBusy(false);}}
 async function consult(){
  if(!account||account!==linkedAccount||!from||!to||!window.confirm("Consultar extrato da conta vinculada no adaptador autorizado? Nenhum pagamento será realizado."))return;
  clear();setBusy(true);
  try{const r=await fetch("/api/automation/bank-statement",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({accountId:account,from,to,confirm:true})});const b=await r.json();if(!r.ok)throw Error(b.error);loadStatement(b.rows);setPartial(b.partial===true);setMessage(b.partial?"Consulta parcial. Somente conferência; solicite um período menor antes de conciliar.":"Extrato recebido. Confira a conta e os lançamentos.");
  }catch(e){setMessage(e instanceof Error?e.message:"Consulta não confirmada.");}finally{setBusy(false);}
 }
 async function search(){setBusy(true);setPreview(null);setMessage("");try{const r=await fetch("/api/automation/backoffice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation:"batch_preview",account,rows})});const b=await r.json();if(!r.ok)throw Error(b.error);setPreview(b.preview);setReferences({...importedReferences});}catch(e){setMessage(e instanceof Error?e.message:"Consulta não confirmada.");}finally{setBusy(false);}}
 const [references,setReferences]=useState<Record<number,string>>({}),[confirmation,setConfirmation]=useState<{line:number;idempotencyKey:string;movementId:string;reference:string;accountId:string;row:BankRow}|null>(null);
 async function confirmLine(line:Preview){
  const row=rows[line.line_no-1],candidate=line.candidates[0],reference=bankReference(references[line.line_no]);
  if(partial||line.status!=="unique"||!row||!candidate||!reference||!account)return;
  const cmd=confirmation??{line:line.line_no,idempotencyKey:crypto.randomUUID(),movementId:candidate.movement_id,reference,accountId:account,row};
  if(confirmation&&confirmation.line!==line.line_no)return;
  if(!window.confirm("Confirma que verificou este lançamento no extrato original? Será registrada somente a conciliação, sem nova baixa ou pagamento."))return;
  setConfirmation(cmd);setBusy(true);setMessage("");
  try{
   const r=await fetch("/api/operations",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"reconcile",idempotencyKey:cmd.idempotencyKey,data:{movementId:cmd.movementId,accountId:cmd.accountId,reference:cmd.reference,date:cmd.row.date,bankEvidence:cmd.row}})});
   const b=await r.json();if(!r.ok||b.saved!==true)throw Error(b.error||"Confirmação não verificada.");
   setConfirmation(null);setPreview(null);setReferences({});setImportedReferences(old=>Object.fromEntries(Object.entries(old).filter(([i])=>Number(i)!==cmd.line).map(([i,v])=>[Number(i)>cmd.line?Number(i)-1:Number(i),v])));setRows(old=>old.filter((_,i)=>i!==cmd.line-1));setMessage("Conciliação registrada no Financeiro. Confira novamente os lançamentos restantes.");
  }catch(e){setMessage((e instanceof Error?e.message:"Falha na confirmação.")+" Consulte o Financeiro antes de repetir. A mesma solicitação será reutilizada.");}
  finally{setBusy(false);}
 }
 const brl=(v:number|string)=>Number(v).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 return <section className={styles.panel}><h2>Importar extrato para conferência</h2><p>CSV (até 64 KB) ou OFX bancário BRL de conta única (até 256 KB), até 100 lançamentos. CSV: cabeçalho data;valor, datas DD/MM/AAAA ou AAAA-MM-DD. OFX: referência FITID. Confirme que a conta selecionada corresponde ao extrato original. Use valores positivos para entradas e negativos para saídas. Não envie outras colunas ou dados bancários sensíveis. Nenhuma baixa ou conciliação é registrada automaticamente. Correspondências únicas podem ser confirmadas individualmente após conferência do extrato original.</p>
 <label>Conta<select disabled={busy||!!confirmation} value={account} onChange={e=>{setAccount(e.target.value);clear();}}><option value="">Selecione</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
 <label>Extrato CSV ou OFX<input key={account} disabled={busy||!!confirmation||!account} type="file" accept=".csv,.ofx,text/csv" onChange={e=>void open(e.target.files?.[0])}/></label><details><summary>Consultar extrato pelo adaptador bancário</summary><p>{linkedAccount?"Uma conta vinculada está configurada. Selecione essa conta; o período deve ter até sete dias.":"Adaptador não configurado ou conta vinculada indisponível."}</p><label>De<input type="date" value={from} disabled={busy||!!confirmation} onChange={e=>setFrom(e.target.value)}/></label><label>Até<input type="date" value={to} disabled={busy||!!confirmation} onChange={e=>setTo(e.target.value)}/></label><button disabled={busy||!!confirmation||!linkedAccount||account!==linkedAccount||!from||!to} onClick={()=>void consult()}>Consultar extrato autorizado</button></details><p>{rows.length} lançamento(s) preparados. {partial?"Resultado parcial — confirmação desabilitada.":""}</p><button disabled={busy||!!confirmation||!account||!rows.length} onClick={()=>void search()}>Conferir lote</button>{confirmation&&<button disabled={busy} onClick={()=>{setConfirmation(null);setPreview(null);setMessage("Solicitação local encerrada. Confira o Financeiro e consulte o lote novamente antes de nova tentativa.");}}>Encerrar tentativa local e conferir</button>}{message&&<p role="alert" className={styles.foot}>{message}</p>}
 {preview&&<><div className={styles.metrics}>{["unique","ambiguous","none"].map(k=><article key={k}><strong>{preview.filter(r=>r.status===k).length}</strong><span>{labels[k]}</span></article>)}</div>{preview.map(p=><article key={p.line_no} className={styles.run}><div><b>Lançamento {p.line_no} • {rows[p.line_no-1]?.date} • {brl(rows[p.line_no-1]?.amount??0)}</b><p>{labels[p.status]}</p>{p.candidates.length>50?<p>Mais de 50 candidatos; refine a conferência no Financeiro.</p>:p.candidates.map(c=><p key={c.movement_id}>{c.title} • {c.movement_date} • {brl(c.amount)} • {c.movement_id}</p>)}{p.status==="unique"&&!partial&&<><label>Identificador único do lançamento no extrato<input maxLength={200} disabled={busy||!!confirmation} value={references[p.line_no]??""} onChange={e=>setReferences(v=>({...v,[p.line_no]:e.target.value}))}/></label><button disabled={busy||!bankReference(references[p.line_no])||(!!confirmation&&confirmation.line!==p.line_no)} onClick={()=>void confirmLine(p)}>{confirmation?.line===p.line_no?"Reconsultar confirmação":"Confirmar conciliação"}</button></>}</div></article>)}<p>Confirme somente após conferir o extrato original. Casos ambíguos permanecem para revisão no Financeiro.</p></>}</section>;
}
