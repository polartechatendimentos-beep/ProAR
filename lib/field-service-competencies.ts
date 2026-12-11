export const FIELD_SERVICE_TYPES=["Manutenção preventiva (PMOC)","Manutenção corretiva","Instalação / infraestrutura","Higienização","Vistoria / orçamento","Atendimento técnico","VRF"] as const;
export type FieldServiceType=typeof FIELD_SERVICE_TYPES[number];
export type FieldTechnician={id:string;name:string;status?:string;serviceCompetencies?:unknown};
const key=(v:unknown)=>typeof v==="string"?v.trim().normalize("NFC").toLocaleLowerCase("pt-BR").replace(/\s+/g," "):"";
export function validServiceCompetencies(value:unknown):value is FieldServiceType[]{
 return Array.isArray(value)&&value.length<=FIELD_SERVICE_TYPES.length&&new Set(value).size===value.length&&value.every(s=>typeof s==="string"&&(FIELD_SERVICE_TYPES as readonly string[]).includes(s));
}
export function technicianCompetencyCandidates(staff:readonly FieldTechnician[],serviceType:unknown){
 const service=FIELD_SERVICE_TYPES.find(s=>key(s)===key(serviceType));
 const counts=new Map<string,number>(),ids=new Map<string,number>();
 for(const row of staff){const n=key(row.name);if(n)counts.set(n,(counts.get(n)??0)+1);if(row.id)ids.set(row.id,(ids.get(row.id)??0)+1);}
 const eligible:string[]=[];let inactive=0,unconfirmed=0,ambiguous=0,notQualified=0;
 for(const row of staff){
  const n=key(row.name);
  if(key(row.status)!=="ativo"){inactive++;continue;}
  if(!row.id||!n||counts.get(n)!==1||ids.get(row.id)!==1){ambiguous++;continue;}
  if(!validServiceCompetencies(row.serviceCompetencies)||!row.serviceCompetencies.length){unconfirmed++;continue;}
  if(!service||!row.serviceCompetencies.includes(service)){notQualified++;continue;}
  eligible.push(row.name.trim());
 }
 return {service:service??null,eligible,inactive,unconfirmed,ambiguous,notQualified};
}
