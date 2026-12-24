"use client";
import {useState} from "react";
import {MapPin,ContactRound} from "lucide-react";
export function WhatsAppShareDraft({disabled,onDraft}:{disabled?:boolean;onDraft:(text:string)=>void}){
 const [mode,setMode]=useState<"location"|"contact">("location"),[first,setFirst]=useState(""),[second,setSecond]=useState(""),[notice,setNotice]=useState("");
 const prepare=()=>{
   if(disabled)return;
   let text="";
   if(mode==="location"){
     const lat=Number(first.replace(",",".")),lon=Number(second.replace(",","."));
     if(!first.trim()||!second.trim()||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180){setNotice("Informe latitude e longitude válidas.");return;}
     text="Localização: https://www.google.com/maps?q="+encodeURIComponent(lat+","+lon);
   }else{
     const phone=second.replace(/\D/g,"");
     if(!first.trim()||!/^\+?[\d\s().-]+$/.test(second)||phone.length<10||phone.length>15){setNotice("Informe nome e telefone com DDD.");return;}
     text="Contato: "+first.trim().slice(0,100)+" — "+second.trim();
   }
   onDraft(text);setNotice("Rascunho preparado. Revise e envie se desejar. Nenhuma mensagem foi enviada.");setFirst("");setSecond("");
 };
 return <details><summary><MapPin size={14}/> <ContactRound size={14}/> Compartilhar localização ou contato</summary><small>Prepara uma mensagem de texto ou link de mapa. Não envia cartão nativo.</small><div role="group" aria-label="Tipo de compartilhamento"><button type="button" aria-pressed={mode==="location"} disabled={disabled} onClick={()=>{setMode("location");setNotice("");setFirst("");setSecond("");}}>Localização</button><button type="button" aria-pressed={mode==="contact"} disabled={disabled} onClick={()=>{setMode("contact");setNotice("");setFirst("");setSecond("");}}>Contato</button></div><label>{mode==="location"?"Latitude":"Nome"}<input disabled={disabled} value={first} maxLength={100} onChange={e=>setFirst(e.target.value)}/></label><label>{mode==="location"?"Longitude":"Telefone"}<input disabled={disabled} value={second} maxLength={40} onChange={e=>setSecond(e.target.value)}/></label><button type="button" disabled={disabled} onClick={prepare}>Preparar mensagem</button>{notice&&<small role="status">{notice}</small>}</details>;
}
