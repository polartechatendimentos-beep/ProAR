"use client";
import { useState } from "react";

export function ComplaintClosureForm({disabled, save}: {
  disabled: boolean;
  save: (cause: string, costCents?: number) => Promise<boolean>;
}) {
  const [cause, setCause] = useState("");
  const [cost, setCost] = useState("");
  const validCost = /^\d{1,7}(?:[,.]\d{1,2})?$/.test(cost.trim());
  function submit() {
    if (!cause.trim() || disabled || (cost.trim() && !validCost)) return;
    const [whole, fraction = ""] = cost.trim().split(/[,.]/);
    const cents = whole ? Number(whole) * 100 + Number(fraction.padEnd(2, "0")) : undefined;
    void save(cause.trim(), cents);
  }
  return <details><summary>Encerrar reclamação</summary><fieldset disabled={disabled}>
    <label>Causa apurada após a conclusão técnica<textarea value={cause} maxLength={350} onChange={e=>setCause(e.target.value)}/></label>
    <label>Custo de retrabalho em reais (opcional)<input inputMode="decimal" value={cost} onChange={e=>setCost(e.target.value)}/></label>
    {!!cost.trim() && !validCost && <small role="status">Informe até sete dígitos e duas casas decimais.</small>}
    <button type="button" disabled={!cause.trim() || (!!cost.trim() && !validCost)} onClick={submit}>Registrar encerramento</button>
  </fieldset></details>;
}
