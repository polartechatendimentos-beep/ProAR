"use client";
import {useState} from "react";
export function LegacyGroupAudit({companyId,phone,channel}:{companyId:string;phone:string;channel:string}){
 const [busy,setBusy]=useState(false),[status,setStatus]=useState("");
 async function check(){setBusy(true);setStatus("");try{
  const query=new URLSearchParams({phone,channel});
  const res=await fetch("/api/whatsapp/legacy-group-audit?"+query,{cache:"no-store",headers:{"X-Proar-Company-ID":companyId}});
  const result=await res.json();if(!res.ok)throw Error(result.error||"Consulta indisponível.");
  setStatus(result.checked+" de "+result.totalLegacy+" mensagens antigas consultadas · "+result.confirmed+" comprovadamente de grupo · "+result.failed+" consultas indisponíveis. Nenhum registro alterado.");
 }catch(error){setStatus(error instanceof Error?error.message:"Falha na consulta.");}finally{setBusy(false);}}
 return <section><button type="button" disabled={busy} onClick={()=>void check()}>{busy?"Conferindo…":"Conferir mensagens antigas de grupo"}</button>{status&&<p role="status">{status}</p>}<small>Consulta até 8 entradas antigas. Não move nem apaga mensagens.</small></section>;
}
