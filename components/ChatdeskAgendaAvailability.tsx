"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FIELD_SERVICE_TYPES } from "../lib/field-service-competencies";

type Technician = {id:string;name:string};
type Slot = {start:string;end:string};

export function ChatdeskAgendaAvailability({companyId, phone, onInsertOffer}: {companyId:string;phone:string;onInsertOffer?:(text:string)=>void}) {
  const [technicians, setTechnicians] = useState<Technician[] | null>(null);
  const [specialty, setSpecialty] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
  const [offerDate, setOfferDate] = useState("");
  const [selected, setSelected] = useState<Slot[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function query(params?: FormData, selectedSpecialty = specialty) {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    setSlots([]);
    setSelected([]);
    setOfferDate("");
    try {
      const search = new URLSearchParams({contextPhone:phone,agendaAvailability:"1",specialty:selectedSpecialty});
      const body = params && Object.fromEntries([...params.entries()].map(([key,value]) => [key,String(value).trim()]));
      const response = await fetch("/api/atendimento/acoes" + (body ? "" : "?" + search), {
        headers:{"X-Proar-Company-ID":companyId,"Content-Type":"application/json"}, cache:"no-store", signal:controller.signal,
        ...(body ? {method:"POST",body:JSON.stringify({...body,kind:"agendaAvailability",phone,specialty:selectedSpecialty})} : {}),
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error || "Agenda indisponível.");
      if (!params) {
        setTechnicians(data.technicians);
        if (!data.technicians.length) setMessage(selectedSpecialty ? "Nenhum técnico ativo com essa competência confirmada." : "Nenhum técnico disponível para consulta.");
      } else {
        setSlots(data.slots);
        if (!data.incomplete) setOfferDate(String(params.get("date") || ""));
        setMessage(data.incomplete ? "Há visitas sem horário ou duração confirmados. Revise a agenda." :
          data.slots.length ? "Horários indicativos. Confirme a agenda antes de oferecer a visita." : "Nenhum horário encontrado nesta faixa.");
      }
    } catch (error) {
      if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Agenda indisponível.");
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void query(new FormData(event.currentTarget));
  }

  return <details><summary>Consultar horários da equipe</summary>
    <label>Especialidade<select value={specialty} disabled={busy} onChange={event => {
      const value = event.target.value;
      setSpecialty(value);
      setTechnicians(null);
      void query(undefined, value);
    }}><option value="">Todas as especialidades</option>
      {FIELD_SERVICE_TYPES.map(service => <option key={service}>{service}</option>)}</select></label>
    {technicians === null && <button type="button" disabled={busy} onClick={() => void query()}>Carregar técnicos</button>}
    {!!technicians?.length && <form key={specialty} onSubmit={submit} onChange={() => {setSlots([]);setMessage("");}}>
        <fieldset disabled={busy}>
          <label>Técnico<select name="technicianId" required defaultValue=""><option value="">Selecione</option>
            {technicians.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
          {technicians.length > 1 && <label>Segundo técnico<select name="secondTechnicianId" defaultValue="">
            <option value="">Visita com um técnico</option>
            {technicians.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
          </select></label>}
          <label>Data<input type="date" name="date" required/></label>
          <label>De<input type="time" name="from" required/></label>
          <label>Até<input type="time" name="to" required/></label>
          <label>Duração (min)<input type="number" name="duration" min="15" max="480" required/></label>
          <label>Endereço da nova visita<input name="address" maxLength={300} autoComplete="off"/></label>
          <label>Deslocamento estimado (min)<input type="number" name="travelMinutes" min="1" max="240"/></label>
          <small>Preencha os dois campos para considerar o deslocamento entre endereços. Use o tempo estimado pela equipe.</small>
          <button type="submit">{busy ? "Consultando…" : "Buscar horários"}</button>
        </fieldset>
      </form>}
    {message && <p role="status">{message}</p>}
    {!!slots.length && <ul>{slots.map(slot => <li key={slot.start}>{offerDate && onInsertOffer ? <label>
      <input type="checkbox" checked={selected.includes(slot)}
        disabled={!selected.includes(slot) && (selected.length >= 2 || selected.some(other => slot.start < other.end && other.start < slot.end))}
        onChange={event => setSelected(event.target.checked ? [...selected,slot] : selected.filter(other => other !== slot))}/>
      {slot.start}–{slot.end}</label> : <>{slot.start}–{slot.end}</>}</li>)}</ul>}
    {!!slots.length && offerDate && onInsertOffer && <button type="button" disabled={selected.length !== 2}
      onClick={() => {
        const windows = [...selected].sort((a,b) => a.start.localeCompare(b.start)).map(slot => slot.start + " às " + slot.end);
        onInsertOffer("Para a visita em " + offerDate.split("-").reverse().join("/") + ", temos duas opções de horário: das " + windows.join(" ou das ") + ". Qual você prefere? Vamos confirmar a disponibilidade antes de agendar.");
        setSelected([]);
      }}>Inserir dois horários no rascunho</button>}
  </details>;
}
