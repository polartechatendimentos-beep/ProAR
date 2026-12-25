import {createECDH,createPrivateKey,sign,randomBytes,hkdfSync,createCipheriv,createHmac,timingSafeEqual,createHash} from "node:crypto";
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
export type PushSubscriptionKeys={p256dh:string;auth:string};
export type InboxPreview={sender:string;subject?:string;excerpt?:string};
export type InboxPushPayload={channel:"whatsapp"|"email";preview?:InboxPreview;target?:string}|{channel:"test"}|{channel:"agenda";counts:{today:number;upcoming:number;overdue:number}};
export function validatePushSubscriptionKeys(raw:unknown):PushSubscriptionKeys{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Chaves de inscrição inválidas.");
 const v=raw as Record<string,unknown>;
 if(typeof v.p256dh!=="string"||typeof v.auth!=="string"||!/^[A-Za-z0-9_-]{87}$/.test(v.p256dh)||!/^[A-Za-z0-9_-]{22}$/.test(v.auth))throw Error("Chaves de inscrição inválidas.");
 const pub=Buffer.from(v.p256dh,"base64url"),auth=Buffer.from(v.auth,"base64url");
 if(pub.length!==65||pub[0]!==4||auth.length!==16||pub.toString("base64url")!==v.p256dh||auth.toString("base64url")!==v.auth)throw Error("Chaves de inscrição inválidas.");
 const ecdh=createECDH("prime256v1");ecdh.generateKeys();ecdh.computeSecret(pub);
 return {p256dh:v.p256dh,auth:v.auth};
}
export function previewText(value:unknown,limit:number){
 return typeof value==="string"?Array.from(value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g," ").replace(/\s+/g," ").trim()).slice(0,limit).join(""):"";
}
export function notificationPayload(channel:"whatsapp"|"email",showDetails:boolean,preview?:InboxPreview):InboxPushPayload{
 if(!showDetails||!preview)return {channel};
 const sender=previewText(preview.sender,80),subject=previewText(preview.subject,120),excerpt=previewText(preview.excerpt,160);
 return {channel,preview:{sender:sender||"Remetente não identificado",...(channel==="email"&&subject?{subject}:{}),...(channel==="whatsapp"&&excerpt?{excerpt}:{})}};
}
export function encryptPushPayload(keys:PushSubscriptionKeys,payload:InboxPushPayload){
 const valid=validatePushSubscriptionKeys(keys),client=Buffer.from(valid.p256dh,"base64url"),auth=Buffer.from(valid.auth,"base64url");
 const server=createECDH("prime256v1");server.generateKeys();
 const pub=server.getPublicKey(),secret=server.computeSecret(client),salt=randomBytes(16);
 const hkdf=(ikm:Buffer,s:Buffer,info:Buffer,length:number)=>Buffer.from(hkdfSync("sha256",ikm,s,info,length));
 const ikm=hkdf(secret,auth,Buffer.concat([Buffer.from("WebPush: info\0"),client,pub]),32);
 const cek=hkdf(ikm,salt,Buffer.from("Content-Encoding: aes128gcm\0"),16);
 const nonce=hkdf(ikm,salt,Buffer.from("Content-Encoding: nonce\0"),12);
 const plaintext=Buffer.concat([Buffer.from(JSON.stringify(payload),"utf8"),Buffer.from([2])]);
 if(plaintext.length+16>4096)throw Error("Prévia muito longa.");
 const cipher=createCipheriv("aes-128-gcm",cek,nonce),encrypted=Buffer.concat([cipher.update(plaintext),cipher.final(),cipher.getAuthTag()]);
 const rs=Buffer.alloc(4);rs.writeUInt32BE(4096);
 return Buffer.concat([salt,rs,Buffer.from([pub.length]),pub,encrypted]);
}
/** Retry only a provider's explicit refusal, not a timeout or uncertain transport result. */
export function pushRetryDelay(response:Pick<Response,"status"|"headers">,now=Date.now()):number|null{
 if(response.status!==429&&response.status!==503)return null;
 const header=response.headers.get("retry-after");
 if(!header)return response.status===429?250:null;
 const value=header.trim();
 const ms=/^\d+$/.test(value)?Number(value)*1000:Date.parse(value)-now;
 return Number.isFinite(ms)&&ms>=0&&ms<=2000?ms:null;
}
export async function sendInboxPush(endpoint:string,privateKey:string,subject:string,fetcher:typeof fetch=fetch,details?:{keys:PushSubscriptionKeys;payload:InboxPushPayload;retryGuard?:()=>Promise<boolean>}){
 const url=safePushEndpoint(endpoint);
 const headers:Record<string,string>={Authorization:vapidHeader(url,privateKey,subject),TTL:"120",Urgency:"normal",Topic:details?"proar-"+details.payload.channel:"proar-inbox"};
 const body=details?Uint8Array.from(encryptPushPayload(details.keys,details.payload)):undefined;
 if(body){headers["Content-Encoding"]="aes128gcm";headers["Content-Type"]="application/octet-stream";}
 const send=()=>fetcher(url,{method:"POST",headers,body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000)});
 let response=await send();
 const retryDelay=pushRetryDelay(response);
 if(retryDelay!==null&&details?.retryGuard){
  if(response.body)await response.body.cancel().catch(()=>{});
  if(retryDelay>0)await new Promise<void>(resolve=>setTimeout(resolve,retryDelay));
  if(await details.retryGuard().catch(()=>false))response=await send();
 }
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

