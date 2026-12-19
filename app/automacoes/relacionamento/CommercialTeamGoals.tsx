"use client";

import {useState} from "react";
import {goalInputCents,validGoalMonth,type GoalRevision} from "@/lib/commercial-team-goals";
import styles from "../automation.module.css";

type Draft={id:string;name:string;amount:string};
const endpoint="/api/automation/commercial-goals";
const money=(cents:number)=>(cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
const draftFrom=(revision:GoalRevision|undefined):Draft[] =>
  (revision?.goals??[]).map(({id,name,cents})=>({id,name,amount:(cents/100).toFixed(2).replace(".",",")}));

export default function CommercialTeamGoals({currentMonth}:{currentMonth:string}){
  const [month,setMonth]=useState(currentMonth);
  const [history,setHistory]=useState<GoalRevision[]>([]);
  const [draft,setDraft]=useState<Draft[]>([]);
  const [loaded,setLoaded]=useState(false),[busy,setBusy]=useState(false),[dirty,setDirty]=useState(false);
  const [refreshRequired,setRefreshRequired]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const revision=history[0]?.revision??0;
  function reset(next:string){
    setMonth(next);setLoaded(false);setHistory([]);setDraft([]);
    setDirty(false);setRefreshRequired(false);setError("");setNotice("");
  }
  async function load(){
    if(dirty&&!window.confirm("Descartar as alterações não salvas e carregar as metas atuais?"))return;
    setError("");setNotice("");setBusy(true);
    try{
      const response=await fetch(endpoint+"?"+new URLSearchParams({month}),{cache:"no-store"});
      const body=await response.json();
      if(!response.ok)throw Error(body.error||"Não foi possível consultar as metas.");
      if(body.month!==month||!Array.isArray(body.history))throw Error("Não foi possível confirmar o mês consultado.");
      setHistory(body.history);setDraft(draftFrom(body.history[0]));setLoaded(true);setDirty(false);setRefreshRequired(false);
    }catch(e){setError(e instanceof Error?e.message:"Não foi possível consultar as metas.");}
    finally{setBusy(false);}
  }
  async function save(){
    setError("");setNotice("");setBusy(true);
    let submitted=false;
    try{
      const goals=draft.map(({id,name,amount})=>({id,name,cents:goalInputCents(amount)}));
      submitted=true;
      const response=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({month,revision,goals})});
      const body=await response.json();
      if(!response.ok){
        if(response.status===409||response.status>=500)setRefreshRequired(true);
        submitted=false;
        throw Error(body.error||"Não foi possível salvar as metas.");
      }
      if(body.month!==month||body.saved?.revision!==revision+1)throw Error("Não foi possível confirmar a revisão salva.");
      setHistory([body.saved,...history].slice(0,10));setDraft(draftFrom(body.saved));
      setNotice("Metas salvas com sucesso.");setDirty(false);
    }catch(e){
      if(submitted)setRefreshRequired(true);
      setError(e instanceof Error?e.message:"Não foi possível salvar as metas.");
    }finally{setBusy(false);}
  }
  function change(rows:Draft[]){setDraft(rows);setDirty(true);setError("");setNotice("");}
  return <>
    <p>Defina metas mensais por equipe e consulte quem alterou cada revisão. A tela não atribui vendas a equipes nem calcula atingimento sem vínculo confirmado.</p>
    <form onSubmit={event=>{event.preventDefault();void load();}}>
      <label>Mês das metas<input type="month" value={month} disabled={busy}
        onChange={event=>{if(!dirty||window.confirm("Descartar as alterações não salvas e trocar de mês?"))reset(event.target.value);}}/></label>
      <button type="submit" disabled={busy||!validGoalMonth(month)}>{loaded?"Consultar revisão atual":"Carregar metas"}</button>
    </form>
    {error&&<p role="alert" className={styles.error}>{error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {loaded&&<>
      <p>{revision?"Revisão "+revision:"Nenhuma meta salva neste mês."}</p>
      <form onSubmit={event=>{event.preventDefault();void save();}}>
        <fieldset disabled={busy||refreshRequired}>
          <legend>Metas das equipes</legend>
          {draft.map((row,index)=><div key={row.id} className={styles.run}>
            <label>Nome da equipe {index+1}<input required maxLength={80} value={row.name}
              onChange={event=>change(draft.map(item=>item.id===row.id?{...item,name:event.target.value}:item))}/></label>
            <label>Meta da equipe {index+1} (R$)<input inputMode="decimal" required maxLength={15} value={row.amount}
              onChange={event=>change(draft.map(item=>item.id===row.id?{...item,amount:event.target.value}:item))}/></label>
            <button type="button" aria-label={"Remover equipe "+(row.name||index+1)} onClick={()=>change(draft.filter(item=>item.id!==row.id))}>Remover</button>
          </div>)}
          <button type="button" disabled={draft.length>=50}
            onClick={()=>change([...draft,{id:crypto.randomUUID(),name:"",amount:""}])}>Adicionar equipe</button>
          <button type="submit" disabled={!dirty}>{busy?"Salvando…":"Salvar metas"}</button>
        </fieldset>
      </form>
      {refreshRequired&&<p>O rascunho continua na tela. Confira os dados e consulte a revisão atual antes de salvar novamente.</p>}
      {history.length>0&&<details><summary>Histórico de revisões (até 10)</summary>
        {history.map(entry=><details key={entry.revision}>
          <summary>Revisão {entry.revision} · {entry.actor} · {new Date(entry.createdAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</summary>
          {entry.goals.length?<ul>{entry.goals.map(goal=><li key={goal.id}>{goal.name}: {money(goal.cents)}</li>)}</ul>:<p>Sem metas nesta revisão.</p>}
        </details>)}
      </details>}
    </>}
  </>;
}
