"use client";
import { useState } from "react";
import { equipmentRoomQuestion, guidedIntake, intakeServices, type IntakeService } from "../../lib/chatdesk-guided-intake";
import type { ServiceIntake } from "../../lib/chatdesk-local";

export function GuidedIntake({ intake, disabled, insert }: {
  intake?: ServiceIntake;
  disabled: boolean;
  insert: (question: string) => void;
}) {
  const [service, selectService] = useState<IntakeService | "">("");
  const guide = service ? guidedIntake(service, intake) : null;
  const roomQuestion = equipmentRoomQuestion(intake);
  return <details>
    <summary>Triagem por serviço</summary>
    <label>Tipo de serviço
      <select value={service} onChange={event => selectService(intakeServices.find(item => item === event.target.value) ?? "")}>
        <option value="">Selecione o serviço</option>
        {intakeServices.map(item => <option key={item}>{item}</option>)}
      </select>
    </label>
    {guide && <div aria-live="polite">
      {guide.recorded.length > 0 && <dl>{guide.recorded.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>}
      {guide.next ? <><p>{guide.next}</p><button type="button" disabled={disabled} onClick={() => insert(guide.next)}>Inserir pergunta no rascunho</button></>
        : <p>Todos os dados desta triagem estão preenchidos.</p>}
      {roomQuestion && <button type="button" disabled={disabled} title={roomQuestion} onClick={() => insert(roomQuestion)}>Perguntar o ambiente de cada aparelho</button>}
    </div>}
  </details>;
}
