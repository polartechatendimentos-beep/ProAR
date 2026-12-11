import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {validateCompanyAccess} from "@/lib/company-access";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:NextRequest){
 try{
 const secret=process.env.PROAR_RPA_WORKER_SECRET||"",actual=Buffer.from(request.headers.get("authorization")||""),expected=Buffer.from("Bearer "+secret);
 if(secret.length<32||actual.length!==expected.length||!timingSafeEqual(actual,expected))return reply({error:"Não autorizado."},401);
 const company=primaryAutomationCompany();if(!(await validateCompanyAccess(company)).ok)return reply({error:"Empresa indisponível."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>4096)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||typeof b!=="object")return reply({error:"Operação inválida."},400);
 const sql=automationSql();
 if(b.operation==="heartbeat"){
  if(typeof b.workerId!=="string"||typeof b.version!=="string"||!/^[A-Za-z0-9_.-]{1,80}$/.test(b.workerId)||!/^[A-Za-z0-9_.-]{1,40}$/.test(b.version))return reply({error:"Identidade inválida."},400);
  const rows=await sql.query("SELECT proar_rpa_heartbeat($1,$2,$3) AS ok",[company,b.workerId,b.version]);
  return rows[0]?.ok?reply({success:true}):reply({error:"Identidade inválida."},400);
 }
 if(b.operation==="claim"){
  const rows=await sql.query("SELECT * FROM proar_rpa_claim($1)",[company]);
  return reply({job:rows[0]??null});
 }
 if(b.operation!=="finish"||!uuid(b.id)||!uuid(b.token)||typeof b.success!=="boolean")return reply({error:"Operação inválida."},400);
 let result:Record<string,unknown>;
 if(b.success){
  if(!Number.isInteger(b.httpStatus)||b.httpStatus<200||b.httpStatus>=300||typeof b.title!=="string"||b.title.length>200||!Number.isInteger(b.elapsedMs)||b.elapsedMs<0||b.elapsedMs>60000)return reply({error:"Resultado inválido."},422);
  result={httpStatus:b.httpStatus,title:b.title,elapsedMs:b.elapsedMs};
 }else{
  if(!["navigation_failed","http_failed","worker_failed"].includes(b.code))return reply({error:"Resultado inválido."},422);
  result={code:b.code};
 }
 const rows=await sql.query("SELECT proar_rpa_finish($1,$2::uuid,$3::uuid,$4,$5::jsonb) AS ok",[company,b.id,b.token,b.success,JSON.stringify(result)]);
 return rows[0]?.ok?reply({success:true}):reply({error:"Lease expirado ou tarefa indisponível."},409);
 }catch{return reply({error:"Falha no processamento."},503);}
}
