import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {procurementAccess} from "@/lib/procurement/access";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const uuid=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const date=(v:unknown)=>v===null||(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v);
async function access(request:NextRequest){const s=sessionFromRequest(request),company=primaryAutomationCompany();if(!s||s.role!=="Administrador"||s.companyId!==company||!(await validateCompanyAccess(company)).ok)return null;return {company,actor:s.username,dossier:procurementAccess(request).ok,editDossier:hasPermission(s,"licitacoes.editar")};}
export async function GET(request:NextRequest){try{
 const a=await access(request);if(!a)return reply({error:"Acesso restrito."},403);
 const sql=automationSql(),[files,history]=await Promise.all([
 sql.query('SELECT f.source_kind AS "kind",f.file_id AS id,f.label,f.parent_id AS "parentId",f.sha256,f.size_bytes AS size,f.created_at AS "createdAt",c.category,c.review_date::text AS "reviewDate",c.hold,c.note,c.actor,c.revision,coalesce(c.review_date<=(now() AT TIME ZONE \'America/Sao_Paulo\')::date,false) AS "reviewDue" FROM proar_ged_files($1) f LEFT JOIN proar_ged_classification c ON c.company_id=$1 AND c.source_kind=f.source_kind AND c.file_id=f.file_id WHERE ($2::boolean OR f.source_kind=\'contract\') ORDER BY f.created_at DESC LIMIT 500',[a.company,a.dossier]),
 sql.query('SELECT id,source_kind AS kind,file_id AS "fileId",snapshot,actor,created_at AS "createdAt" FROM proar_ged_classification_history WHERE company_id=$1 AND ($2::boolean OR source_kind=\'contract\') ORDER BY id DESC LIMIT 500',[a.company,a.dossier])]);return reply({files,history,editDossier:a.editDossier});
 }catch{return reply({error:"Índice documental indisponível."},503);}}
export async function POST(request:NextRequest){try{
 const a=await access(request);if(!a||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso restrito."},403);
 const raw=await request.text();if(Buffer.byteLength(raw)>8000)return reply({error:"Solicitação muito grande."},413);
 let b;try{b=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!b||!uuid(b.id)||!["contract","dossier"].includes(b.kind)||!["contract","amendment","proof","notice","attachment","other"].includes(b.category)||!date(b.reviewDate)||typeof b.hold!=="boolean"||typeof b.note!=="string"||b.note.trim().length<5||b.note.trim().length>1000||!Number.isInteger(b.revision)||b.revision<0||b.revision>=2147483647)return reply({error:"Classificação inválida."},400);
 if(b.kind==="dossier"&&(!a.dossier||!a.editDossier))return reply({error:"Acesso restrito."},403);
 const [r]=await automationSql().query("SELECT proar_ged_classify($1,$2,$3::uuid,$4,$5::date,$6,$7,$8,$9) AS ok",[a.company,b.kind,b.id,b.category,b.reviewDate,b.hold,b.note,b.revision,a.actor]);return r?.ok?reply({success:true}):reply({error:"Arquivo não encontrado ou classificação alterada. Atualize."},409);
 }catch{return reply({error:"Classificação não confirmada."},503);}}
