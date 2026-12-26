import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,sessionCompany,hasPermission,type Permission} from "../../../lib/permissions";
import {parseInternalQuery,internalQueryAllowed,answerInternalQuery} from "../../../lib/proar-internal-assistant";
import {GET as readOperationalState} from "../state/route";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const session=sessionFromRequest(request);if(!session)return reply({error:"Entre novamente no ProAR."},401);
 const scope=sessionCompany(session);if(!scope.ok)return reply({error:scope.error},scope.status);
 const companyId=String(session.companySlug||"").toLowerCase()==="polartech"?"polartech-principal":scope.companyId;
 return reply({companyId,username:session.username});
}
export async function POST(request:NextRequest){
 const session=sessionFromRequest(request);if(!session)return reply({error:"Entre novamente no ProAR."},401);
 const scope=sessionCompany(session);if(!scope.ok)return reply({error:scope.error},scope.status);
 const raw=await request.text();if(raw.length>2048)return reply({error:"Escreva uma consulta curta."},413);
 let body:{message?:unknown;companyId?:unknown};try{body=JSON.parse(raw);}catch{return reply({error:"Consulta inválida."},400);}
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.message!=="string"||body.message.length>300)return reply({error:"Escreva uma pergunta de até 300 caracteres."},422);
 const company=String(session.companySlug||"").toLowerCase()==="polartech"?"polartech-principal":scope.companyId;
 if(body.companyId!==company)return reply({error:"A empresa ativa não corresponde à sessão."},403);
 const query=parseInternalQuery(body.message);
 if(!query)return reply({answer:"Por enquanto, a ProAR IA consulta agenda de hoje ou amanhã, OS abertas e atrasadas, uma OS pelo número, clientes pelo nome, orçamentos, estoque e contas vencidas. Não realizo alterações. Escolha uma consulta sugerida ou escreva nesses formatos."});
 if(!internalQueryAllowed(query,session,p=>hasPermission(session,p as Permission)))return reply({error:"Seu perfil não possui acesso a esta consulta."},403);
 try{
  // Mesma fonte e projeção do ERP, com sessão de empresa obrigatória: o GET
  // não entra na consolidação com gravação de sessões legadas sem empresa.
  if(request.nextUrl.searchParams.has("include"))return reply({error:"Consulta inválida."},400);
  const response=await readOperationalState(request);
  if(!response.ok)return reply({error:"Não foi possível consultar os dados agora. Tente novamente."},503);
  const result=await response.json();
  if(result.canonicalCompanyId!==company||!result.state||result.state._companyId&&result.state._companyId!==company)return reply({error:"Não foi possível confirmar a base da empresa."},503);
  return reply({...answerInternalQuery(query,result.state),source:"Sistema ProAR",consultedAt:new Date().toISOString()});
 }catch{return reply({error:"Consulta indisponível. Nenhuma alteração foi realizada."},503);}
}
