"use client";
import {useEffect,useState} from "react";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
type Account={channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean;label?:string};
export function useWhatsAppAccounts(companyId:string){
 const [version,bump]=useState(0);
 const [state,setState]=useState<{companyId:string;accounts:Account[]}>({companyId:"",accounts:[]});
 useEffect(()=>{
  if(!companyId)return;
  const controller=new AbortController();
  const refresh=()=>void fetch("/api/atendimento/whatsapp-contas",{cache:"no-store",signal:controller.signal,headers:{"X-Proar-Company-ID":companyId}})
   .then(async res=>{if(!res.ok)throw Error();const data=await res.json();if(!Array.isArray(data.accounts))throw Error();if(!controller.signal.aborted)setState({companyId,accounts:data.accounts});})
   .catch(()=>{if(!controller.signal.aborted)setState({companyId,accounts:[]});});
  refresh();const timer=window.setInterval(refresh,60_000);return()=>{controller.abort();window.clearInterval(timer);};
 },[companyId,version]);
 return {accounts:state.companyId===companyId?state.accounts:[],refresh:()=>bump(v=>v+1)};
}
export function formatWhatsAppNumber(number?:string){
 if(!number)return "Número não confirmado";
 const m=/^55(\d{2})(\d{4,5})(\d{4})$/.exec(number);
 return m?'('+m[1]+') '+m[2]+'-'+m[3]:'+'+number;
}
