"use client";
import { useEffect, useState } from "react";
import { LockKeyhole } from "lucide-react";
import { SESSION_LOCK_EVENT, lockProarSession } from "@/lib/client-session-lock";

export function SessionLockButton() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  return <div className="proar-session-lock"><button type="button" className="header-tool-button" aria-label="Bloquear sistema ou trocar usuário" title="Bloquear sistema ou trocar usuário" disabled={busy} onClick={async()=>{
    setBusy(true);setError("");
    try { await lockProarSession(); } catch {setError("Não foi possível bloquear. Tente novamente com conexão.");setBusy(false);}
  }}><LockKeyhole size={16} aria-hidden="true"/></button>
  {error&&<span className="proar-session-lock-error" role="alert">{error}</span>}</div>;
}

export function SessionLockListener() {
  useEffect(()=>{
    let initial: string|null = null;
    try{initial=localStorage.getItem(SESSION_LOCK_EVENT);}catch{}
    const check = () => {
      try { if(localStorage.getItem(SESSION_LOCK_EVENT)!==initial) window.location.replace("/"); } catch {}
    };
    const storage = (event: StorageEvent) => { if(event.key===SESSION_LOCK_EVENT) check(); };
    const restore = (event: PageTransitionEvent) => { if(event.persisted) check(); };
    window.addEventListener("storage",storage);
    window.addEventListener("pageshow",restore);
    return ()=>{window.removeEventListener("storage",storage);window.removeEventListener("pageshow",restore);};
  },[]);
  return null;
}
