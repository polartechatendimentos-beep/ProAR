"use client";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Building2, CalendarDays, Link2, Wrench } from "lucide-react";
import styles from "../app/atendimento/workspace.module.css";
export type ChatdeskContextOrder = {id:string;service?:string;status?:string;date?:string;time?:string;unit?:string;sector?:string;room?:string;tech?:string;late?:boolean};
type Order = ChatdeskContextOrder;
type Context = { customer: {id:string;name:string;address?:string;phone?:string}|null;ambiguous:boolean;orderCount:number;equipmentCount:number;orders:Order[];upcoming:Order[];units:string[];equipmentOptions:{id:string;name?:string;serialNumber?:string}[];filteredOrderCount:number;lateCount?:number;linkedOrder?:Order|null;equipment:{id:string;name?:string;brand?:string;model?:string;capacityBtus?:number;serialNumber?:string}[] };
export function ChatdeskCustomerContext({companyId,phone,onAction,linkedOrderId="",onLinkOrder,onLinkedOrder,linkBusy=false}:{companyId:string;phone:string;onAction:()=>void;linkedOrderId?:string;onLinkOrder?:(orderId:string)=>void;onLinkedOrder?:(order:Order|null)=>void;linkBusy?:boolean}) {
  const [data,setData] = useState<Context|null>(null);
  const [error,setError] = useState("");
  const [unit,setUnit] = useState("");
  const [equipmentId,setEquipmentId] = useState("");
  const [loadedFilter,setLoadedFilter] = useState("");
  const linkedCallback = useRef(onLinkedOrder);
  useEffect(()=>{linkedCallback.current=onLinkedOrder;},[onLinkedOrder]);
  const query = new URLSearchParams({contextPhone:phone,unit,equipmentId,linkedOrderId}).toString();
  useEffect(()=>{
    setError("");
    const controller=new AbortController();
    void fetch(`/api/atendimento/acoes?${query}`,{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal}).then(async response=>{const result=await response.json();if(!response.ok||!result.context)throw new Error(result.error||"Ficha indisponível.");return result.context;}).then(result=>{if(!controller.signal.aborted){setData(result);setLoadedFilter(query);linkedCallback.current?.(result.linkedOrder??null);}}).catch(error=>{if(!controller.signal.aborted)setError(error instanceof Error?error.message:"Ficha indisponível.");});
    return()=>controller.abort();
  },[companyId,query]);
  const orderRow=(order:Order)=><article key={order.id} data-late={order.late?"true":undefined}><b>{order.id}{order.late&&<em className={styles.contextLateTag}>Atrasada</em>}{order.id===linkedOrderId&&<em className={styles.contextLinkedTag}>Nesta conversa</em>}</b><span>{order.service}</span><small>{[order.unit,order.sector,order.room].filter(Boolean).join(" • ")||"Unidade não informada"} • {order.date?.split("-").reverse().join("/")} {order.time} • {order.status}{order.tech?` • ${order.tech}`:""}</small>{onLinkOrder&&order.id!==linkedOrderId&&<button type="button" className={styles.contextLinkButton} disabled={linkBusy} onClick={()=>onLinkOrder(order.id)}><Link2 size={13} aria-hidden="true"/> Vincular a esta conversa</button>}</article>;
  return <section className={styles.customerContext} aria-label="Ficha do cliente"><span className={styles.eyebrow}><Building2 size={13}/> FICHA DO CLIENTE</span>{error?<p role="alert">{error}</p>:!data?<p>Consultando cadastro e histórico…</p>:data.customer?<><h3>{data.customer.name}</h3><small>{data.customer.id}</small><p>{data.customer.address||"Endereço não informado."}</p><div className={styles.contextStats}><span><Wrench size={13}/>{data.equipmentCount} equipamento(s)</span><span><CalendarDays size={13}/>{data.orderCount} OS</span></div>{Boolean(data.lateCount)&&<p className={styles.contextLate} role="status"><AlertTriangle size={13} aria-hidden="true"/> {data.lateCount} OS atrasada(s) deste cliente. Confira antes de prometer um novo horário.</p>}{data.units.length>0 && <label>Unidade<select value={unit} onChange={event=>setUnit(event.target.value)}><option value="">Todas as unidades</option>{data.units.map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
    {data.equipmentOptions.length>0 && <label>Equipamento<select value={equipmentId} onChange={event=>setEquipmentId(event.target.value)}><option value="">Todos os equipamentos</option>{data.equipmentOptions.map(item=><option key={item.id} value={item.id}>{[item.name||item.id,item.serialNumber].filter(Boolean).join(" • ")}</option>)}</select></label>}
    {loadedFilter!==query?<p role="status">Atualizando o histórico…</p>:<>
      <details open><summary>Próximas visitas</summary>{data.upcoming.length?data.upcoming.map(orderRow):<p>Nenhuma visita com data e horário para esta seleção.</p>}</details>
      <details><summary>Ordens de serviço • {data.filteredOrderCount} encontrada(s)</summary>{data.orders.length?data.orders.map(orderRow):<p>Nenhuma OS para esta seleção.</p>}{data.filteredOrderCount>data.orders.length && <p>Mostrando as cinco OS mais recentes desta seleção.</p>}</details>
    </>}<details><summary>Equipamentos • até 5 registros</summary>{data.equipment.length?data.equipment.map(item=><article key={item.id}><b>{item.name||item.id}</b><span>{[item.brand,item.model,item.capacityBtus?`${item.capacityBtus} BTUs`:""].filter(Boolean).join(" • ")}</span>{item.serialNumber&&<small>Série: {item.serialNumber}</small>}</article>):<p>Nenhum equipamento disponível ao seu perfil.</p>}</details></>:<p>{data.ambiguous?"Mais de um cadastro usa este telefone. Confira o cliente em Ações no sistema.":"Cadastro não localizado para este telefone. Você pode consultar ou iniciar um cadastro."}</p>}<button onClick={onAction}>{data?.customer?"Consultar ou agendar atendimento":"Consultar ou cadastrar cliente"}</button></section>;
}
