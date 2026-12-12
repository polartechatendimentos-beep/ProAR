import {NextRequest,NextResponse} from "next/server";
import {sessionFromRequest,hasPermission} from "@/lib/permissions";
import {validateCompanyAccess} from "@/lib/company-access";
import {automationSql,primaryAutomationCompany} from "@/lib/automation-production";
import {validatedBtgQr} from "@/lib/automation-btg-pix";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export const maxDuration=15;
export async function GET(request:NextRequest){try{
 // A desativação do sandbox também impede consultas externas de QR já armazenados.
 if(process.env.PROAR_BTG_SANDBOX_ENABLED!=="true")return new NextResponse(null,{status:503,headers:{"Cache-Control":"no-store"}});
 const s=sessionFromRequest(request),company=primaryAutomationCompany(),id=request.nextUrl.searchParams.get("id")||"";
 if(!s||s.companyId!==company||s.role!=="Administrador"||!hasPermission(s,"financeiro.visualizar")||!(await validateCompanyAccess(company)).ok)return new NextResponse(null,{status:403});
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))return new NextResponse(null,{status:400});
 const [r]=await automationSql().query("SELECT qr_url,bank_company,location_id FROM proar_btg_pix_sandbox WHERE company_id=$1 AND id=$2::uuid AND status IN ('active','review')",[company,id]);
 const url=r&&validatedBtgQr(r.qr_url,String(r.bank_company),String(r.location_id));
 if(!url)return new NextResponse(null,{status:404});
 const response=await fetch(url,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
 if(!response.ok||!response.body||response.headers.get("content-type")?.split(";")[0]!=="image/png")return new NextResponse(null,{status:502});
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>262144)throw Error("QR acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 const bytes=Buffer.concat(chunks);
 if(bytes.length<24||bytes.subarray(0,8).toString("hex")!=="89504e470d0a1a0a"||bytes.subarray(12,16).toString()!=="IHDR"||bytes.readUInt32BE(16)>1024||bytes.readUInt32BE(20)>1024)return new NextResponse(null,{status:502});
 return new NextResponse(new Uint8Array(bytes),{headers:{"Content-Type":"image/png","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'"}});
}catch{return new NextResponse(null,{status:503});}}
