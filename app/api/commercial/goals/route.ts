import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {parseCommercialGoals,validGoalMonth} from "@/lib/commercial-goals";
export const runtime="nodejs";export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.role!=="Administrador"||s.companyId!==company||request.headers.get("X-Proar-Company-ID")!==company||!hasPermission(s,"comercial.editar")||!(await validateCompanyAccess(company)).ok)return null;
 return {company,actor:s.username};
}
export async function GET(request:NextRequest){
 try{const a=await access(request);if(!a)return reply({error:"Acesso restrito à empresa administrativa."},403);
 const month=request.nextUrl.searchParams.get("month");if(!validGoalMonth(month))return reply({error:"Mês inválido."},400);
 const rows=await automationSql().query('SELECT revision,goals,actor,created_at AS "createdAt" FROM proar_commercial_goal_revisions WHERE company_id=$1 AND goal_month=$2 ORDER BY revision DESC LIMIT 10',[a.company,month]);
 const latest=rows[0];return reply({companyId:a.company,month,revision:latest?.revision??0,goals:latest?parseCommercialGoals(latest.goals):{globalCents:null,sellers:[]},history:rows.map(r=>({revision:r.revision,actor:r.actor,createdAt:r.createdAt}))});
 }catch{return reply({error:"Metas salvas indisponíveis. A simulação continua disponível."},503);}
}
export async function POST(request:NextRequest){
 try{const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>24000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||Object.keys(b).length!==3||!validGoalMonth(b.month)||!Number.isSafeInteger(b.revision)||b.revision<0||b.revision>=2147483646)return reply({error:"Recorte ou revisão inválidos."},400);
 let goals;try{goals=parseCommercialGoals(b.goals);}catch{return reply({error:"Metas inválidas."},400);}
 const [row]=await automationSql().query("INSERT INTO proar_commercial_goal_revisions(company_id,goal_month,revision,goals,actor) SELECT $1,$2,$3::integer+1,$4::jsonb,$5 WHERE COALESCE((SELECT max(revision) FROM proar_commercial_goal_revisions WHERE company_id=$1 AND goal_month=$2),0)=$3::integer ON CONFLICT DO NOTHING RETURNING revision",[a.company,b.month,b.revision,JSON.stringify(goals),a.actor]);
 if(!row)return reply({error:"Metas alteradas em outra sessão. Recarregue antes de salvar."},409);
 return reply({success:true,companyId:a.company,month:b.month,revision:row.revision,goals});
 }catch{return reply({error:"Não foi possível confirmar a gravação das metas."},503);}
}
