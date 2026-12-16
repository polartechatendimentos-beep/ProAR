import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {authAuditTenant} from "@/lib/auth-audit";
import {requiredSecret} from "@/lib/security-env";
import {rootDomain} from "@/lib/tenant-host";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 try{
  const s=sessionFromRequest(request),company=primaryAutomationCompany();
  const slug=(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
  const host=slug+"."+rootDomain();
  // Only canonical primary-tenant traffic is reported; no caller-supplied tenant selector.
  if(!s||s.role!=="Administrador"||s.companyId!==company||s.companySlug!==slug||request.nextUrl.hostname!==host||!hasPermission(s,"auditoria.visualizar")||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
  if(request.nextUrl.search)return reply({error:"Consulta sem parâmetros."},400);
  const enabled=process.env.PROAR_AUTH_AUDIT_ENABLED==="true",rateLimitEnabled=process.env.PROAR_AUTH_RATE_LIMIT_ENABLED==="true";
  if(!enabled)return reply({enabled,rateLimitEnabled,windowHours:24,rows:null,observedAt:new Date().toISOString()});
  const key=authAuditTenant(host,requiredSecret("PROAR_SESSION_SECRET"));
  const rows=await automationSql().query("SELECT outcome,sum(total)::text AS total FROM proar_auth_audit_hourly WHERE tenant_key=$1 AND hour_utc>=date_trunc('hour',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'-interval '23 hours' AND hour_utc<=now() GROUP BY outcome ORDER BY outcome",[key]);
  return reply({enabled,rateLimitEnabled,windowHours:24,rows,observedAt:new Date().toISOString()});
 }catch{return reply({error:"Auditoria de autenticação indisponível."},503);}
}
