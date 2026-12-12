import {NextRequest,NextResponse} from "next/server";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {validateCompanyAccess} from "@/lib/company-access";
import {btgWebhookConfig,authorizedBtgWebhook,parseBtgWebhook} from "@/lib/automation-btg-webhook";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=10;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
export async function POST(request:NextRequest){
 const config=btgWebhookConfig();
 if(!config)return reply({error:"Webhook indisponível."},503);
 if(!authorizedBtgWebhook(request.headers.get("authorization")||"",config.secret))return reply({error:"Não autorizado."},401);
 if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!request.body)return reply({error:"Conteúdo inválido."},415);
 let event:ReturnType<typeof parseBtgWebhook>;
 try{
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>32768)return reply({error:"Mensagem muito grande."},413);chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const x=request.headers.get("x-correlation-id"),y=request.headers.get("correlation-id");
 if(x&&y&&x!==y)return reply({error:"Correlação divergente."},400);
 event=parseBtgWebhook(JSON.parse(Buffer.concat(chunks).toString("utf8")),x||y||"",config);
 }catch{return reply({error:"Notificação inválida."},400);}
 try{
 const company=primaryAutomationCompany();
 if(!(await validateCompanyAccess(company)).ok)return reply({error:"Empresa indisponível."},503);
 const [r]=await automationSql().query("SELECT proar_btg_sandbox_webhook_receive($1,$2::uuid,$3,$4,$5,$6,$7,$8,$9) AS result",[company,event.webhookId,event.correlation,event.event,event.bank,event.bankId,event.txId,event.locationId,event.cents]);
 if(r?.result==="accepted"||r?.result==="duplicate")return reply({received:true});
 if(r?.result==="unmatched")return reply({error:"Cobrança não vinculada."},409);
 if(r?.result==="conflict")return reply({error:"Correlação conflitante."},409);
 return reply({error:"Notificação não registrada."},400);
 }catch{return reply({error:"Registro indisponível."},503);}
}
