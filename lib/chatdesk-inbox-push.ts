import {createECDH,createPrivateKey,sign} from "node:crypto";
const hosts=new Set(["fcm.googleapis.com","updates.push.services.mozilla.com","web.push.apple.com"]);
export function safePushEndpoint(raw:unknown){
 if(typeof raw!=="string"||raw.length>2048)throw Error("Inscrição inválida.");
 const u=new URL(raw);
 if(u.protocol!=="https:"||u.username||u.password||u.port||u.hash||!hosts.has(u.hostname)||u.pathname.length<10)throw Error("Provedor de push não autorizado.");
 return u.href;
}
export function pushKeys(raw:string){
 const d=Buffer.from(raw,"base64url");
 if(d.length!==32)throw Error("Chave VAPID inválida.");
 const ecdh=createECDH("prime256v1");ecdh.setPrivateKey(d);
 const pub=ecdh.getPublicKey();
 return {publicKey:pub.toString("base64url"),privateKey:createPrivateKey({format:"jwk",key:{kty:"EC",crv:"P-256",x:pub.subarray(1,33).toString("base64url"),y:pub.subarray(33,65).toString("base64url"),d:d.toString("base64url")}})};
}
export function vapidHeader(endpoint:string,raw:string,subject:string,now=Date.now()){
 const url=new URL(safePushEndpoint(endpoint)),keys=pushKeys(raw);
 if(!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(subject))throw Error("Contato VAPID inválido.");
 const b=(v:unknown)=>Buffer.from(JSON.stringify(v)).toString("base64url");
 const data=b({typ:"JWT",alg:"ES256"})+"."+b({aud:url.origin,exp:Math.floor(now/1000)+3600,sub:subject});
 const signature=sign("sha256",Buffer.from(data),{key:keys.privateKey,dsaEncoding:"ieee-p1363"}).toString("base64url");
 return "vapid t="+data+"."+signature+", k="+keys.publicKey;
}
export async function sendInboxPush(endpoint:string,privateKey:string,subject:string,fetcher:typeof fetch=fetch){
 const url=safePushEndpoint(endpoint);
 // Empty payload: the provider receives no customer identifiers or message contents.
 const response=await fetcher(url,{method:"POST",headers:{Authorization:vapidHeader(url,privateKey,subject),TTL:"120",Urgency:"normal",Topic:"proar-inbox"},redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
 if(response.status===404||response.status===410)return "expired" as const;
 if(!response.ok)throw Error("Push não confirmado.");
 return "accepted" as const;
}
export type InboxCursor={wa:string[];mail:Record<string,string>};
export function changedInbox(previous:InboxCursor,current:InboxCursor){
 const seen=new Set(previous.wa);
 const whatsapp=current.wa.some(key=>!seen.has(key));
 let email=false;
 const mail={...previous.mail};
 for(const [id,marker] of Object.entries(current.mail)){
  const a=previous.mail[id]?.match(/^(\d+):(\d+)$/),b=marker.match(/^(\d+):(\d+)$/);
  if(!b)continue;
  if(a&&a[1]===b[1]&&BigInt(b[2])>BigInt(a[2]))email=true;
  if(!a||a[1]!==b[1]||BigInt(b[2])>=BigInt(a[2]))mail[id]=marker;
 }
 return {changed:whatsapp||email,whatsapp,email,cursor:{wa:[...new Set([...previous.wa,...current.wa])].slice(-2000),mail}};
}
