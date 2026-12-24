"use client";
import {useEffect,useState} from "react";
import {chatUnread,type ChatConversation} from "@/lib/chatdesk-local";
import {confirmedInboxAccounts} from "@/lib/whatsapp-inbox-navigation";
import type {InboxWhatsAppChannel} from "@/lib/whatsapp-multi-inbox";
type Account={channel:InboxWhatsAppChannel;accountNumber?:string;conflict?:boolean};
type Indicator={count:number;partial:boolean};
export function useWhatsAppQueueIndicators(companyId:string,accounts:Account[]){
 const signature=JSON.stringify(confirmedInboxAccounts(accounts).filter(a=>a.channel!=="principal").map(a=>[a.channel,a.accountNumber]));
 const scope=companyId+":"+signature;
 const [snapshot,setSnapshot]=useState<{scope:string;counts:Record<string,Indicator>}>({scope:"",counts:{}});
 useEffect(()=>{
  if(!companyId)return;
  const controller=new AbortController();let pending=false;
  const channels=JSON.parse(signature) as Array<["2"|"3"|"4",string]>;
  const load=async()=>{
   if(pending||document.visibilityState==="hidden")return;
   pending=true;
   try{
    const pairs=await Promise.all(channels.map(async ([channel]):Promise<[string,Indicator]|null>=>{
     try{
      const result=await fetch("/api/whatsapp/channels/"+channel+"?offset=0",{headers:{"X-Proar-Company-ID":companyId},cache:"no-store",signal:controller.signal});
      if(!result.ok)return null;
      const data=await result.json() as {items?:ChatConversation[];hasMore?:boolean};
      if(!Array.isArray(data.items))return null;
      const items=data.items.filter(chat=>chat.companyId===companyId&&chat.channelId===channel);
      return [channel,{count:items.filter(chatUnread).length,partial:Boolean(data.hasMore)}];
     }catch{return null;}
    }));
    if(!controller.signal.aborted)setSnapshot({scope,counts:Object.fromEntries(pairs.filter((pair):pair is [string,Indicator]=>pair!==null))});
   }finally{pending=false;}
  };
  const update=()=>void load();
  update();const timer=window.setInterval(update,60000);document.addEventListener("visibilitychange",update);
  return()=>{controller.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",update);};
 },[companyId,signature,scope]);
 return snapshot.scope===scope?snapshot.counts:{};
}
