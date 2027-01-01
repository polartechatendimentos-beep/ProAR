"use client";
import {use,useEffect,useState} from "react";
type Tier={tier:string;label:string;total:number;discount:number;surcharge:number;otherCharges:number;items:{description:string;quantity:number;unitValue:number;total:number}[]};
type Offer={companyName:string;companyPhone?:string;companyCnpj?:string;client:string;reference:string;validUntil:string;paymentMethod:string;notes:string;version:string;releaseRevision:number;options:Tier[];decision:null|{decision:string;name:string;at:string;label?:string;total?:number}};
const money=(value:number)=>value.toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const day=(v:string)=>v.slice(0,10).split("-").reverse().join("/");
export default function PublicOptions({params}:{params:Promise<{token:string}>}){
 const {token}=use(params),[offer,setOffer]=useState<Offer|null>(null),[error,setError]=useState(""),[tier,setTier]=useState(""),[name,setName]=useState(""),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false);
 useEffect(()=>{let active=true;fetch("/api/budget-link?optionToken="+encodeURIComponent(token),{cache:"no-store",referrerPolicy:"no-referrer"}).then(async r=>{const data=await r.json();if(!r.ok)throw Error(data.error);return data.offer;}).then(data=>{if(active)setOffer(data);}).catch(()=>{if(active)setError("Proposta indisponível. Solicite o link vigente à empresa.");});return ()=>{active=false;};},[token]);
 async function send(decision:"Aprovado"|"Recusado"){
  if(!offer||offer.decision||busy||!confirmed||name.trim().length<3||decision==="Aprovado"&&!tier||decision==="Recusado"&&tier)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/budget-link",{method:"POST",headers:{"Content-Type":"application/json"},referrerPolicy:"no-referrer",body:JSON.stringify({optionToken:token,version:offer.version,releaseRevision:offer.releaseRevision,decision,name,selectedTier:tier||null,confirmed:true})}),data=await r.json();
   if(!r.ok||data.saved!==true||!data.offer?.decision)throw Error(data.error||"Resposta não confirmada.");
   setOffer(data.offer);setConfirmed(false);
  }catch(reason){setError(reason instanceof Error?reason.message:"Resposta não confirmada.");setConfirmed(false);}finally{setBusy(false);}
 }
 return <main className="option-public"><meta name="robots" content="noindex,nofollow,noarchive"/><meta name="referrer" content="no-referrer"/>
 <style>{`
 .option-public{min-height:100vh;background:#eef3f9;color:#0b2545;padding:24px 14px 48px;font-family:Inter,Arial,sans-serif}.op-wrap{max-width:1120px;margin:auto}.op-head{background:#0b375a;color:white;padding:22px;border-radius:14px}.op-head h1{font-size:22px;margin:0 0 6px}.op-head p{margin:4px 0}.op-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,280px),1fr));gap:12px;margin:16px 0}.op-tier{background:white;border:2px solid #ccd8e4;border-radius:12px;padding:16px;min-width:0}.op-tier:has(input:checked){border-color:#087ba9;background:#f0faff}.op-tier label{display:flex;gap:8px;align-items:center;font-size:18px;font-weight:700}.op-tier ul{padding:0;list-style:none}.op-tier li{border-top:1px solid #dce6ee;padding:9px 0;overflow-wrap:anywhere}.op-tier li small{display:block;color:#405a71}.op-total{font-size:22px;font-weight:800;color:#065f82}.op-form{display:grid;gap:10px;background:white;padding:16px;border-radius:12px}.op-form input[type=text]{width:100%;min-height:44px;padding:8px;border:1px solid #aabccb;border-radius:8px;color:#0b2545;background:white}.op-actions{display:flex;gap:10px;flex-wrap:wrap}.op-actions button{min-height:44px;padding:10px 16px;background:#065f82;color:white;border:0;border-radius:8px;font-weight:bold}.op-actions button:disabled{opacity:.5}.op-info{padding:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.op-alert{background:#fff4e5;color:#854b12;padding:12px;border-radius:8px}.op-result{background:#e4f5ec;color:#14532d;padding:16px;border-radius:10px}
 `}</style><div className="op-wrap">
 {!offer&&!error&&<p>Carregando alternativas...</p>}
 {offer&&<><header className="op-head"><h1>Orçamento · {offer.companyName}</h1><p>Para {offer.client} {offer.reference&&"· "+offer.reference}</p><p>Válido até {day(offer.validUntil)} · {offer.paymentMethod}</p>{offer.companyPhone&&<p>Contato: {offer.companyPhone}</p>}</header>
 <div className="op-info">{offer.decision?"Alternativas da proposta":"Compare as opções e escolha a que melhor atende à sua necessidade."}</div>
 <div className="op-grid">{offer.options.map(option=><section className="op-tier" key={option.tier}><label>{!offer.decision&&<input type="radio" name="option" value={option.tier} checked={tier===option.tier} disabled={busy} onChange={()=>{setTier(option.tier);setConfirmed(false);}}/>}{option.label}</label><ul>{option.items.map((item,i)=><li key={i}><strong>{item.description}</strong><small>{item.quantity.toLocaleString("pt-BR")} × {money(item.unitValue)} · {money(item.total)}</small></li>)}</ul>{option.discount>0&&<p>Desconto: {money(option.discount)}</p>}{option.surcharge>0&&<p>Acréscimo: {money(option.surcharge)}</p>}{option.otherCharges!==0&&<p>Outros ajustes: {money(option.otherCharges)}</p>}<p className="op-total">{money(option.total)}</p></section>)}</div>
 {offer.notes&&<p className="op-info">{offer.notes}</p>}
 {offer.decision?<div className="op-result" role="status">Resposta registrada por {offer.decision.name} em {day(offer.decision.at)}. {offer.decision.decision==="Aprovado"?<>Alternativa {offer.decision.label} aprovada: {money(offer.decision.total!)}. A equipe dará continuidade; nenhum horário foi reservado.</>:"Proposta recusada. Obrigado pelo retorno."}</div>:<form className="op-form" onSubmit={e=>{e.preventDefault();void send("Aprovado");}}>
 <label>Seu nome<input type="text" autoComplete="name" value={name} maxLength={120} disabled={busy} onChange={e=>setName(e.target.value)}/></label>
 {tier&&<button type="button" disabled={busy} onClick={()=>{setTier("");setConfirmed(false);}}>Limpar escolha</button>}
 <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> Li os valores e condições desta versão e confirmo minha decisão.</label>
 <div className="op-actions"><button type="submit" disabled={busy||!confirmed||!tier||name.trim().length<3}>Aprovar alternativa</button><button type="button" disabled={busy||!confirmed||Boolean(tier)||name.trim().length<3} onClick={()=>void send("Recusado")}>Recusar proposta</button></div></form>}</>}
 {error&&<p className="op-alert" role="alert">{error}</p>}</div></main>;
}
