import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
export const BTG_SANDBOX_COMPANY="30306294000145";
export const BTG_ISSUER="https://id.sandbox.btgpactual.com";
export const BTG_PIX_SCOPE="empresas.btgpactual.com/pix-cash-in";
const redirectUri="https://polartech.proar.online/api/automation/btg-pix/oauth/callback";
export function btgOAuthConfig(){
 const clientId=process.env.PROAR_BTG_SANDBOX_CLIENT_ID||"",secret=process.env.PROAR_BTG_OAUTH_ENCRYPTION_KEY||"";
 const clientSecret=process.env.PROAR_BTG_SANDBOX_CLIENT_SECRET||"";
 const confidential=process.env.PROAR_BTG_SANDBOX_OAUTH_MODE==="confidential";
 return (!confidential||(clientSecret.length>=16&&!clientId.includes(":")))&&process.env.PROAR_BTG_SANDBOX_ENABLED==="true"&&process.env.PROAR_BTG_SANDBOX_COMPANY_ID===BTG_SANDBOX_COMPANY&&/^[A-Za-z0-9_.-]{3,200}$/.test(clientId)&&secret.length>=32?{clientId,secret,redirectUri,confidential,clientSecret}:null;
}
export const digestState=(state:string)=>createHash("sha256").update(state).digest("hex");
export function startAuthorization(clientId:string,redirect:string,confidential=false){
 const state=randomBytes(32).toString("base64url"),verifier=randomBytes(48).toString("base64url");
 const url=new URL("/oauth2/authorize",BTG_ISSUER);
 url.search=new URLSearchParams({client_id:clientId,response_type:"code",redirect_uri:redirect,scope:"openid "+BTG_PIX_SCOPE,state,...(confidential?{prompt:"login"}:{code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"})}).toString();
 return {state,verifier,url:url.href};
}
export function sealBtg(value:string,secret:string,context:string){
 const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",createHash("sha256").update(secret).digest(),iv);
 cipher.setAAD(Buffer.from(context));
 const data=Buffer.concat([cipher.update(value,"utf8"),cipher.final()]);
 return [iv,cipher.getAuthTag(),data].map(b=>b.toString("base64url")).join(".");
}
export function unsealBtg(value:string,secret:string,context:string){
 const parts=value.split(".");if(parts.length!==3)throw Error("Sessão inválida.");
 const [iv,tag,data]=parts.map(p=>Buffer.from(p,"base64url"));
 const d=createDecipheriv("aes-256-gcm",createHash("sha256").update(secret).digest(),iv);d.setAAD(Buffer.from(context));d.setAuthTag(tag);
 return Buffer.concat([d.update(data),d.final()]).toString("utf8");
}
export function validateBtgToken(raw:unknown){
 if(!raw||typeof raw!=="object")throw Error("Token inválido.");
 const r=raw as Record<string,unknown>;
 if(typeof r.access_token!=="string"||r.access_token.length<20||r.access_token.length>16384||String(r.token_type).toLowerCase()!=="bearer"||typeof r.expires_in!=="number"||!Number.isInteger(r.expires_in)||r.expires_in<60||r.expires_in>86400||typeof r.scope!=="string"||!r.scope.split(/\s+/).includes(BTG_PIX_SCOPE)||!r.scope.split(/\s+/).includes("openid"))throw Error("Token sem escopo ou validade exigidos.");
 const refreshToken=typeof r.refresh_token==="string"&&r.refresh_token.length>=16&&r.refresh_token.length<=16384?r.refresh_token:null;
 return {accessToken:r.access_token,expiresIn:r.expires_in,refreshToken};
}
export async function exchangeBtgCode(config:NonNullable<ReturnType<typeof btgOAuthConfig>>,code:string,verifier:string){
 return tokenRequest(config,new URLSearchParams({code,redirect_uri:config.redirectUri,grant_type:"authorization_code",...(config.confidential?{}:{client_id:config.clientId,code_verifier:verifier})}));
}
async function tokenRequest(config:NonNullable<ReturnType<typeof btgOAuthConfig>>,body:URLSearchParams){
 const response=await fetch(BTG_ISSUER+"/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json",...(config.confidential?{Authorization:"Basic "+Buffer.from(config.clientId+":"+config.clientSecret).toString("base64")}:{})},body,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(!response.ok||!response.body)throw Error("Autorização não confirmada.");
 const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536)throw Error("Resposta inválida.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return validateBtgToken(JSON.parse(Buffer.concat(chunks).toString("utf8")));
}

export async function refreshBtgToken(config:NonNullable<ReturnType<typeof btgOAuthConfig>>,refreshToken:string){
 if(!config.confidential||process.env.PROAR_BTG_SANDBOX_REFRESH_ENABLED!=="true")throw Error("Renovação não habilitada.");
 const r=await tokenRequest(config,new URLSearchParams({grant_type:"refresh_token",refresh_token:refreshToken}));
 if(!r.refreshToken)throw Error("Rotação não confirmada.");
 return r;
}
