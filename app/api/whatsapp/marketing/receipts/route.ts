import {NextRequest,NextResponse} from "next/server";
import {primaryAutomationCompany} from "@/lib/automation-production";
import {parseCloudReceipts,type CloudMarketingConfig} from "@/lib/chatdesk-cloud-marketing";
import {verifyWebhookChallenge,applyMarketingReceipts} from "@/lib/chatdesk-cloud-receipt-worker";
import {readMarketingLedger,commitMarketingLedger} from "@/lib/chatdesk-marketing-ledger-store";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=60;
const reply=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
const enabled=()=>process.env.PROAR_META_MARKETING_RECEIPTS_ENABLED==="true";
const config=():CloudMarketingConfig=>({companyId:primaryAutomationCompany(),phoneNumberId:process.env.PROAR_META_MARKETING_PHONE_ID||"",wabaId:process.env.PROAR_META_MARKETING_WABA_ID||"",apiVersion:process.env.PROAR_META_MARKETING_API_VERSION||"",accessToken:process.env.PROAR_META_MARKETING_ACCESS_TOKEN||"",appSecret:process.env.PROAR_META_MARKETING_APP_SECRET||""});
export async function GET(request:NextRequest){
 if(!enabled())return reply({error:"Indisponível."},404);
 const challenge=verifyWebhookChallenge(request.nextUrl.searchParams,process.env.PROAR_META_MARKETING_VERIFY_TOKEN||"");
 if(challenge===null)return reply({error:"Não autorizado."},403);
 return new NextResponse(challenge,{headers:{"Content-Type":"text/plain","Cache-Control":"private, no-store"}});
}
export async function POST(request:NextRequest){
 if(!enabled())return reply({error:"Indisponível."},404);
 if(Number(request.headers.get("content-length")||0)>256000)return reply({error:"Payload grande demais."},413);
 const c=config();let receipts;
 try{const raw=new Uint8Array(await request.arrayBuffer());receipts=parseCloudReceipts(raw,request.headers.get("x-hub-signature-256")||"",c);}
 catch{return reply({error:"Webhook inválido."},403);}
 if(receipts.length>100)return reply({error:"Lote grande demais."},413);
 try{
  const summary=await applyMarketingReceipts(c.companyId,receipts,{
   now:()=>new Date().toISOString(),
   read:async phone=>(await readMarketingLedger(c.companyId,phone)).previous,
   commit:async(phone,previous,next)=>commitMarketingLedger(c.companyId,phone,previous.revision,next)
  });
  return reply({received:true},summary.retry?503:200);
 }catch{return reply({error:"Falha na conciliação."},503);}
}
