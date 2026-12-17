'use client';
import {useEffect,useState} from "react";
import {desktopOfflineDeadline,type OfflineShellStatus} from "@/lib/offline-readiness";
import {readDesktopAccessCache} from "@/lib/desktop-access-cache";
import {checkSystemShell} from "@/lib/mobile-shell";
import {pdvDraftKey,readPdvDrafts} from "@/lib/pdv-offline";
import {OfflineReadinessPanel} from "./OfflineReadinessPanel";
type User={username:string;role?:string;companyId?:string;permissions?:string[];entitledModules?:string[]};
export function DesktopOfflineReadiness({company,user,online,preparing,updatedAt,catalog,orders,showSales,quietWhenReady=false,onPrepare}:{company:string;user:User;online:boolean;preparing:boolean;updatedAt:string;catalog:number|null;orders:number|null;showSales:boolean;quietWhenReady?:boolean;onPrepare:()=>void}){
 const [observed,setObserved]=useState<{shell:OfflineShellStatus;deadline:number|null;stamp?:number;sales:number|null}>({shell:"unknown",deadline:null,sales:null});
 useEffect(()=>{
  let active=true;
  async function refresh(){
   let deadline:null|number=null,stamp:number|undefined,sales:number|null=null;
   try{
    deadline=desktopOfflineDeadline(localStorage,company,user);
    const snapshot=readDesktopAccessCache(localStorage,company,user);
    stamp=snapshot?Date.parse(snapshot.stamp):undefined;
    if(showSales)sales=readPdvDrafts(localStorage,pdvDraftKey(company,user.username)).length;
   }catch{}
   const shell=await checkSystemShell()?"ready":"unavailable";
   if(active)setObserved({shell,deadline,stamp,sales});
  }
  void refresh();
  const timer=setInterval(()=>void refresh(),15000);
  window.addEventListener("focus",refresh);window.addEventListener("storage",refresh);
  return()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);window.removeEventListener("storage",refresh);};
 },[company,user,online,preparing,updatedAt,showSales]);
 return <OfflineReadinessPanel shell={observed.shell} deadline={observed.deadline} hasCopy={Boolean(observed.stamp)} preparedAt={observed.stamp} online={online} busy={preparing} quietWhenReady={quietWhenReady} onPrepare={onPrepare}
 groups={[{label:"Alterações aguardando sincronização",count:catalog},{label:"Ordens de serviço em rascunho",count:orders},...(showSales?[{label:"Vendas em rascunho no PDV",count:observed.sales}]:[])]}/>;
}
