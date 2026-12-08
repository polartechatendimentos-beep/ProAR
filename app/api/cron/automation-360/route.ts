
import {timingSafeEqual} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {supabaseRest} from "@/lib/supabase-rest";
import {resolveTenantDb} from "@/lib/tenant-rest";
import {drainAutomation360} from "@/lib/automation-360-store";
export const runtime="nodejs";
export const maxDuration=120;
export async function GET(request:NextRequest){
 const secret=process.env.CRON_SECRET;
 const got=Buffer.from(request.headers.get("authorization")||"");
 const expected=Buffer.from("Bearer "+(secret||""));
 if(!secret||got.length!==expected.length||!timingSafeEqual(got,expected))return NextResponse.json({error:"Não autorizado."},{status:401});
 const started=Date.now();
 let processed=0,errors=0;
 // Includes the canonical company used by the historical ProAR state route.
 const ids=new Set<string>([process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal"]);
 try{
  for(let offset=0;offset<1000;offset+=100){
   if(Date.now()-started>90_000)break;
   const r=await supabaseRest("proar_companies?select=id&status=eq.active&order=id.asc&limit=100&offset="+offset);
   if(!r.ok)throw new Error();
   const rows=await r.json() as {id:string}[];
   for(const row of rows)if(typeof row.id==="string"&&row.id)ids.add(row.id);
   if(rows.length<100)break;
  }
 }catch{errors++;}
 for(const id of ids){
  if(Date.now()-started>90_000)return NextResponse.json({processed,errors,deferred:true});
  try{const db=await resolveTenantDb(id);if(db.url&&db.key)processed+=await drainAutomation360(db,id);}
  catch{errors++;}
 }
 return NextResponse.json({processed,errors},{status:errors?503:200});
}
