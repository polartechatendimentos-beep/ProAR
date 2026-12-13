import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {btgOAuthConfig,digestState,startAuthorization,sealBtg} from "@/lib/automation-btg-oauth";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){try{
 const s=sessionFromRequest(request),company=primaryAutomationCompany();
 if(!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"financeiro.editar")||request.headers.get("origin")!==request.nextUrl.origin||!(await validateCompanyAccess(company)).ok)return reply({error:"Acesso restrito."},403);
 const config=btgOAuthConfig();if(!config)return reply({error:"Aplicativo OAuth de testes não configurado."},428);
 const raw=await request.text();if(raw.length>1000)return reply({error:"Solicitação inválida."},400);
 const body=JSON.parse(raw),sql=automationSql();
 if(body?.operation==="disconnect"){await sql.query("SELECT proar_btg_oauth_disconnect($1)",[company]);return reply({success:true});}
 if(body?.operation!=="authorize"||body.confirm!==true)return reply({error:"Autorização explícita necessária."},400);
 const a=startAuthorization(config.clientId,config.redirectUri,config.confidential),hash=digestState(a.state);
 await sql.query("SELECT proar_btg_oauth_begin($1,$2,$3,$4)",[company,hash,s.username,sealBtg(a.verifier,config.secret,company+":"+s.username+":"+hash+":"+config.clientId+":"+config.confidential)]);
 return reply({authorizationUrl:a.url});
}catch{return reply({error:"Não foi possível preparar autorização."},503);}}
