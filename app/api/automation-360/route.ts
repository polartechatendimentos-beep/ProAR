
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {AutomationInput,changeAutomation,type Automation360} from "@/lib/automation-360";
import {automationCompany,readAutomation360,writeAutomation360} from "@/lib/automation-360-store";

export const runtime="nodejs";
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const forbidden=()=>json({error:"Acesso restrito à administração desta empresa."},403);
const view=(state:Automation360)=>({revision:state.revision,rules:state.rules,runs:state.runs,queue:state.queue.map(({id,trigger,source,at})=>({id,trigger,source,at}))});

export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin)return forbidden();
 const company=automationCompany(access.session,access.companyId);
 try{return json(view(await readAutomation360(await chatDb(company),company)));}
 catch{return json({error:"Não foi possível carregar as rotinas internas."},503);}
}
export async function POST(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin||request.headers.get("origin")!==request.nextUrl.origin||request.headers.get("sec-fetch-site")!=="same-origin")return forbidden();
 let body:Record<string,unknown>;
 try{
  const raw=await request.text();
  if(Buffer.byteLength(raw)>16_000)return json({error:"Solicitação muito grande."},413);
  body=JSON.parse(raw);
  if(!body||typeof body!=="object"||Array.isArray(body)||!Number.isSafeInteger(body.revision)||Number(body.revision)<0)return json({error:"Solicitação inválida."},400);
 }catch{return json({error:"Solicitação inválida."},400);}
 try{
  const company=automationCompany(access.session,access.companyId);
  const db=await chatDb(company);
  const current=await readAutomation360(db,company);
  const conflict=()=>json({error:"O painel mudou. Atualize antes de tentar novamente."},409);
  if(current.revision!==body.revision)return conflict();
  const next=changeAutomation(current,body,access.actor.username,new Date().toISOString());
  const saved=await writeAutomation360(db,current,next);
  return saved?json(view(saved)):conflict();
 }catch(error){
  if(error instanceof AutomationInput)return json({error:error.message},422);
  return json({error:"Não foi possível confirmar a ação."},503);
 }
}
