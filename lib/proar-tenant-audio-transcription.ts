import {normalizeAudioTranscript} from "./proar-attendance-audio-evidence.ts";
type Audio={bytes:Uint8Array;mime:string;kind:string};
type Credential={apiKey:string;source:"company"|"environment"};
const formats:Record<string,string>={"audio/ogg":"ogg","audio/mpeg":"mp3","audio/mp4":"m4a","audio/wav":"wav","audio/webm":"webm"};
/** Server-only provider adapter. This uses the tenant's already validated key,
 * never a global fallback. Caller must verify origin and permission first.
 * No account number, customer name, ID or chat history is sent with audio. */
export async function transcribeTenantAudio(credential:Credential|null,data:Audio,fetcher:typeof fetch=fetch){
 if(!credential||credential.source!=="company"||!credential.apiKey)return {status:"credential_unavailable" as const};
 const suffix=formats[data.mime];
 if(data.kind!=="áudio"||!suffix||data.bytes.byteLength===0||data.bytes.byteLength>4*1024*1024)return {status:"invalid_audio" as const};
 const form=new FormData();
 form.append("model","gpt-transcribe");
 form.append("file",new Blob([Uint8Array.from(data.bytes).buffer],{type:data.mime}),"audio."+suffix);
 try{
  const response=await fetcher("https://api.openai.com/v1/audio/transcriptions",{method:"POST",headers:{Authorization:"Bearer "+credential.apiKey},body:form,cache:"no-store",redirect:"error",signal:AbortSignal.timeout(25000)});
  if(!response.ok)return {status:response.status===401||response.status===403?"credential_unavailable" as const:response.status===429?"rate_limited" as const:"provider_unavailable" as const};
  if(!response.body)return {status:"unreadable" as const};
  const reader=response.body.getReader();let size=0;const decoder=new TextDecoder();let raw="";
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128*1024){await reader.cancel();return {status:"unreadable" as const};}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
  const payload=JSON.parse(raw),text=normalizeAudioTranscript(payload?.text);
  return text?{status:"review_required" as const,text}:{status:"unreadable" as const};
 }catch{return {status:"provider_unavailable" as const};}
}
