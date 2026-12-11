import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {btgCompanySession} from "@/lib/automation-btg-session";
import {observeBtgSandboxCharge} from "@/lib/automation-btg-pix";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function GET(request:NextRequest){
 const secret=process.env.CRON_SECRET||"",a=Buffer.from(request.headers.get("authorization")||""),b=Buffer.from("Bearer "+secret);
 if(!secret||a.length!==b.length||!timingSafeEqual(a,b))return reply({error:"Não autorizado."},401);
 if(process.env.PROAR_BTG_SANDBOX_POLL_ENABLED!=="true")return reply({status:"disabled"});
 const company=primaryAutomationCompany();
 try{
 if(!(await validateCompanyAccess(company)).ok)return reply({status:"company_unavailable"},403);
 const session=await btgCompanySession(company);
 if(!session.config)return reply({status:"authorization_unavailable"});
 const sql=automationSql(),[job]=await sql.query("SELECT * FROM proar_btg_poll_claim($1)",[company]);
 if(!job)return reply({status:"idle"});
 let outcome="error",endToEnd:string|null=null;
 try{
 if(job.bank_company!==session.config.company)throw Error("Escopo divergente.");
 const result=await observeBtgSandboxCharge(session.config,{company:session.config.company,cents:Number(job.amount_cents),bankId:String(job.bank_id),txId:String(job.tx_id),locationId:String(job.location_id)});
 outcome=result.status;endToEnd=result.endToEnd;
 }catch{ /* Failed reads never count as confirmed payments. */ }
 const [r]=await sql.query("SELECT proar_btg_poll_finish($1,$2::uuid,$3::uuid,$4,$5) AS ok",[company,job.charge_id,job.lease,outcome,endToEnd]);
 return reply({status:r?.ok?"recorded":"stale",observation:outcome});
 }catch{return reply({status:"unavailable"},503);}
}
