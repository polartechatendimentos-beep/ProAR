import { NextRequest, NextResponse } from "next/server";
import { requirePermission, sessionCompany } from "../../../../lib/permissions";
import { validateCompanyAccess } from "../../../../lib/company-access";
import { supabaseRest } from "../../../../lib/supabase-rest";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=45;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(request: NextRequest) {
 const access=requirePermission(request,"fiscal.consultar");
 if(!access.ok)return reply({error:access.error},access.status);
 if(request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Origem não autorizada."},403);
 try{
 const raw=await request.text();if(Buffer.byteLength(raw)>2000)return reply({error:"Solicitação muito grande."},413);
 let body;try{body=JSON.parse(raw);}catch{return reply({error:"JSON inválido."},400);}
 if(!body||typeof body!=="object"||Array.isArray(body)||typeof body.cnpj!=="string"||(body.companyId!==undefined&&typeof body.companyId!=="string"))return reply({error:"Solicitação inválida."},400);
 const scope=sessionCompany(access.session,body.companyId||"");
 if(!scope.ok)return reply({error:scope.error},scope.status);
 if(!scope.companyId||!(await validateCompanyAccess(scope.companyId)).ok)return reply({error:"Empresa indisponível."},403);
 const document=body.cnpj.replace(/\D/g,"");
 if(document.length!==14)return reply({error:"Cadastre o CNPJ da empresa antes da consulta."},400);
 const registry=await supabaseRest("proar_companies?select=cnpj&id=eq."+encodeURIComponent(scope.companyId)+"&limit=1");
 if(!registry.ok)return reply({error:"Não foi possível verificar o CNPJ cadastrado."},503);
 const rows=await registry.json();
 if(!Array.isArray(rows)||String(rows[0]?.cnpj??"").replace(/\D/g,"")!==document)return reply({error:"CNPJ não corresponde à empresa autenticada."},403);
 const providerUrl=process.env.NFE_DISTRIBUTION_API_URL,providerToken=process.env.NFE_DISTRIBUTION_API_TOKEN;
 if(!providerUrl||!providerToken)return reply({error:"Configure o certificado A1 e o provedor de Distribuição DF-e nas Configurações Fiscais."},428);
 const url=new URL(providerUrl);
 if(url.protocol!=="https:"||url.username||url.password||url.hash)return reply({error:"Destino fiscal não autorizado."},503);
 const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+providerToken},body:JSON.stringify({cnpj:document,companyId:scope.companyId,requestedBy:access.session.username}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(30000)});
 if(!response.ok||!response.body)return reply({error:"O provedor não confirmou a consulta de documentos destinados."},502);
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>8*1024*1024)throw Error("Resposta acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const result=JSON.parse(Buffer.concat(chunks).toString("utf8"));
 return reply(result);
 }catch{return reply({error:"Consulta DF-e não confirmada."},503);}
}
