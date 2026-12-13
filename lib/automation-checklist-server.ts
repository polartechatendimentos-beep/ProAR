import {createHash} from "node:crypto";
import {automationSql} from "./automation-production";
import {assetChecklistContext} from "./automation-asset-checklist";
import type {ReviewContext} from "./automation-checklist-submission";
export const checklistHash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export async function liveChecklistContext(company:string,assetId:string,orderId:string){
 const [r]=await automationSql().query("SELECT payload->'moduleRecords'->'Equipamentos' AS assets,payload->'serviceOrders' AS orders,md5(payload::text) AS state_version FROM proar_state WHERE id=$1 AND payload->>'_companyId'=$1",[company]);
 if(!r||![r.assets,r.orders].every(x=>Array.isArray(x)&&x.length<=10000)||typeof r.state_version!=="string")throw Error("Fonte indisponível.");
 const base=assetChecklistContext(r.assets,r.orders,assetId,orderId);
 const context:ReviewContext={...base,contextHash:checklistHash([r.assets.find((a:{id?:unknown})=>a?.id===assetId),r.orders.find((o:{id?:unknown})=>o?.id===orderId)])};
 return {context,stateVersion:r.state_version as string};
}
