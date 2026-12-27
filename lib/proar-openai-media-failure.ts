/** Classify the provider status without exposing provider messages or credentials.
 * Both rate-limit and exhausted quota can use 429; only an explicit provider
 * error code/type identifies quota, not the status alone. */
export async function openAiMediaFailure(response:Response):Promise<"credential_unavailable"|"quota_exhausted"|"rate_limited"|"provider_unavailable">{
 if(response.status===401||response.status===403)return "credential_unavailable";
 if(response.status!==429)return "provider_unavailable";
 if(!response.body)return "rate_limited";
 const reader=response.body.getReader(),decoder=new TextDecoder();let length=0,raw="";
 try{
  while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>16384){await reader.cancel();return "rate_limited";}raw+=decoder.decode(value,{stream:true});}
  raw+=decoder.decode();const error=JSON.parse(raw)?.error;
  return error?.code==="insufficient_quota"||error?.type==="insufficient_quota"?"quota_exhausted":"rate_limited";
 }catch{return "rate_limited";}finally{reader.releaseLock();}
}
