import {NextRequest,NextResponse} from "next/server";
import {chatAccess} from "@/lib/chatdesk-store";
import {relayScenarios,simulateTechnicalRelay,type RelayScenario} from "@/lib/proar-technical-relay-simulation";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(request:NextRequest){
 const access=chatAccess(request);
 if(!access?.actor.admin||request.headers.get("X-Proar-Company-ID")!==access.companyId)return reply({error:"Simulador restrito à administração da empresa."},403);
 const scenario=request.nextUrl.searchParams.get("scenario") as RelayScenario;
 if(!relayScenarios.includes(scenario))return reply({error:"Selecione um cenário de teste válido."},422);
 return reply(simulateTechnicalRelay(scenario));
}
