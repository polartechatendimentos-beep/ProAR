"use client";
import {useEffect,useRef,useState} from "react";
import type {MobileFieldOrder} from "@/lib/mobile-field";
import type {FieldCatalogKind,FieldCatalogReceipt,FieldServiceOption} from "@/lib/mobile-service-catalog";
import styles from "./ProARFieldMobile.module.css";
export function FieldServicePicker({order,busy,online,receipt,send,refresh}:{order:MobileFieldOrder;busy:boolean;online:boolean;receipt?:FieldCatalogReceipt;refresh:()=>Promise<void>;send:(action:string,data:Record<string,unknown>)=>Promise<void>}){
 const [query,setQuery]=useState(""),[services,setServices]=useState<FieldServiceOption[]>([]),[selected,setSelected]=useState(""),[quantity,setQuantity]=useState("1"),[loading,setLoading]=useState(false),[error,setError]=useState(""),[total,setTotal]=useState<number|null>(null),[offset,setOffset]=useState(0),[hasMore,setHasMore]=useState(false),[loadedQuery,setLoadedQuery]=useState("");
 const [kind,setKind]=useState<FieldCatalogKind>(receipt?.kind??"Serviço");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>{request.current?.abort();request.current=null;},[]);
 async function load(q:string,start=0,type=kind){
  request.current?.abort();const controller=new AbortController();request.current=controller;
  setLoading(true);setError("");setSelected("");
  try{
   if(!navigator.onLine)throw new Error("Conecte à internet para carregar os itens cadastrados.");
   const params=new URLSearchParams({orderId:order.id,view:type==="Produto"?"product-catalog":"service-catalog",q,offset:String(start)});
   const response=await fetch("/api/mobile/orders?"+params,{cache:"no-store",signal:controller.signal});
   const body=await response.json();if(!response.ok)throw new Error(body.error||"Não foi possível carregar os serviços.");
   if(request.current!==controller||controller.signal.aborted)return;
   if(!Array.isArray(body.services))throw new Error("Resposta do catálogo inválida.");
   setServices(body.services);setTotal(body.total);setOffset(body.offset);setHasMore(body.hasMore===true);setLoadedQuery(q);
  }catch(e){if(!controller.signal.aborted&&request.current===controller){setServices([]);setTotal(null);setError(e instanceof Error?e.message:"Falha ao carregar serviços.");}}
  finally{if(request.current===controller&&!controller.signal.aborted)setLoading(false);}
 }
 const amount=Number(quantity.trim().replace(",","."));
 const applied=[...(order.appliedServices||[]).map(item=>({...item,kind:"Serviço" as const})),...(order.appliedMaterials||[]).map(item=>({...item,kind:"Produto" as const}))];
 if(receipt&&!applied.some(item=>item.id===receipt.id&&item.kind===receipt.kind))applied.push(receipt);
 const included=applied.some(item=>item.kind===kind&&item.id===selected);
 async function add(){
  setError("");
  try{await send(kind==="Produto"?"add-product":"add-service",{serviceId:selected,quantity:amount});setSelected("");setQuantity("1");}
  catch(cause){setError(cause instanceof Error?cause.message:"Não foi possível incluir o item na OS.");}
 }
 return <details open={receipt?true:undefined} className={styles.journeyPanel} onToggle={e=>{if(e.currentTarget.open&&total===null&&!loading&&online)void load(query);}}>
  <summary>Itens e serviços da OS • {applied.length}</summary>
  {receipt&&<p role="status" className={styles.syncBanner}>{receipt.name} incluído na OS com sucesso.</p>}
  {applied.map((item,index)=><p key={item.kind+":"+(item.id||index)}><strong>{item.name}</strong> • {item.kind} • Quantidade: {item.quantity.toLocaleString("pt-BR")}</p>)}
  {!applied.length&&<p>Nenhum item do catálogo incluído nesta OS.</p>}
  {!online&&<p role="status">Conecte à internet para incluir itens. Os registros do atendimento ficam no rascunho.</p>}
  <div role="group" aria-label="Tipo de item">{(["Serviço","Produto"] as const).map(type=><button key={type} type="button" aria-pressed={type===kind} className={styles.secondaryAction} disabled={busy||!online} onClick={()=>{setKind(type);void load(query,0,type);}}>{type}</button>)}</div>
  <label className={styles.formLabel}>Buscar item cadastrado<input value={query} maxLength={120} onChange={e=>setQuery(e.target.value)} placeholder="Nome ou código" disabled={!online}/></label>
  <button type="button" className={styles.secondaryAction} disabled={loading||busy||!online} onClick={()=>void load(query)}>Buscar no catálogo</button>
  {loading&&<p role="status">Carregando catálogo…</p>}{error&&<p role="alert" className={styles.warning}>{error}</p>}
  {error.startsWith("A OS mudou")&&<button type="button" className={styles.secondaryAction} disabled={busy} onClick={()=>void refresh().catch(()=>setError("Não foi possível atualizar sem preservar o rascunho. Mantenha a OS aberta."))}>Atualizar dados da OS</button>}
  {total!==null&&<p>{total} item(ns) encontrado(s){total>0?` • exibindo ${offset+1} a ${offset+services.length}`:""}</p>}
  <label className={styles.formLabel}>Item do catálogo<select value={selected} disabled={busy||loading||!online||services.length===0} onChange={e=>setSelected(e.target.value)}><option value="">Selecione um item</option>{services.map(item=><option key={item.id} value={item.id}>{item.name} • {item.id}</option>)}</select></label>
  <div>{offset>0&&<button type="button" className={styles.secondaryAction} disabled={loading||busy||!online} onClick={()=>void load(loadedQuery,Math.max(0,offset-50))}>Página anterior</button>}{hasMore&&<button type="button" className={styles.secondaryAction} disabled={loading||busy||!online} onClick={()=>void load(loadedQuery,offset+50)}>Próxima página</button>}</div>
  <label className={styles.formLabel}>Quantidade<input inputMode="decimal" maxLength={12} value={quantity} disabled={busy||!online} onChange={e=>setQuantity(e.target.value)}/></label>
  {included&&<p>Este item já está incluído nesta OS.</p>}
  <p>A inclusão não modifica o valor aprovado da OS. O consumo de produtos segue a conferência da ordem.</p>
  <button type="button" className={styles.primaryAction} disabled={busy||loading||!online||!selected||included||!Number.isFinite(amount)||amount<=0||amount>10000} onClick={()=>void add()}>Incluir {kind.toLowerCase()} na OS</button>
 </details>;
}
