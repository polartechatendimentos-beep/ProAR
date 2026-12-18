export const crmLossReasons = ["Preço","Prazo","Falta de retorno","Concorrência","Escopo diferente","Capacidade ou equipamento","Serviço adiado","Outro"] as const;
export type CrmLossReason = typeof crmLossReasons[number];
export function crmLossReason(value:unknown) {
  return crmLossReasons.find(reason => reason === value);
}
