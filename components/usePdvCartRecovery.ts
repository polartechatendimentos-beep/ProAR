"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {newPdvDraftId,pdvCartBackupPrefix,purgeExpiredPdvCartBackups,readPdvCartBackups,removePdvCartBackup,writePdvCartBackup,type PdvCartBackup} from "@/lib/pdv-offline";
import type {PdvPriceTable} from "@/lib/pdv-price-tables";

type RecoveryLine={id:string;quantity:number};
export function usePdvCartRecovery(scope:string,enabled:boolean,lines:RecoveryLine[],table:PdvPriceTable){
  const active=useRef<{prefix:string;id:string}|null>(null);
  const [snapshot,setSnapshot]=useState<{prefix:string;rows:PdvCartBackup[];error:boolean}>({prefix:"",rows:[],error:false});
  let prefix="";
  if(enabled)try{prefix=pdvCartBackupPrefix(scope);}catch{/* only identified operators can keep a backup */}
  const refresh=useCallback(()=>{
    if(!prefix)return;
    try{setSnapshot({prefix,rows:readPdvCartBackups(localStorage,prefix),error:false});}
    catch{setSnapshot({prefix,rows:[],error:true});}
  },[prefix]);
  useEffect(()=>{
    if(!prefix)return;
    try{purgeExpiredPdvCartBackups(localStorage,prefix);}catch{/* storage failure is shown by refresh */}
    refresh();
    const changed=(event:StorageEvent)=>{if(!event.key||event.key.startsWith(prefix))refresh();};
    window.addEventListener("storage",changed);
    return()=>window.removeEventListener("storage",changed);
  },[prefix,refresh]);

  useEffect(()=>{
    if(!prefix)return;
    if(active.current?.prefix!==prefix)active.current=null;
    if(!lines.length){
      if(active.current){try{removePdvCartBackup(localStorage,prefix,active.current.id);}catch{/* keep original recoverable copy */}
        active.current=null;refresh();}
      return;
    }
    try{
      const id=active.current?.id??newPdvDraftId();
      writePdvCartBackup(localStorage,prefix,id,lines,table);
      active.current={prefix,id};
    }catch{setSnapshot(prior=>({prefix,rows:prior.prefix===prefix?prior.rows:[],error:true}));}
  },[prefix,lines,table,refresh]);

  function currentId(){return active.current?.prefix===prefix?active.current.id:undefined;}
  function adopt(id:string){if(prefix)active.current={prefix,id};}
  function discard(id:string){
    if(!prefix)return;
    try{removePdvCartBackup(localStorage,prefix,id);if(currentId()===id)active.current=null;refresh();}
    catch{setSnapshot(prior=>({prefix,rows:prior.prefix===prefix?prior.rows:[],error:true}));}
  }
  function clear(){const id=currentId();if(id)discard(id);}
  function detach(){active.current=null;refresh();}
  return {rows:snapshot.prefix===prefix?snapshot.rows:[],error:snapshot.prefix===prefix&&snapshot.error,currentId,adopt,discard,clear,detach};
}
