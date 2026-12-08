import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {defaultMailFlows,validateMailFlows,type MailFlowsConfig} from "@/lib/webmail-flows";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
type RecordData=MailFlowsConfig&{companyId:string};
async function load(companyId:string){
 const db=await chatDb(companyId);
 const headers=tenantHeaders(db.key);
 const id="webmail-flows:"+createHash("sha256").update(companyId).digest("hex");
 const r=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{cache:"no-store",headers});
 if(!r.ok)throw new Error();
 const rows=await r.json() as {payload:RecordData}[];
 if(!Array.isArray(rows)||rows.length>1)throw new Error();
 const previous=rows[0]?.payload??null;
 if(rows.length&&(!previous||previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||previous.revision<1))throw new Error();
 return {db,id,headers,previous,config:{revision:previous?.revision??0,rules:previous?validateMailFlows(previous.rules):defaultMailFlows()}};
}
export async function GET(req:NextRequest){
 const access=chatAccess(req);
 if(!access)return reply({error:"Entre no Atendimento."},403);
 try{return reply((await load(access.companyId)).config);}
 catch{return reply({error:"Não foi possível carregar os fluxos desta empresa."},503);}
}
export async function POST(req:NextRequest){
 const access=chatAccess(req);
 if(!access?.actor.admin||req.headers.get("origin")!==req.nextUrl.origin||req.headers.get("sec-fetch-site")!=="same-origin")return reply({error:"Somente a administração pode salvar fluxos."},403);
 let revision:number,rules:MailFlowsConfig["rules"];
 try{
  const raw=await req.text();
  if(Buffer.byteLength(raw)>48_000)return reply({error:"Configuração muito grande."},413);
  const body=JSON.parse(raw);
  if(!body||Array.isArray(body)||Object.keys(body).some(k=>k!=="revision"&&k!=="rules")||
    !Number.isSafeInteger(body.revision)||body.revision<0)return reply({error:"Configuração inválida."},400);
  revision=body.revision;rules=validateMailFlows(body.rules);
 }catch(error){return reply({error:error instanceof SyntaxError?"Configuração inválida.":error instanceof Error?error.message:"Configuração inválida."},400);}
 try{
  const {db,id,headers,previous,config}=await load(access.companyId);
  const conflict=()=>reply({error:"Outra pessoa salvou alterações. Recarregue os fluxos antes de salvar novamente."},409);
  if(config.revision!==revision)return conflict();
  const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,{companyId:access.companyId,revision:revision+1,rules});
  if(result.conflict)return conflict();
  if(result.ok)return reply({revision:revision+1,rules});
 }catch{/* Não vazar detalhes de armazenamento. */}
 return reply({error:"Não foi possível salvar os fluxos."},503);
}