// Manager login and named operator may share a display name. Authorize only
// signed usernames, never the display name; the route separately verifies tenant/admin.
export function allowedPushOperator(actor:string,configured:string,manager:string){
 const normalize=(s:string)=>s.trim().toLowerCase();
 return Boolean(configured.trim()&&actor.trim()&&(normalize(actor)===normalize(configured)||actor===manager.trim()));
}

export function pushTestEligibility(lease:{actor:string;endpoint:string;until:number;lastTestAt?:number}|null,actor:string,endpoint:unknown,now=Date.now()){
 if(!lease||lease.actor!==actor||lease.until<=now||typeof endpoint!=="string"||lease.endpoint!==endpoint)return "inactive" as const;
 if(typeof lease.lastTestAt==="number"&&now-lease.lastTestAt<60000)return "rate_limited" as const;
 return "ready" as const;
}

/** Opaque locator; no phone, message ID or customer name is exposed in the URL. */
export function inboxConversationTarget(companyId:string,phone:string,secret:string){
 if(secret.length<32||!companyId||! /^[1-9]\d{9,14}$/.test(phone))throw Error("Destino indisponível.");
 return createHmac("sha256",secret).update(JSON.stringify(["proar-inbox-target-v1",companyId,phone])).digest("hex");
}
export function resolveInboxConversationTarget(target:unknown,companyId:string,phones:string[],secret:string){
 if(typeof target!=="string"||! /^[a-f0-9]{64}$/.test(target))return null;
 const bytes=Buffer.from(target,"hex");
 for(const phone of phones){
  if(! /^[1-9]\d{9,14}$/.test(phone))continue;
  if(timingSafeEqual(bytes,Buffer.from(inboxConversationTarget(companyId,phone,secret),"hex")))return phone;
 }
 return null;
}

export type PushInbound={phone:string;id:string;at:string;name:string;text:string;mediaKind?:string};
export function inboxInboundKey(phone:string,id:string){return createHash("sha256").update(JSON.stringify([phone,id])).digest("hex");}
export function selectImmediateInbound(events:PushInbound[],lease:{started:number;until:number;cursor:InboxCursor},now=Date.now()){
 if(lease.until<=now)return null;
 const seen=new Set(lease.cursor.wa);
 const eligible=events.flatMap(event=>{
  const at=Date.parse(event.at);
  if(!/^[1-9]\d{9,14}$/.test(event.phone)||typeof event.id!=="string"||!event.id||event.id.length>512||!Number.isFinite(at)||at<lease.started||at<now-300000||at>now+300000)return [];
  const key=inboxInboundKey(event.phone,event.id);
  return seen.has(key)?[]:[{event,key,at}];
 });
 return eligible.sort((a,b)=>b.at-a.at)[0]||null;
}
