// Consult only a separately authorized PolarTech merchant account. Never expose raw provider responses.
export function paymentSearchUrl(){
 const u=new URL("https://api.mercadopago.com/v1/payments/search");
 for(const [k,v] of Object.entries({sort:"date_created",criteria:"desc",range:"date_created",begin_date:"NOW-7DAYS",end_date:"NOW",limit:"50",offset:"0"}))u.searchParams.set(k,v);
 return u;
}
export type MerchantReceipt={id:string;date:string;gross:number;status:string};
export function normalizeMerchantReceipts(raw:unknown,collectorId:string){
 if(!raw||typeof raw!=="object")throw Error("Resposta inválida.");
 const body=raw as {results?:unknown;paging?:{total?:unknown}};
 if(!Array.isArray(body.results)||body.results.length>50||typeof body.paging?.total!=="number"||!Number.isSafeInteger(body.paging.total)||body.paging.total<body.results.length)throw Error("Resposta incompleta.");
 const items:MerchantReceipt[]=[],seen=new Set<string>();let excluded=0;
 for(const value of body.results){
  if(!value||typeof value!=="object")throw Error("Pagamento inválido.");
  const p=value as Record<string,unknown>;
  if(String(p.collector_id)!==collectorId)throw Error("Conta recebedora divergente.");
  const id=String(p.id),gross=p.transaction_amount;
  if(p.status!=="approved"||p.currency_id!=="BRL"||p.live_mode!==true||p.transaction_amount_refunded!==0){excluded++;continue;}
  if(!/^\d{1,24}$/.test(id)||seen.has(id)||typeof gross!=="number"||!Number.isFinite(gross)||gross<=0||gross>1e9||typeof p.date_approved!=="string"||!Number.isFinite(Date.parse(p.date_approved)))throw Error("Dados de recebimento inválidos.");
  seen.add(id);items.push({id,date:p.date_approved,gross,status:"approved"});
 }
 return {items,excluded,total:body.paging.total,partial:body.paging.total>body.results.length};
}
export function merchantConfigured(){return process.env.PROAR_MP_RECEIPTS_ENABLED==="true"&&Boolean(process.env.PROAR_MP_RECEIPTS_TOKEN)&&/^\d{1,24}$/.test(process.env.PROAR_MP_RECEIPTS_COLLECTOR_ID||"");}
export async function fetchMerchantReceipts(){
 if(!merchantConfigured())throw Error("Consulta de recebimentos desabilitada.");
 const response=await fetch(paymentSearchUrl(),{headers:{Authorization:"Bearer "+process.env.PROAR_MP_RECEIPTS_TOKEN},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
 if(!response.ok||!response.body)throw Error("Consulta ao provedor não confirmada.");
 const reader=response.body.getReader();const chunks:Uint8Array[]=[];let total=0;
 try{for(;;){const {value,done}=await reader.read();if(done)break;total+=value.byteLength;if(total>4*1024*1024)throw Error("Resposta acima do limite.");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
 return normalizeMerchantReceipts(JSON.parse(Buffer.concat(chunks).toString("utf8")),process.env.PROAR_MP_RECEIPTS_COLLECTOR_ID!);
}
