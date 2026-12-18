"use client";
import { useState } from "react";
import { complaintCategories, complaintSummary, type ComplaintRecord } from "../../lib/chatdesk-local";

export function ComplaintForm({disabled, save}: {disabled:boolean; save:(record:ComplaintRecord)=>Promise<boolean>}) {
  const [category, setCategory] = useState<ComplaintRecord["category"] | "">("");
  const [report, setReport] = useState("");
  const [previousFault, setPreviousFault] = useState("");
  const [currentSymptom, setCurrentSymptom] = useState("");
  const [solution, setSolution] = useState("");
  const [acceptance, setAcceptance] = useState<NonNullable<ComplaintRecord["acceptance"]>>("Aguardando resposta");
  const record = category && report.trim() ? {category, report:report.trim(), previousFault:previousFault.trim(),
    currentSymptom:currentSymptom.trim(), solution:solution.trim(), ...(solution.trim() && {acceptance})} : null;
  async function submit() {
    if (!record || disabled || !await save(record)) return;
    setCategory(""); setReport(""); setPreviousFault(""); setCurrentSymptom(""); setSolution(""); setAcceptance("Aguardando resposta");
  }
  return <details><summary>Registrar reclamação</summary><fieldset disabled={disabled}>
    <label>Categoria<select value={category} onChange={e=>setCategory(complaintCategories.find(c=>c===e.target.value) ?? "")}>
      <option value="">Selecione</option>{complaintCategories.map(c=><option key={c}>{c}</option>)}</select></label>
    <label>Ocorrido<textarea value={report} maxLength={700} onChange={e=>setReport(e.target.value)}/></label>
    <label>Defeito anterior<input value={previousFault} maxLength={350} onChange={e=>setPreviousFault(e.target.value)}/></label>
    <label>Sintoma atual<input value={currentSymptom} maxLength={350} onChange={e=>setCurrentSymptom(e.target.value)}/></label>
    <label>Solução oferecida<textarea value={solution} maxLength={500} onChange={e=>{setSolution(e.target.value);setAcceptance("Aguardando resposta");}}/></label>
    {solution.trim() && <label>Resposta do cliente<select value={acceptance} onChange={e=>setAcceptance(e.target.value as typeof acceptance)}>
      <option>Aguardando resposta</option><option>Aceita pelo cliente</option><option>Recusada pelo cliente</option></select></label>}
    {record && <details><summary>Conferir resumo para a equipe</summary><p style={{whiteSpace:"pre-line"}}>{complaintSummary(record)}</p></details>}
    <button type="button" disabled={!record} onClick={()=>void submit()}>Salvar no histórico interno</button>
  </fieldset></details>;
}
