import {readBudgetPlan,type BudgetPlan} from "./automation-budget-plan.ts";
export type Direction="Receber"|"Pagar";
export type Department={id:string;name:string;responsible:string};
export type Assignment={category:string;direction:Direction;departmentId:string};
export type DepartmentModel={version:1;departments:Department[];assignments:Assignment[]};
const validText=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length>0&&v.length<=max&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
const validId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const key=(category:string,direction:Direction)=>JSON.stringify([category,direction]);
function validateModel(value:unknown):DepartmentModel{
 if(!value||typeof value!=="object"||!("version" in value)||value.version!==1||!("departments" in value)||!Array.isArray(value.departments)||value.departments.length<1||value.departments.length>50||!("assignments" in value)||!Array.isArray(value.assignments)||value.assignments.length>1200)throw Error("Modelo de departamentos inválido.");
 const ids=new Set<string>(),names=new Set<string>();
 const departments=value.departments.map((d:unknown)=>{
  if(!d||typeof d!=="object"||!("id" in d)||!("name" in d)||!("responsible" in d)||!validId(d.id)||!validText(d.name,100)||!validText(d.responsible,100)||ids.has(d.id)||names.has(d.name.toLocaleLowerCase("pt-BR")))throw Error("Departamento ou responsável inválido, ou nome duplicado.");
  ids.add(d.id);names.add(d.name.toLocaleLowerCase("pt-BR"));return {id:d.id,name:d.name,responsible:d.responsible};
 });
 const assigned=new Set<string>();
 const assignments=value.assignments.map((a:unknown)=>{
  if(!a||typeof a!=="object"||!("category" in a)||!("direction" in a)||!("departmentId" in a)||!validText(a.category,150)||(a.direction!=="Receber"&&a.direction!=="Pagar")||!validId(a.departmentId)||!ids.has(a.departmentId))throw Error("Vínculo de categoria inválido.");
  const k=key(a.category,a.direction);if(assigned.has(k))throw Error("Categoria e direção atribuídas mais de uma vez.");assigned.add(k);
  return {category:a.category,direction:a.direction,departmentId:a.departmentId} as Assignment;
 });
 return {version:1,departments,assignments};
}
export function readDepartmentModel(raw:string){
 if(typeof raw!=="string"||raw.length>500000)throw Error("Modelo acima do limite.");
 let parsed:unknown;try{parsed=JSON.parse(raw);}catch{throw Error("Arquivo JSON inválido.");}
 return validateModel(parsed);
}
export function buildDepartmentModel(departments:readonly Department[],assignments:readonly Assignment[]){
 return validateModel({version:1,departments,assignments});
}
export function budgetCategoryKeys(plan:BudgetPlan){
 const checked=readBudgetPlan(JSON.stringify(plan)),keys=new Map<string,{category:string;direction:Direction}>();
 for(const line of checked.lines){const k=key(line.category,line.direction);keys.set(k,{category:line.category,direction:line.direction});}
 return [...keys].map(([id,v])=>({key:id,...v})).sort((a,b)=>a.category.localeCompare(b.category,"pt-BR")||a.direction.localeCompare(b.direction));
}
type Totals={receiveCents:number;payCents:number;receiveCount:number;payCount:number};
const empty=():Totals=>({receiveCents:0,payCents:0,receiveCount:0,payCount:0});
function add(t:Totals,direction:Direction,cents:number){
 if(direction==="Receber"){t.receiveCents+=cents;t.receiveCount++;}else{t.payCents+=cents;t.payCount++;}
}
const net=(t:Totals)=>({...t,netCents:t.receiveCents-t.payCents});
export function departmentBudgetTargets(plan:BudgetPlan,model:DepartmentModel){
 const p=readBudgetPlan(JSON.stringify(plan)),m=validateModel(model),mapping=new Map(m.assignments.map(a=>[key(a.category,a.direction),a.departmentId])),used=new Set<string>();
 const groups=m.departments.map(d=>({...d,total:empty(),months:Array.from({length:12},(_,i)=>({month:p.year+"-"+String(i+1).padStart(2,"0"),total:empty()}))}));
 const index=new Map(groups.map(g=>[g.id,g])),unassigned=empty(),overall=empty();
 let assignedLines=0;
 for(const l of p.lines){
  add(overall,l.direction,l.amountCents);
  const k=key(l.category,l.direction),id=mapping.get(k),group=id?index.get(id):undefined;
  if(!group){add(unassigned,l.direction,l.amountCents);continue;}
  used.add(k);assignedLines++;add(group.total,l.direction,l.amountCents);add(group.months[Number(l.month.slice(5))-1].total,l.direction,l.amountCents);
 }
 return {year:p.year,departments:groups.map(g=>({...g,total:net(g.total),months:g.months.map(x=>({month:x.month,...net(x.total)}))})),overall:net(overall),unassigned:net(unassigned),assignedLines,lineCount:p.lines.length,unusedAssignments:m.assignments.length-used.size,complete:assignedLines===p.lines.length,simulation:true as const,persisted:false as const};
}
