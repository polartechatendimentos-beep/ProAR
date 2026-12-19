import {NextRequest,NextResponse} from "next/server";
import {hasPermission,sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {parseTeamGoals,parseTeamGoalSave,validGoalMonth} from "@/lib/commercial-team-goals";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

async function access(request:NextRequest){
  const session=sessionFromRequest(request),company=primaryAutomationCompany();
  if(!session)return {status:401,error:"Entre novamente para acessar as metas."} as const;
  if(session.role!=="Administrador"||session.companyId!==company||!hasPermission(session,"comercial.editar")){
    return {status:403,error:"Acesso restrito à administração comercial da empresa habilitada."} as const;
  }
  if(process.env.PROAR_COMMERCIAL_TEAM_GOALS_ENABLED!=="true")return {status:404,error:"Metas por equipe ainda não foram habilitadas."} as const;
  const status=await validateCompanyAccess(company);
  if(!status.ok)return {status:status.code==="MANAGER_UNAVAILABLE"?503:403,error:"Não foi possível validar o acesso da empresa."} as const;
  return {company, actor:session.username};
}

export async function GET(request:NextRequest){
  try{
    const auth=await access(request);
    if("error" in auth)return reply({error:auth.error},auth.status);
    const month=request.nextUrl.searchParams.get("month");
    if(!validGoalMonth(month))return reply({error:"Selecione um mês válido."},400);
    const rows=await automationSql().query(
      'SELECT revision, goals, actor, created_at AS "createdAt" FROM proar_commercial_team_goal_revisions WHERE company_id=$1 AND goal_month=$2 ORDER BY revision DESC LIMIT 10',
      [auth.company,month],
    );
    const history=rows.map(row=>({revision:row.revision,actor:row.actor,createdAt:row.createdAt,goals:parseTeamGoals(row.goals)}));
    return reply({month,history});
  }catch{return reply({error:"Não foi possível carregar as metas. Tente novamente."},503);}
}

export async function POST(request:NextRequest){
  try{
    if(request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
    const auth=await access(request);
    if("error" in auth)return reply({error:auth.error},auth.status);
    if(!request.headers.get("content-type")?.split(";")[0].trim().match(/^application\/json$/i))return reply({error:"Formato inválido."},415);
    // Restrinja o corpo antes de decodificar, inclusive sem Content-Length.
    const reader=request.body?.getReader();
    if(!reader)return reply({error:"Solicitação vazia."},400);
    const decoder=new TextDecoder("utf-8",{fatal:true});
    let raw="",bytes=0;
    try{
      for(;;){
        const chunk=await reader.read();
        if(chunk.done)break;
        bytes+=chunk.value.length;
        if(bytes>24_000){await reader.cancel().catch(()=>{});return reply({error:"Solicitação muito grande."},413);}
        raw+=decoder.decode(chunk.value,{stream:true});
      }
      raw+=decoder.decode();
    }catch{return reply({error:"Solicitação inválida."},400);}
    finally{reader.releaseLock();}
    let body;
    try{body=parseTeamGoalSave(JSON.parse(raw));}
    catch(error){return reply({error:error instanceof SyntaxError?"Solicitação inválida.":(error as Error).message},400);}
    const [row]=await automationSql().query(
      `INSERT INTO proar_commercial_team_goal_revisions (company_id,goal_month,revision,goals,actor)
       SELECT $1,$2,$3::integer+1,$4::jsonb,$5
       WHERE COALESCE((SELECT max(revision) FROM proar_commercial_team_goal_revisions WHERE company_id=$1 AND goal_month=$2),0)=$3::integer
       ON CONFLICT (company_id,goal_month,revision) DO NOTHING
       RETURNING revision, actor, created_at AS "createdAt"`,
      [auth.company,body.month,body.revision,JSON.stringify(body.goals),auth.actor],
    );
    if(!row)return reply({error:"As metas mudaram em outra sessão. Confira a versão atual antes de salvar novamente."},409);
    return reply({month:body.month,saved:{...row,goals:body.goals}},201);
  }catch{return reply({error:"Não foi possível confirmar o salvamento. Consulte a revisão atual antes de tentar de novo."},503);}
}
