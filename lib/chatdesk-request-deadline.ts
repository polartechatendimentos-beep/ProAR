/** Bound reads and writes without silently retrying requests. A caller must reconcile an uncertain write. */
export class ChatdeskRequestTimeout extends Error {
  constructor(){super("O prazo da consulta foi excedido.");this.name="ChatdeskRequestTimeout";}
}
export async function chatdeskJson<T=any>(url:string,init:RequestInit,timeoutMs:number):Promise<{response:Response;data:T}>{
  const parent=init.signal,controller=new AbortController();
  let expired=false;
  const cancel=()=>controller.abort();
  if(parent?.aborted)cancel();else parent?.addEventListener("abort",cancel,{once:true});
  const timer=setTimeout(()=>{expired=true;controller.abort();},timeoutMs);
  try{
    const response=await fetch(url,{...init,signal:controller.signal});
    const data=await response.json() as T;
    if(expired)throw new ChatdeskRequestTimeout();
    return {response,data};
  }catch(error){if(expired)throw new ChatdeskRequestTimeout();throw error;}
  finally{clearTimeout(timer);parent?.removeEventListener("abort",cancel);}
}
