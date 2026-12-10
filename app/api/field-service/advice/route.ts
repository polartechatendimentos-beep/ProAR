import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {getOpenAiCredential} from "@/lib/openai-credential";
import {parseFieldAdviceMetrics} from "@/lib/field-service-advice";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 try{
  const session=sessionFromRequest(request);
  let sameOrigin=false;try{const origin=new URL(request.headers.get("origin")||"");sameOrigin=origin.protocol==="https:"&&origin.host===request.headers.get("host");}catch{}
  if(!session||session.role!=="Administrador"||!session.companyId||!sameOrigin||!hasPermission(session,"os.visualizar")||!hasPermission(session,"configuracoes.visualizar")||!hasPermission(session,"financeiro.visualizar")||!(await validateCompanyAccess(session.companyId)).ok)return reply({error:"Acesso administrativo não autorizado."},403);
  const raw=await request.text();if(raw.length>3000)return reply({error:"Indicadores inválidos."},413);
  let metrics;try{metrics=parseFieldAdviceMetrics(JSON.parse(raw));}catch{return reply({error:"Indicadores inválidos."},400);}
  const credential=await getOpenAiCredential(session.companyId);if(!credential)return reply({error:"IA não configurada. Utilize as recomendações locais."},503);
  const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+credential.apiKey,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4.1-mini",store:false,max_output_tokens:600,instructions:"Você auxilia a gestão técnica do ProAR. Recebe apenas contagens agregadas calculadas no navegador a partir da base carregada, não verificadas independentemente pelo servidor. Sugira até cinco ações internas de conferência em português brasileiro, priorizadas por dados. Explique limites: não comprova validade legal de NRs, disponibilidade física, jornada, capacidade, falha técnica, lucro ou atraso. Não invente valores, pessoas ou registros, não autorize tarefas de risco, não altere nem execute nada. Responda em texto simples.",input:JSON.stringify(metrics)}),signal:AbortSignal.timeout(12000),cache:"no-store"});
  if(!response.ok)return reply({error:"IA temporariamente indisponível."},503);
  const output=await response.json();
  const advice=String(output.output_text||output.output?.flatMap((item:{content?:{type:string;text?:string}[]})=>item.content||[]).filter((part:{type:string})=>part.type==="output_text").map((part:{text?:string})=>part.text||"").join("")||"").trim();
  if(!advice||advice.length>10000)return reply({error:"Resposta indisponível."},503);
  return reply({success:true,advice});
 }catch{return reply({error:"Não foi possível gerar a análise. Use as recomendações locais."},503);}
}
