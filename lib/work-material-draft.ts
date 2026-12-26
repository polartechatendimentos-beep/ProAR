import type {WorkMaterialPlanning} from "./work-material-estimate";

export type MaterialEditor={base:WorkMaterialPlanning;draft:WorkMaterialPlanning};
export const sameMaterialPlan=(left:unknown,right:unknown)=>JSON.stringify(left)===JSON.stringify(right);
export function reconcileMaterialEditor(editor:MaterialEditor,server:WorkMaterialPlanning):MaterialEditor{
 if(sameMaterialPlan(editor.base,server))return editor;
 if(sameMaterialPlan(editor.base,editor.draft)||sameMaterialPlan(editor.draft,server))return {base:server,draft:server};
 return editor;
}
export function hasMaterialConflict(editor:MaterialEditor,server:WorkMaterialPlanning){
 return !sameMaterialPlan(editor.base,server)&&!sameMaterialPlan(editor.base,editor.draft)&&!sameMaterialPlan(editor.draft,server);
}
/** Reaplica somente os campos que o operador alterou; listas e cobertura
 * são tratadas como uma unidade para evitar mesclar quantidades incompatíveis. */
export function rebaseMaterialEditor(editor:MaterialEditor,server:WorkMaterialPlanning){
 const keys=Object.keys({...editor.base,...editor.draft,...server}) as (keyof WorkMaterialPlanning)[];
 let draft={...server};
 const conflicts:(keyof WorkMaterialPlanning)[]=[];
 for(const key of keys){
  if(sameMaterialPlan(editor.base[key],editor.draft[key]))continue;
  if(!sameMaterialPlan(editor.base[key],server[key])&&!sameMaterialPlan(editor.draft[key],server[key]))conflicts.push(key);
  draft={...draft,[key]:editor.draft[key]};
 }
 return {editor:{base:server,draft:{...draft,quantitiesConfirmed:false}},conflicts};
}
