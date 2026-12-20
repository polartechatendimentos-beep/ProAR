import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import type {retentionWindows} from "./chatdesk-retention";
import type {ActionRow} from "./chatdesk-actions";

const LIMIT=5000;
/** Contract registry only exists for the primary Automation tenant. Missing/truncated data is not a zero. */
export async function readRetentionContracts(companyId:string,windows:ReturnType<typeof retentionWindows>):Promise<ActionRow[]|null>{
 if(companyId!==primaryAutomationCompany())return null;
 try{
  const rows=await automationSql().query(
   'SELECT id,customer_id AS "customerId",start_date::text AS "startDate",end_date::text AS "endDate",status FROM proar_private_contracts WHERE company_id=$1 AND status IN (\'active\',\'closed\') AND start_date<=$2::date AND end_date>=$3::date ORDER BY id LIMIT 5001',
   [companyId,windows.current.to,windows.previous.from]);
  return rows.length>LIMIT?null:rows;
 }catch{return null;}
}
