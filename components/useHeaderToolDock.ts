"use client";
import {useEffect,useState} from "react";

/** The full ERP reserves an unobstructed place for contextual tools. Other
 * shells keep their own existing launchers. The host can appear after login. */
export function useHeaderToolDock(id:string){
 const [host,setHost]=useState<HTMLElement|null>(null);
 useEffect(()=>{
  let previous:HTMLElement|null=null;
  const sync=()=>{
   const next=document.getElementById(id);
   if(next===previous)return;
   previous=next;setHost(next);
  };
  sync();
  const observer=new MutationObserver(sync);
  observer.observe(document.body,{childList:true,subtree:true});
  return()=>observer.disconnect();
 },[id]);
 return host;
}
