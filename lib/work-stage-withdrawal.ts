import {createHash} from "node:crypto";
import {applyOperationalCommand,OperationError,type ErpState,type Actor} from "./operational-ledger.ts";
import {workStageCandidates,stageConsumptionPreview,type StageCandidate} from "./work-stage-consumption.ts";
import type {WorkMaterialPlanning} from "./work-material-estimate.ts";
type Row=Record<string,unknown>;
const str=(v:unknown)=>typeof v==="string"?v.trim():"";
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0,40);
export function workStageWithdrawalKey(companyId:string,workId:string,unitId:string,stageId:string){return "WS-"+hash([companyId,workId,unitId,stageId]);}
/** Only called with the authorized, freshly read map, project, and ERP state by the dedicated endpoint. */
export function prepareWorkStageWithdrawal(state:ErpState,companyId:string,workId:string,project:Row,map:Row,body:Row,actor:Actor,now:string){
 if(!actor.can("obras.editar")||!actor.can("estoque.editar")||!actor.can("aprovacoes.aprovar"))throw new OperationError("Sem permissão para confirmar a baixa da obra.",403);
 const unitId=str(body.unitId),stageId=str(body.stageId),eventId=str(body.eventId),note=str(body.note);
 if(!unitId||unitId.length>100||!stageId||!eventId||eventId.length>160||!note||note.length>300||/[\x00-\x1f\x7f]/.test(note)||body.previousConsumptionChecked!==true)throw new OperationError("Confirme as quantidades, a justificativa e a conferência de baixas anteriores.");
 if(state._companyId&&state._companyId!==companyId)throw new OperationError("Base de outra empresa.",403);
 const modules=state.moduleRecords;
 if(!modules||!Array.isArray(modules.Produtos)||!Array.isArray(modules.Obras)||!Array.isArray(modules["Livro de estoque"]))throw new OperationError("Livro de estoque não confirmado.",409);
 const key=workStageWithdrawalKey(companyId,workId,unitId,stageId);
 const ledger=modules["Livro de estoque"];
 const prefix="MAN-OP-"+key+"-";
 if(ledger.some(row=>row.workStageWithdrawalKey===key||String(row.id).startsWith(prefix))||(modules.Estoque??[]).some(row=>String(row.id).startsWith("OP-"+key+"-")))throw new OperationError("Já existe baixa para esta casa e etapa. Confira o livro de estoque; não repita.",409,"WORK_STAGE_ALREADY_POSTED");
 const candidate=workStageCandidates(project,map).find(c=>c.unitId===unitId&&c.stageId===stageId&&c.eventId===eventId);
 if(!candidate)throw new OperationError("A transição registrada mudou ou não está comprovada. Atualize a obra.",409);
 const plan=project.materialPlanning as WorkMaterialPlanning|undefined;
 if(!body.actual||typeof body.actual!=="object"||Array.isArray(body.actual))throw new OperationError("Informe o consumo real de cada material.");
 const actual=body.actual as Record<string,unknown>;
 const preview=stageConsumptionPreview(plan,stageId,modules.Produtos,modules.Obras,ledger,actual,unitId);
 if(!preview.ready||Object.keys(actual).some(k=>!preview.rows.some(r=>r.key===k&&!r.supplied&&!r.skipped)))throw new OperationError("Confira quantidades, produtos, localização e saldo da obra.",409);
 const lines=preview.rows.filter(r=>!r.supplied&&!r.skipped&&r.actual!==null&&r.actual>0);
 const locationId=plan?.inventoryLocationId??"";
 if(!locationId||!lines.length||new Set(lines.map(r=>r.productId)).size!==lines.length)throw new OperationError("Localização ou produto incompatível.");
 let next=state;
 const movements:Row[]=[];
 for(const [index,line] of lines.entries()){
  const opKey=key+"-"+String(index+1);
  const reason=`Consumo obra ${workId} / ${unitId} / ${candidate.label}: ${note}`;
  const priorIds=new Set((next.moduleRecords?.["Livro de estoque"]??[]).map(row=>row.id));
  const result=applyOperationalCommand(next,{idempotencyKey:opKey,action:"stock",data:{productId:line.productId,quantity:line.actual,movementType:"Saída",destinationType:"Obra",destinationId:locationId,destinationName:locationId,reason}},actor,now);
  if(result.replay)throw new OperationError("Operação anterior localizada. Confira o livro antes de repetir.",409);
  next=result.state;
  const book=next.moduleRecords?.["Livro de estoque"]??[];
  const additions=book.filter(row=>!priorIds.has(row.id));
  if(additions.length!==1||additions[0].id!=="MAN-OP-"+opKey)throw new OperationError("Livro de estoque exige conciliação prévia; nenhuma baixa foi registrada.",409);
  const move=additions[0];
  if(!move||move.productId!==line.productId||move.quantity!==-Number(line.actual))throw new OperationError("A baixa não foi confirmada pelo livro.",409);
  // The immutable book carries the work identity, not the editable status label.
  Object.assign(move,{workStageWithdrawalKey:key,workProjectId:workId,workUnitId:unitId,workStageId:stageId,workEventId:eventId,workEventAt:candidate.date,workMaterial:line.key,workPlannedQuantity:line.planned,workUnit:line.unit});
  movements.push({id:move.id,productId:line.productId,quantity:line.actual,unit:line.unit});
 }
 return {state:next,key,movements,candidate:candidate as StageCandidate};
}
