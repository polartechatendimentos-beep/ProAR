import {NextRequest,NextResponse} from "next/server";
import {technicalBaseAccess} from "@/lib/technical-base-access";
import {catalogCodeLookup} from "@/lib/proar-technical-code-lookup";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request:NextRequest){
 const access=technicalBaseAccess(request);if(!access.ok)return reply({error:access.error},access.status);
 const raw=await request.text();if(raw.length>1500)return reply({error:"Consulta muito extensa."},413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return reply({error:"Consulta inválida."},400);}
 if(!body||typeof body!=="object"||Array.isArray(body)||["brand","model","code","companyId"].some(key=>typeof body[key]!=="string"||String(body[key]).length>120))return reply({error:"Informe marca, modelo e código."},422);
 const companyId=String(access.session.companySlug||"").toLowerCase()==="polartech"?"polartech-principal":access.companyId;
 if(body.companyId!==companyId)return reply({error:"Acesso negado para outra empresa."},403);
 return reply(catalogCodeLookup({brand:String(body.brand),model:String(body.model),code:String(body.code)}));
}
