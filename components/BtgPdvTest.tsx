"use client";
import {useRef,useState} from "react";
import type {PdvProposal} from "@/lib/pdv-offline";
type Charge={id:string;reference:string;status:string;amountCents:string;emv?:string;qrAvailable?:boolean};
const labels:Record<string,string>={creating:"Criação não concluída",active:"Aguardando teste",paid:"Confirmação SIMULADA — não finalize venda real",review:"Conferir no sandbox",uncertain:"Resultado incerto — não gerar novamente"};
export default function BtgPdvTest({proposal,total,online}:{proposal:PdvProposal;total:number;online:boolean}){
 const [configured,setConfigured]=useState<boolean|null>(null),[charge,setCharge]=useState<Charge|null>(null),[requestId,setRequestId]=useState(""),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const base="/api/automation/btg-pix/pdv-test";
 const brl=(v:number)=>v.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
 async function read(id:string){
 const r=await fetch(base+(id?"?requestId="+encodeURIComponent(id):""),{cache:"no-store"}),b=await r.json();
 if(!r.ok)throw Error(b.error||"Consulta não confirmada.");
 if(id)setCharge(b.charge);else setConfigured(b.configured===true);
 }
 async function run(operation:"config"|"create"|"observe"|"read"){
 if(lock.current||!online)return;
 if(operation==="create"&&!window.confirm("Gerar somente um Pix de homologação do valor integral do carrinho? Não receberá dinheiro, não preencherá o pagamento e não concluirá a venda."))return;
 lock.current=true;setBusy(true);setMessage("");
 let id=requestId;
 try{
 if(operation==="config"){await read("");return;}
 if(operation==="read"){await read(id);return;}
 if(operation==="create"&&!id){id=crypto.randomUUID();setRequestId(id);}
 const testProposal={...proposal,paymentMethod:"PIX",plannedPayments:[{method:"PIX",amount:total}],terms:undefined};
 const r=await fetch(base,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({operation,requestId:id,confirm:true,...(operation==="create"?{proposal:testProposal}:{})})}),b=await r.json();
 if(!r.ok)throw Error(b.error||"Teste não confirmado.");
 await read(id);
 }catch(e){setMessage(e instanceof Error?e.message:"Teste não confirmado.");if(id&&operation!=="read")try{await read(id);}catch{/* retain request identifier, never generate a replacement automatically */}}
 finally{lock.current=false;setBusy(false);}
 }
 return <details><summary>Pix BTG — laboratório de pagamento no PDV</summary><p className="field-hint">SOMENTE TESTE. O valor integral do carrinho é validado no servidor, mas nenhum pagamento é lançado. Não use o QR de homologação com clientes. Confirme pagamentos reais por meio independente antes de finalizar a venda.</p>
 <p>Valor atual do carrinho: <strong>{brl(total)}</strong></p>
 {configured===null&&<button type="button" className="outline-btn" disabled={busy||!online} onClick={()=>void run("config")}>Verificar ambiente de teste</button>}
 {configured===false&&<><p>Sandbox BTG ainda não autorizado.</p><button type="button" className="outline-btn" disabled={busy||!online} onClick={()=>void run("config")}>Verificar novamente</button></>}
 {configured===true&&!requestId&&<button type="button" className="outline-btn" disabled={busy||!online||total<=0} onClick={()=>void run("create")}>Gerar Pix de TESTE</button>}
 {requestId&&<button type="button" className="outline-btn" disabled={busy||!online} onClick={()=>void run("read")}>Consultar registro deste teste</button>}
 {requestId&&!charge&&<p className="field-hint">Se a criação não foi confirmada, consulte o histórico da central Pix antes de iniciar outro teste. Não repita a cobrança.</p>}
 {message&&<p role="status" className="field-hint">{message}</p>}
 {charge&&<div className="panel"><strong>{labels[charge.status]??"Conferir teste"}</strong><p>{charge.reference} • {brl(Number(charge.amountCents)/100)}</p>{Number(charge.amountCents)!==Math.round(total*100)&&<p className="field-hint">O carrinho mudou desde a cobrança de teste. O resultado não representa este carrinho.</p>}
 {charge.status==="active"&&charge.qrAvailable&&<div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={"/api/automation/btg-pix/qr?id="+encodeURIComponent(charge.id)} alt="QR Pix somente de homologação" width={180} height={180} style={{maxWidth:"100%",height:"auto",background:"#fff"}} loading="lazy"/></div>}
 {charge.status==="active"&&charge.emv&&<details><summary>Código somente de teste</summary><textarea readOnly value={charge.emv}/></details>}
 {["active","review"].includes(charge.status)&&<button type="button" className="outline-btn" disabled={busy||!online} onClick={()=>void run("observe")}>Consultar pagamento de teste</button>}
 <p className="field-hint">Nenhum resultado deste laboratório autoriza a conclusão do pedido.</p></div>}
 <p><a href="/automacoes/gestao" target="_blank" rel="noopener noreferrer">Abrir histórico administrativo Pix BTG</a></p></details>;
}
