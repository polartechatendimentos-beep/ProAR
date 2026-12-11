import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {parseFollowup} from "@/lib/automation-lifecycle-v23";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
async function access(request:NextRequest){const s=sessionFromRequest(request),company=primaryAutomationCompany();return s&&s.role==="Administrador"&&s.companyId===company&&(await validateCompanyAccess(company)).ok?{company,actor:s.username}:null;}
export async function GET(request:NextRequest){
 try{const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const kind=request.nextUrl.searchParams.get("kind"),source=request.nextUrl.searchParams.get("source");
 if(!kind||!["feedback","billing"].includes(kind)||!source||source.length>200)return reply({error:"Registro inválido."},400);
 const sql=automationSql();
 const history=await sql.query('SELECT revision,decision,review_on::text AS "reviewOn",actor,created_at AS "createdAt" FROM proar_lifecycle_followup_events WHERE company_id=$1 AND kind=$2 AND source_id=$3 ORDER BY revision DESC LIMIT 20',[a.company,kind,source]);
 return reply({history});
 }catch{return reply({error:"Histórico indisponível."},503);}
}
export async function POST(request:NextRequest){
 try{const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin||request.headers.get("sec-fetch-site")!=="same-origin")return reply({error:"Acesso não autorizado."},403);
 const raw=await request.text();if(raw.length>4000)return reply({error:"Requisição grande demais."},413);
 let f;try{f=parseFollowup(JSON.parse(raw));}catch(e){return reply({error:e instanceof Error?e.message:"Decisão inválida."},400);}
 const [r]=await automationSql().query("SELECT proar_lifecycle_followup_decide($1,$2,$3,$4,$5,$6::uuid,$7,$8::date,$9) AS result",[a.company,f.kind,f.sourceId,f.customerId,f.revision,f.requestId,f.decision,f.reviewOn,a.actor]);
 return r?.result==="saved"||r?.result==="replay"?reply({saved:true,replay:r.result==="replay"}):reply({error:r?.result==="invalid"?"Data de revisão deve ser futura, até 90 dias.":"Registro alterado ou inelegível. Atualize antes de tentar novamente."},409);
 }catch{return reply({error:"Operação indisponível. Confira o histórico antes de repetir."},503);}
}
