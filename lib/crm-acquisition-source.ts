// Acquisition is a declared commercial attribute, not a WhatsApp transport
// or proof of an ad click. Missing values must never be inferred from a channel.
export const crmAcquisitionSources=["WhatsApp","Indicação","Site","Instagram","Facebook","Licitação","Prospecção ativa","Outro"] as const;
export const unknownAcquisitionSource="Não informada" as const;
export type CrmAcquisitionSource=typeof crmAcquisitionSources[number]|typeof unknownAcquisitionSource;
export function acquisitionSource(value:unknown):CrmAcquisitionSource {
 return crmAcquisitionSources.find(source=>source===value)??unknownAcquisitionSource;
}
export function validAcquisitionSource(value:unknown):value is CrmAcquisitionSource {
 return value===unknownAcquisitionSource||crmAcquisitionSources.some(source=>source===value);
}
