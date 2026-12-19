export type TeamGoal = {id:string; name:string; cents:number};
export type GoalRevision = {revision:number; actor:string; createdAt:string; goals:TeamGoal[]};

export const validGoalMonth = (value:unknown):value is string =>
  typeof value==="string" && /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);

const object = (value:unknown):value is Record<string,unknown> =>
  !!value && typeof value==="object" && !Array.isArray(value);
const validCents = (value:unknown):value is number =>
  typeof value==="number" && Number.isSafeInteger(value) && value>0 && value<=100_000_000_000_000;
const nameKey = (value:string) => value.normalize("NFD").replace(/\p{M}/gu,"").replace(/\s+/g," ").toLocaleLowerCase("pt-BR");

export function parseTeamGoals(value:unknown):TeamGoal[]{
  if(!Array.isArray(value)||value.length>50)throw Error("Informe até 50 metas por mês.");
  const ids=new Set<string>(), names=new Set<string>();
  return value.map(goal=>{
    if(!object(goal)||Object.keys(goal).length!==3||typeof goal.id!=="string"||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(goal.id)||
      typeof goal.name!=="string"||!goal.name.trim()||goal.name.length>80||/[\p{Cc}\p{Cf}]/u.test(goal.name)||!validCents(goal.cents)){
      throw Error("Informe um nome e um valor positivo para cada equipe.");
    }
    const name=goal.name.normalize("NFC").trim(), key=nameKey(name);
    if(!key||ids.has(goal.id)||names.has(key))throw Error("Cada equipe deve aparecer apenas uma vez no mês.");
    ids.add(goal.id);
    names.add(key);
    return {id:goal.id,name,cents:goal.cents};
  });
}

export function parseTeamGoalSave(value:unknown){
  if(!object(value)||Object.keys(value).length!==3||!validGoalMonth(value.month)||typeof value.revision!=="number"||
    !Number.isSafeInteger(value.revision)||value.revision<0||value.revision>=2147483647){
    throw Error("Mês ou revisão inválidos.");
  }
  return {month:value.month,revision:value.revision,goals:parseTeamGoals(value.goals)};
}

export function goalInputCents(value:string){
  const raw=value.trim();
  if(!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(raw))throw Error("Informe valores positivos com até duas casas decimais, sem separador de milhar.");
  const [reais,centavos=""]=raw.split(/[.,]/);
  const result=Number(reais)*100+Number(centavos.padEnd(2,"0"));
  if(!validCents(result))throw Error("O valor da meta deve ser maior que zero.");
  return result;
}
