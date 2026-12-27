// Residential screening only, not an engineering heat-load calculation.
// Formula source: LG Brasil, 22/01/2026 (checked 26/12/2026).
export const capacitySource="https://www.lg.com/br/sobre-a-lg/press-media/como-calcular-a-potencia-ideal-do-ar-condicionado/";
export type CapacityInput={area:number;people:number;electronics:number;sun:"none"|"direct";height:number;space:"single-residential"|"complex"};
export type CapacityResult={status:"preliminary";low:number;high:number;reference:string;notice:string}|{status:"review";notice:string};
const notice="Estimativa preliminar, não dimensionamento definitivo. A equipe precisa conferir clima local, isolamento, ventilação, carga térmica real, modelo e condições de instalação antes de indicar um equipamento.";
const invalid=(n:unknown,min:number,max:number,integer=false)=>typeof n!=="number"||!Number.isFinite(n)||n<min||n>max||(integer&&!Number.isInteger(n));
/** Operational scope: only one typical residential room. Do not size clinical,
 * public, commercial, connected rooms, high ceilings or special systems. */
export function estimateResidentialCapacity(input:CapacityInput):CapacityResult{
 if(input.space!=="single-residential"||invalid(input.area,5,40)||invalid(input.height,2.3,3)||invalid(input.people,1,6,true)||invalid(input.electronics,0,6,true)||!["none","direct"].includes(input.sun))
  return {status:"review",notice:"Dados incompletos ou ambiente fora do escopo da estimativa simples. Solicite avaliação técnica; não indicar capacidade nem modelo."};
 const base=input.area*600+Math.max(0,input.people-1)*600+input.electronics*600;
 const low=Math.ceil(base+(input.sun==="direct"?800:0)),high=Math.ceil(base+(input.sun==="direct"?1000:0));
 if(high>30000)return {status:"review",notice:"A carga estimada ultrapassa o escopo residencial simplificado. Solicite avaliação técnica."};
 return {status:"preliminary",low,high,reference:capacitySource,notice};
}
export function capacityDraft(result:CapacityResult,confirmed:boolean){
 if(!confirmed||result.status!=="preliminary")return null;
 const label=result.low===result.high?result.high.toLocaleString("pt-BR"):result.low.toLocaleString("pt-BR")+" a "+result.high.toLocaleString("pt-BR");
 return "Pelas informações do ambiente, a estimativa inicial é de cerca de "+label+" BTU/h. "+result.notice;
}
