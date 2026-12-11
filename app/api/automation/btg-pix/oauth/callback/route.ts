import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {BTG_ISSUER,BTG_SANDBOX_COMPANY,btgOAuthConfig,digestState,exchangeBtgCode,sealBtg,unsealBtg} from "@/lib/automation-btg-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=30;
function back(status:string){return NextResponse.redirect("https://polartech.proar.online/automacoes/gestao?btg="+status,{status:303,headers:{"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});}
export async function GET(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany(),config=btgOAuthConfig();
 if(!config||!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"financeiro.editar")||!(await validateCompanyAccess(company)).ok)return back("denied");
 const q=request.nextUrl.searchParams,state=q.get("state")||"",code=q.get("code")||"";
 if(q.has("error")||q.get("iss")!==BTG_ISSUER||!/^[A-Za-z0-9_-]{43}$/.test(state)||!code||code.length>4096)return back("denied");
 const sql=automationSql(),hash=digestState(state);
 const [r]=await sql.query("SELECT proar_btg_oauth_consume($1,$2,$3) AS cipher",[company,hash,s.username]);
 if(typeof r?.cipher!=="string")return back("denied");
 const verifier=unsealBtg(r.cipher,config.secret,company+":"+s.username+":"+hash),token=await exchangeBtgCode(config,code,verifier);
 const cipher=sealBtg(token.accessToken,config.secret,company+":"+config.clientId+":"+BTG_SANDBOX_COMPANY);
 await sql.query("INSERT INTO proar_btg_oauth_tokens(company_id,bank_company,client_id,token_cipher,expires_at,actor) VALUES($1,$2,$3,$4,now()+($5::integer*interval '1 second'),$6) ON CONFLICT(company_id) DO UPDATE SET bank_company=EXCLUDED.bank_company,client_id=EXCLUDED.client_id,token_cipher=EXCLUDED.token_cipher,expires_at=EXCLUDED.expires_at,actor=EXCLUDED.actor,updated_at=now()",[company,BTG_SANDBOX_COMPANY,config.clientId,cipher,token.expiresIn,s.username]);
 return back("connected");
}catch{return back("failed");}}
