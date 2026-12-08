import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processAutomationQueue } from "@/lib/automation-queue";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + (secret || ""));
  if (!secret || received.length !== expected.length || !timingSafeEqual(received,expected)) {
    return NextResponse.json({error:"Não autorizado."},{status:401});
  }
  try { return NextResponse.json({success:true,...await processAutomationQueue()}); }
  catch(error) { console.error("automation cron",error); return NextResponse.json({error:"Falha na fila."},{status:500}); }
}
