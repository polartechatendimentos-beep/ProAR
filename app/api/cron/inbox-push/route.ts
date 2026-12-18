import {NextRequest,NextResponse} from "next/server";
import {runInboxPush} from "@/lib/chatdesk-inbox-push-store";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(request:NextRequest){
 if(!process.env.CRON_SECRET||request.headers.get("authorization")!=="Bearer "+process.env.CRON_SECRET)return NextResponse.json({error:"Não autorizado."},{status:401});
 try{return NextResponse.json(await runInboxPush());}catch{return NextResponse.json({error:"Falha na consulta ou entrega de notificações."},{status:503});}
}
