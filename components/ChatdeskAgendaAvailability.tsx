"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FIELD_SERVICE_TYPES } from "../lib/field-service-competencies";

type Technician = {id:string;name:string};
type Slot = {start:string;end:string};

export function ChatdeskAgendaAvailability({companyId, phone}: {companyId:string;phone:string}) {
  const [technicians, setTechnicians] = useState<Technician[] | null>(null);
  const [specialty, setSpecialty] = useState("");
  const [slots, setSlots] = useState<Slot[]>([]);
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
    try {
      const search = new URLSearchParams({contextPhone:phone,agendaAvailability:"1",specialty:selectedSpecialty});
      params?.forEach((value, key) => { if (typeof value === "string") search.set(key, value); });
      const response = await fetch("/api/atendimento/acoes?" + search, {
        headers:{"X-Proar-Company-ID":companyId}, cache:"no-store", signal:controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) throw new Error(data.error || "Agenda indisponível.");
      if (!params) {
        setTechnicians(data.technicians);
        if (!data.technicians.length) setMessage(selectedSpecialty ? "Nenhum técnico ativo com essa competência confirmada." : "Nenhum técnico disponível para consulta.");
      } else {
        setSlots(data.slots);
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
          <label>Data<input type="date" name="date" required/></label>
          <label>De<input type="time" name="from" required/></label>
          <label>Até<input type="time" name="to" required/></label>
          <label>Duração (min)<input type="number" name="duration" min="15" max="480" required/></label>
          <button type="submit">{busy ? "Consultando…" : "Buscar horários"}</button>
        </fieldset>
      </form>}
    {message && <p role="status">{message}</p>}
    {!!slots.length && <ul>{slots.map(slot => <li key={slot.start}>{slot.start}–{slot.end}</li>)}</ul>}
  </details>;
}
