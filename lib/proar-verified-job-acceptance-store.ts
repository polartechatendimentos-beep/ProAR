import {resolveTenantDb,tenantHeaders} from "./tenant-rest";
import {databaseFetch} from "./supabase-rest";
import {evolutionJobId} from "./evolution-jobs";
import {verifiedSenderSource} from "./evolution-verified-sender";
import {acceptedVerifiedJob,type ExpectedVerifiedJob} from "./proar-verified-job-acceptance";
/** Only the exact durable job ID is read. No provider call, resend or
 * ambiguous search by last digits / message text. */
export async function readVerifiedJobAcceptance(expect:ExpectedVerifiedJob){
 const db=await resolveTenantDb(expect.companyId);
 if(!db.url||!db.key)throw Error("Base da empresa indisponível.");
 const id=evolutionJobId(expect.companyId,verifiedSenderSource(expect.sourceId,expect.origin));
 const r=await databaseFetch(db.url+"/rest/v1/proar_state?select=payload&id=eq."+encodeURIComponent(id)+"&limit=2",{headers:tenantHeaders(db.key),cache:"no-store"});
 if(!r.ok)throw Error("Histórico de envio indisponível.");
 const rows=await r.json();
 if(!Array.isArray(rows)||rows.length!==1)return null;
 return acceptedVerifiedJob(rows[0]?.payload,expect);
}
