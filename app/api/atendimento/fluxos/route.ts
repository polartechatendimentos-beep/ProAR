import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {sessionFromRequest} from "@/lib/permissions";
import {assertActiveWhatsAppCompany} from "@/lib/evolution-tenant";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {validateMessageFlowTexts} from "@/lib/chatdesk-message-flows";

export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
type Draft={companyId:string;revision:number;texts:Record<string,string>};
const draftId=(companyId:string)=>"chatdesk-message-drafts:"+createHash("sha256").update(companyId).digest("hex");
async function readDraft(companyId:string){
  await assertActiveWhatsAppCompany(companyId);
  const db=await chatDb(companyId);
  const id=draftId(companyId);
  const headers=tenantHeaders(db.key);
  const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers,cache:"no-store"});
  if(!response.ok)throw new Error("Rascunhos indisponíveis.");
  const rows=await response.json() as {payload:Draft}[];
  if(!Array.isArray(rows)||rows.length>1)throw new Error("Rascunho inconsistente.");
  const previous=rows[0]?.payload??null;
  if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||previous.revision<1))throw new Error("Rascunho inconsistente.");
  return {db,id,headers,previous,texts:validateMessageFlowTexts(previous?.texts??{})};
}
function denied(request:NextRequest){
  return sessionFromRequest(request)?reply({error:"Somente administradores da empresa acessam estes rascunhos."},403):reply({error:"Entre no ProAR para acessar os fluxos."},401);
}
export async function GET(request:NextRequest){
  const access=chatAccess(request);
  if(!access?.actor.admin)return denied(request);
  try{
    const {previous,texts}=await readDraft(access.companyId);
    return reply({revision:previous?.revision??0,texts});
  }catch{
    return reply({error:"Não foi possível carregar os rascunhos da empresa."},503);
  }
}
export async function POST(request:NextRequest){
  if(request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem inválida."},403);
  const access=chatAccess(request);
  if(!access?.actor.admin)return denied(request);
  let revision:number,texts:Record<string,string>;
  try{
    const raw=await request.text();
    if(Buffer.byteLength(raw)>90_000)return reply({error:"Rascunho muito grande."},413);
    const body=JSON.parse(raw);
    // No activation, mode, tenant, runtime, or destination fields are accepted.
    if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).some(key=>key!=="revision"&&key!=="texts")||
      !Number.isSafeInteger(body.revision)||body.revision<0)return reply({error:"Rascunho inválido."},400);
    revision=body.revision;
    texts=validateMessageFlowTexts(body.texts);
  }catch(error){
    return reply({error:error instanceof SyntaxError?"Rascunho inválido.":error instanceof Error?error.message:"Rascunho inválido."},400);
  }
  try{
    const {db,id,headers,previous}=await readDraft(access.companyId);
    const conflict=()=>reply({error:"Outro administrador alterou os rascunhos. Recarregue antes de salvar novamente."},409);
    if(revision!==(previous?.revision??0))return conflict();
    const payload:Draft={companyId:access.companyId,revision:revision+1,texts};
    const result=await commitJsonState(databaseFetch,db.url,headers,id,previous,payload);
    if(result.conflict)return conflict();
    if(!result.ok)return reply({error:"Não foi possível salvar os rascunhos."},503);
    return reply({saved:true,revision:payload.revision,texts});
  }catch{
    return reply({error:"Não foi possível salvar os rascunhos."},503);
  }
}
