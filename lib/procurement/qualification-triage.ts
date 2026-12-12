import {qualificationReadiness,matchAttestations,type CertificateKind,type ProcurementRecord} from "../procurement-readiness.ts";
export type ExtractedRequirement={requirement:string;status:string;page:number|null;excerpt:string};
type Kind=CertificateKind|"Atestado"|"Revisão manual";
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export function requirementKinds(text:string):Kind[]{
 const t=norm(text),kinds:Kind[]=[];
 if(/\b(fgts|crf)\b/.test(t))kinds.push("FGTS");
 if(/\b(cndt|debitos trabalhistas)\b/.test(t))kinds.push("CNDT");
 if(/falencia|recuperacao judicial/.test(t))kinds.push("Falência");
 if(/(certidao|regularidade|fazenda|debitos).{0,90}(federal|uniao|receita federal)|receita federal|divida ativa da uniao/.test(t))kinds.push("Federal");
 if(/(certidao|regularidade|fazenda|debitos).{0,90}estadua[li]/.test(t))kinds.push("Estadual");
 if(/(certidao|regularidade|fazenda|debitos).{0,90}municipa[li]/.test(t))kinds.push("Municipal");
 if(/atestado.{0,100}(capacidade|tecnic)|capacidade tecnica/.test(t))kinds.push("Atestado");
 // Do not silently treat multi-part requirements as satisfied by a single certificate.
 if(!kinds.length||/balanc|contrato social|crea|cft|art\b|trt\b|visita|declarac|sicaf|inscricao|qualificacao|outros documentos/.test(t))kinds.push("Revisão manual");
 return [...new Set(kinds)];
}
export function triageRequirements(requirements:ExtractedRequirement[],records:ProcurementRecord[],today?:string){
 const certificates=qualificationReadiness(records,today).items;
 const attestations=records.filter(r=>r.procurement?.type==="attestation"&&!["Inativo","Cancelado"].includes(r.status||""));
 return requirements.flatMap((requirement,index)=>requirementKinds(requirement.requirement).map(kind=>{
  const certificate=certificates.find(c=>c.kind===kind);
  const candidates=kind==="Atestado"?attestations.map(a=>a.name):certificate&&"record" in certificate?[certificate.record.name]:[];
  const state=kind==="Revisão manual"?"Revisão manual":kind==="Atestado"?(candidates.length?"Candidatos localizados":"Sem atestado cadastrado"):certificate?.eligible?"Certidão cadastrada regular":certificate?.label||"Não cadastrada";
  return {id:index+"-"+kind,kind,requirement,state,candidates,reviewRequired:true};
 }));
}
export function technicalCapacityReview(records:ProcurementRecord[],requiredBtu:number,equipmentType:string,allowSum:boolean){
 return matchAttestations(records,requiredBtu,equipmentType,allowSum);
}
