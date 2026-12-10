import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request);const company=primaryAutomationCompany();
 if(!s||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return null;
 const username=s.username.trim().toLowerCase(),sql=automationSql();
 const [employee]=await sql.query("SELECT can_approve FROM proar_automation_employee_directory($1) WHERE username=$2",[company,username]);
 if(!employee)return null;
 const canApprove=employee.can_approve===true&&(s.role==="Administrador"||s.permissions.includes("aprovacoes.aprovar")||s.permissions.includes("Aprovações:Aprovar")||s.permissions.includes("*"));
 return {company,username,canApprove,sql};
}
export async function GET(request:NextRequest){
 try{
  const a=await access(request);if(!a)return reply({error:"Acesso não autorizado."},403);
  const runs=await a.sql.query('SELECT id,title,detail,status,created_at AS "createdAt",due_at AS "dueAt",escalated_at AS "escalatedAt" FROM proar_automation_runs WHERE company_id=$1 AND assignee=$2 AND mode=\'live\' AND status IN (\'pending_task\',\'awaiting_approval\') AND (status<>\'awaiting_approval\' OR $3::boolean) ORDER BY due_at NULLS LAST,created_at LIMIT 200',[a.company,a.username,a.canApprove]);
  return reply({runs,canApprove:a.canApprove});
 }catch(error){console.error("AUTOMATION_PERSONAL",error instanceof Error?error.name:"error");return reply({error:"Não foi possível carregar as tarefas."},503);}
}
export async function POST(request:NextRequest){
 try{
  const origin=request.headers.get("origin");if(!origin||new URL(origin).host!==request.headers.get("host")||new URL(origin).protocol!=="https:")return reply({error:"Origem inválida."},403);
  const a=await access(request);if(!a)return reply({error:"Acesso não autorizado."},403);
  const raw=await request.text();if(raw.length>2000)return reply({error:"Requisição muito grande."},413);
  let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
  if(!b||typeof b.id!=="string"||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(b.id)||!["approve","reject","complete"].includes(b.decision))return reply({error:"Operação inválida."},400);
  const rows=await a.sql.query("SELECT proar_automation_resolve_assigned($1,$2::uuid,$3,$4,false,$5) AS resolved",[a.company,b.id,b.decision,a.username,a.canApprove]);
  return rows[0]?.resolved?reply({success:true}):reply({error:"Tarefa indisponível ou sem permissão."},409);
 }catch(error){console.error("AUTOMATION_PERSONAL_WRITE",error instanceof Error?error.name:"error");return reply({error:"Não foi possível concluir a operação."},503);}
}
