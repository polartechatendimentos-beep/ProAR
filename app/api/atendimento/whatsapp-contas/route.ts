import {NextRequest,NextResponse} from "next/server";
import {createHash} from "node:crypto";
import {chatAccess,chatDb} from "@/lib/chatdesk-store";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {additionalWhatsAppChannels} from "@/lib/whatsapp-channel-identity";
import {databaseFetch} from "@/lib/supabase-rest";
import {tenantHeaders} from "@/lib/tenant-rest";
import {commitJsonState} from "@/lib/state-commit";
import {generalInboxNumber,purposeLabel,prospectAccountFor,isDedicatedProspectNumber} from "@/lib/proar-whatsapp-purpose";
export const runtime="nodejs";
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const labelKey=(companyId:string)=>"whatsapp-account-labels:"+createHash("sha256").update(companyId).digest("hex");
type Labels={companyId:string;revision:number;names:Record<string,string>;defaultAccountNumber?:string};
async function labels(companyId:string){
 const db=await chatDb(companyId);
 const id=labelKey(companyId);
 const res=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=1",{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!res.ok)throw Error("Rótulos indisponíveis.");
 const rows=await res.json(),previous=rows[0]?.payload as Labels|undefined;
 if(previous&&(previous.companyId!==companyId||!Number.isSafeInteger(previous.revision)||!previous.names||typeof previous.names!=="object"))throw Error("Rótulos inválidos.");
 return {db,id,previous};
}
async function realAccounts(companyId:string){
 await assertActiveWhatsAppCompany(companyId);
 const principal=(await evolutionConnection(companyId))?.config;
 const channels=["principal",...additionalWhatsAppChannels] as const;
 const accounts=await Promise.all(channels.map(async channel=>{
   const config=channel==="principal"?principal:extraEvolutionConfig(companyId,channel);
   const origin=config?await verifiedWhatsAppOrigin(config,channel):undefined;
   return {channel,accountNumber:origin?.accountNumber};
 }));
 const duplicates=new Set(accounts.filter(a=>a.accountNumber&&accounts.filter(b=>b.accountNumber===a.accountNumber).length>1).map(a=>a.accountNumber));
 return accounts.map(a=>({channel:a.channel,accountNumber:duplicates.has(a.accountNumber)?undefined:a.accountNumber,conflict:duplicates.has(a.accountNumber)}));
}
export async function GET(request:NextRequest){
 const access=chatAccess(request);if(!access)return reply({error:"Acesso negado."},403);
 try{
  const [accounts,stored]=await Promise.all([realAccounts(access.companyId),labels(access.companyId)]);
  return reply({accounts:accounts.map(a=>({...a,label:purposeLabel(access.companyId,a.accountNumber)||(a.accountNumber?stored.previous?.names[a.accountNumber]:undefined)})),defaultAccountNumber:generalInboxNumber(access.companyId,stored.previous?.defaultAccountNumber),prospectAccount:prospectAccountFor(access.companyId,accounts)});
 }catch{return reply({error:"Não foi possível confirmar os números."},503);}
}
export async function POST(request:NextRequest){
 const access=chatAccess(request);if(!access?.actor.admin||request.headers.get("sec-fetch-site")!=="same-origin"||request.headers.get("origin")!==request.nextUrl.origin)return reply({error:"Acesso negado."},403);
 try{
  const raw=await request.text();if(raw.length>2000)return reply({error:"Solicitação inválida."},400);
  const body=JSON.parse(raw);
  const number=body?.accountNumber,label=typeof body?.label==="string"?body.label.trim():"";
  if(typeof number!=="string"||!/^[1-9]\d{9,14}$/.test(number)||!label||label.length>40||/[\u0000-\u001f\u007f]/.test(label))return reply({error:"Informe um nome válido."},400);
  if(body.makeDefault===true&&isDedicatedProspectNumber(access.companyId,number))return reply({error:"O número de Prospecção não pode substituir o Geral."},409);
  const accounts=await realAccounts(access.companyId);
  if(accounts.filter(a=>a.accountNumber===number).length!==1)return reply({error:"Número de origem não confirmado. Atualize a conexão."},409);
  const {db,id,previous}=await labels(access.companyId);
  const names={...(previous?.names||{}),[number]:label};
  if(Object.keys(names).length>100)return reply({error:"Limite de nomes atingido."},409);
  const next={companyId:access.companyId,revision:(previous?.revision||0)+1,names,...(body.makeDefault===true?{defaultAccountNumber:number}:previous?.defaultAccountNumber?{defaultAccountNumber:previous.defaultAccountNumber}:{})};
  const result=await commitJsonState(databaseFetch,db.url,tenantHeaders(db.key),id,previous||null,next);
  if(!result.ok)return reply({error:"Configuração alterada. Atualize e tente novamente."},409);
  return reply({saved:true,message:"Identificação salva com sucesso."});
 }catch{return reply({error:"Não foi possível salvar a identificação."},503);}
}
