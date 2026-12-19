"use client";

import {useState} from "react";
import styles from "../automation.module.css";
import type {routeSequence} from "@/lib/automation-route-review";

type Employee={id:string;name:string};
type Result=ReturnType<typeof routeSequence>;
const time=(v:number|null)=>v===null?"Horário incompleto":`${String(Math.floor(v/60)).padStart(2,"0")}:${String(v%60).padStart(2,"0")}`;
export default function RouteReview(){
 const [employees,setEmployees]=useState<Employee[]>([]),[loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false);
 const [id,setId]=useState(""),[day,setDay]=useState(""),[result,setResult]=useState<Result|null>(null),[error,setError]=useState("");
 async function request(query=""){
  setBusy(true);setError("");setResult(null);
  try{
   const response=await fetch("/api/automation/route-review"+query,{cache:"no-store"}),data=await response.json();
   if(!response.ok)throw Error(data.error||"Consulta indisponível.");
   if(query)setResult(data.route);else{setEmployees(data.employees);setLoaded(true);}
  }catch(e){setError(e instanceof Error?e.message:"Consulta indisponível.");}finally{setBusy(false);}
 }
 return <section className={styles.panel}><details><summary>Conferir rota das ordens de serviço</summary>
  <p>Os horários da agenda são mantidos. A consulta não altera nem atribui ordens de serviço.</p>
  {!loaded?<button type="button" disabled={busy} onClick={()=>void request()}>{busy?"Carregando…":"Carregar colaboradores ativos"}</button>:<form onSubmit={e=>{e.preventDefault();void request("?"+new URLSearchParams({employeeId:id,day}));}}>
   <label>Colaborador<select required disabled={busy} value={id} onChange={e=>{setId(e.target.value);setResult(null);}}><option value="">Selecione</option>{employees.map(emp=><option key={emp.id} value={emp.id}>{emp.name}</option>)}</select></label>
   <label>Data<input required disabled={busy} type="date" value={day} onChange={e=>{setDay(e.target.value);setResult(null);}}/></label>
   <button disabled={busy||!id||!day} type="submit">{busy?"Consultando…":"Conferir rota"}</button>
  </form>}
  {error&&<p role="alert">{error}</p>}
  {result&&<div aria-live="polite"><p><strong>{result.routeState==="conflict"?"A rota tem conflitos.":result.routeState==="empty"?"Sem visitas com vínculo confirmado.":result.routeState==="review"?"Confira as informações incompletas.":"Sem conflito nos dados conferidos."}</strong> {result.total} visita(s).</p>
   <p>Sobreposições: {result.overlap} · Intervalos curtos: {result.travel.tightLegs} · Fora da jornada: {result.outsideShift??"jornada não informada"} · Horário incompleto: {result.unknownTime} · Endereço ausente ou inválido: {result.missingAddress} · Trechos sem estimativa: {result.travel.unmeasuredLegs}</p>
   {result.rows.length>0&&<ol>{result.rows.map(row=><li key={row.id}><strong>{time(row.start)}</strong> • OS {row.id} {!row.addressPresent?"(conferir endereço)":""}</li>)}</ol>}
   {result.navigationUrl&&<><p>O Google Maps recebe os endereços apenas ao abrir o link.</p><a href={result.navigationUrl} target="_blank" rel="noopener noreferrer">Abrir trajeto no Google Maps</a></>}
  </div>}
 </details></section>;
}
