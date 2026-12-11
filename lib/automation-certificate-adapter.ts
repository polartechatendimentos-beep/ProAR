// Separately contracted, authorized certificate verification adapter.
// This is a ProAR interface contract, not an official issuer API.
export type CertificateRequest={documentId:string;sha256:string;category:string;companyDocument:string};
export function certificateAdapterConfigured(){
 try{const u=new URL(process.env.PROAR_CERTIFICATE_ADAPTER_URL||"");return process.env.PROAR_CERTIFICATE_ADAPTER_ENABLED==="true"&&u.protocol==="https:"&&!u.username&&!u.password&&!u.hash&&!u.port&&(process.env.PROAR_CERTIFICATE_ADAPTER_TOKEN||"").length>=32;}catch{return false;}
}
export function validateCertificateResponse(raw:unknown,request:CertificateRequest){
 if(!raw||typeof raw!=="object")throw Error("Resposta inválida.");
 const r=raw as Record<string,unknown>;
 if(r.documentId!==request.documentId||r.sha256!==request.sha256||r.category!==request.category||r.companyDocument!==request.companyDocument||!["confirmed","divergent","unavailable"].includes(String(r.outcome))||typeof r.protocol!=="string"||!/^[a-zA-Z0-9_.:/-]{3,120}$/.test(r.protocol)||typeof r.checkedAt!=="string"||!Number.isFinite(Date.parse(r.checkedAt))||Math.abs(Date.now()-Date.parse(r.checkedAt))>300000)throw Error("Evidência divergente ou desatualizada.");
 return {outcome:String(r.outcome),protocol:r.protocol,checkedAt:r.checkedAt};
}
export async function queryCertificateAdapter(request:CertificateRequest){
 if(!certificateAdapterConfigured())throw Error("Adaptador não configurado.");
 const response=await fetch(process.env.PROAR_CERTIFICATE_ADAPTER_URL!,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.PROAR_CERTIFICATE_ADAPTER_TOKEN},body:JSON.stringify(request),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok||!response.body)throw Error("Consulta não confirmada.");
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384)throw Error("Resposta acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return validateCertificateResponse(JSON.parse(Buffer.concat(chunks).toString("utf8")),request);
}
