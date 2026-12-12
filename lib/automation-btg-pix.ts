// BTG Empresas Pix Cash-in: sandbox only until production authorization and homologation.
const base="https://api.sandbox.empresas.btgpactual.com/v1";
export function btgSandboxConfig(accessToken?:string){
 const company=process.env.PROAR_BTG_SANDBOX_COMPANY_ID||"",token=accessToken??process.env.PROAR_BTG_SANDBOX_ACCESS_TOKEN??"",key=process.env.PROAR_BTG_SANDBOX_PIX_KEY||"";
 return process.env.PROAR_BTG_SANDBOX_ENABLED==="true"&&company==="30306294000145"&&token.length>=20&&key.length>=3&&key.length<=100?{company,token,key}:null;
}
export function pixCents(value:unknown):number|null{
 if(typeof value!=="number"||!Number.isFinite(value))return null;
 const cents=Math.round(value*100);
 return cents>=1&&cents<=100000000&&Math.abs(value*100-cents)<0.0001?cents:null;
}
const identifier=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
type Obj=Record<string,unknown>;
const object=(x:unknown):Obj=>{if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Resposta inválida.");return x as Obj;};
export function parseBtgCreated(raw:unknown,company:string,cents:number,key:string){
 const r=object(raw),amount=object(r.amount),location=object(r.location);
 if(r.taxId!==company||r.pixKey!==key||r.status!=="ACTIVE"||pixCents(amount.value)!==cents||amount.allowCustomerChangeValue!==false||!identifier(r.id)||!identifier(r.txId)||!identifier(location.id)||typeof r.emv!=="string"||r.emv.length<20||r.emv.length>2048||!/^[\x20-\x7e]+$/.test(r.emv))throw Error("Cobrança divergente.");
 return {bankId:r.id,txId:r.txId,locationId:location.id,emv:r.emv,qrUrl:validatedBtgQr(location.url,company,location.id)};
}
export function parseBtgObservation(raw:unknown,expected:{company:string;cents:number;bankId:string;txId:string;locationId:string},key:string){
 const root=object(raw);
 if(!Array.isArray(root.data)||root.data.length>500)throw Error("Consulta inválida.");
 const matches=root.data.filter(x=>{const r=object(x);return r.id===expected.bankId&&r.txId===expected.txId;});
 if(matches.length!==1)throw Error("Cobrança não identificada de forma única.");
 const r=object(matches[0]),amount=object(r.amount),location=object(r.location);
 if(r.taxId!==expected.company||r.pixKey!==key||location.id!==expected.locationId||pixCents(amount.value)!==expected.cents||amount.allowCustomerChangeValue!==false)throw Error("Vínculo divergente.");
 if(r.status==="PAID"){
  const p=object(r.paymentInfo);
  if(pixCents(p.paidAmount)!==expected.cents||!identifier(p.endToEndId)||p.endToEndId.length<8||typeof p.paymentDate!=="string"||!Number.isFinite(Date.parse(p.paymentDate)))throw Error("Pagamento divergente.");
  return {status:"paid",endToEnd:p.endToEndId};
 }
 return {status:r.status==="ACTIVE"?"active":"review",endToEnd:null};
}
async function call(config:NonNullable<ReturnType<typeof btgSandboxConfig>>,method:"GET"|"POST",query?:URLSearchParams,body?:object){
 const url=base+"/companies/"+config.company+"/pix-cash-in/instant-collections"+(query?"?"+query:"");
 const r=await fetch(url,{method,headers:{Authorization:"Bearer "+config.token,Accept:"application/json",...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(15000)});
 if(r.status!==(method==="POST"?201:200)||!r.body)throw Error("Resposta BTG não confirmada.");
 const reader=r.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1048576)throw Error("Resposta acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export async function createBtgSandboxCharge(config:NonNullable<ReturnType<typeof btgSandboxConfig>>,id:string,cents:number){
 return parseBtgCreated(await call(config,"POST",undefined,{pixKey:config.key,expiresIn:3600,amount:{original:cents/100,allowCustomerChangeValue:false},displayText:"Teste ProAR",tags:{id}}),config.company,cents,config.key);
}
export async function observeBtgSandboxCharge(config:NonNullable<ReturnType<typeof btgSandboxConfig>>,expected:Parameters<typeof parseBtgObservation>[1]){
 return parseBtgObservation(await call(config,"GET",new URLSearchParams({locationId:expected.locationId})),expected,config.key);
}

export function validatedBtgQr(value:unknown,company:string,locationId:string):string|null{
 if(typeof value!=="string"||company!=="30306294000145"||!identifier(locationId))return null;
 try{const u=new URL(value);return u.origin==="https://static.empresas.btgpactual.com"&&!u.username&&!u.password&&!u.search&&!u.hash&&u.pathname==="/pix/dynamic/qrcode/"+company+"/"+locationId+".png"?u.href:null;}catch{return null;}
}
