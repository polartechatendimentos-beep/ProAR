"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import {ChatGPTAssistant} from "./ChatGPTAssistant";
type Identity={companyId:string;username:string};
export function isGlobalAssistantPath(path:string){return ["/atendimento","/mobile","/automacoes"].some(route=>path===route||path.startsWith(route+"/"));}
export function GlobalProarAssistant(){
 const path=usePathname(),eligible=isGlobalAssistantPath(path||"");
 const [identity,setIdentity]=useState<{path:string;user:Identity}|null>(null);
 useEffect(()=>{
  if(!eligible)return;
  let active=true;let controller:AbortController|null=null;
  const read=async()=>{
   controller?.abort();const current=new AbortController();controller=current;
   try{const response=await fetch("/api/proar-internal-assistant",{cache:"no-store",signal:current.signal});const data=await response.json();
    if(!active||current.signal.aborted)return;
    if(!response.ok||typeof data.companyId!=="string"||typeof data.username!=="string")setIdentity(null);
    else setIdentity({path:path||"",user:{companyId:data.companyId,username:data.username}});
   }catch{if(active&&!current.signal.aborted)setIdentity(null);}
  };
  void read();const timer=window.setInterval(read,60_000);window.addEventListener("focus",read);
  return()=>{active=false;controller?.abort();window.clearInterval(timer);window.removeEventListener("focus",read);};
 },[path,eligible]);
 if(!eligible||identity?.path!==path)return null;
 return <ChatGPTAssistant key={JSON.stringify([identity.user.companyId,identity.user.username])} companyId={identity.user.companyId}/>;
}
