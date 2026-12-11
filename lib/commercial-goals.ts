export type CommercialGoals={globalCents:number|null;sellers:{label:string;cents:number}[]};
export const validGoalMonth=(v:unknown):v is string=>typeof v==="string"&&/^20\d{2}-(0[1-9]|1[0-2])$/.test(v);
const validCents=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0&&v<=100000000000000;
export function parseCommercialGoals(value:unknown):CommercialGoals{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("Metas inválidas.");
 const v=value as Record<string,unknown>;
 if(Object.keys(v).length!==2||!Object.hasOwn(v,"globalCents")||!Object.hasOwn(v,"sellers")||v.globalCents!==null&&!validCents(v.globalCents)||!Array.isArray(v.sellers)||v.sellers.length>100)throw Error("Metas inválidas.");
 const seen=new Set<string>(),sellers:CommercialGoals["sellers"]=[];
 for(const row of v.sellers){
  if(!row||typeof row!=="object"||Array.isArray(row)||Object.keys(row).length!==2||typeof row.label!=="string"||row.label!==row.label.trim()||!row.label||row.label.length>120||/[\u0000-\u001f\u007f]/.test(row.label)||row.label==="Não informado"||seen.has(row.label)||!validCents(row.cents))throw Error("Meta por vendedor inválida.");
  seen.add(row.label);sellers.push({label:row.label,cents:row.cents});
 }
 return {globalCents:v.globalCents as number|null,sellers:sellers.sort((a,b)=>a.label.localeCompare(b.label,"pt-BR"))};
}
export function goalCentsFromInput(value:string){const text=value.trim();if(!text)return null;if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(text))throw Error("Informe valores positivos com até duas casas decimais.");const c=Math.round(Number(text)*100);if(!validCents(c))throw Error("Valor de meta inválido.");return c;}
