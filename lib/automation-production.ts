import { neon } from "@neondatabase/serverless";
import { neonEnabled } from "@/lib/supabase-rest";

export {triggers} from "./automation-trigger-catalog";
export {parseDefinition,matches,type Definition,type Condition,type Action,type Trigger} from "./automation-definition";

export function automationSql(){
  const url=process.env.PROAR_NEON_DATABASE_URL??process.env.PROAR_NEON_POSTGRES_URL??process.env.PROAR_NEON_POSTGRES_URL_NON_POOLING??process.env.PROAR_NEON_DATABASE_URL_UNPOOLED;
  if(!url||!neonEnabled())throw Error("Base de automação indisponível.");
  return neon(url);
}
export const primaryAutomationCompany=()=>process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal";
