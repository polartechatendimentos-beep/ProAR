import {getOpenAiCredential} from "./openai-credential";
import type {crmAdviceMetrics} from "./crm-commercial-advice";
export async function generateCrmCommercialAdvice(company:string,metrics:ReturnType<typeof crmAdviceMetrics>){
 const credential=await getOpenAiCredential(company);
 if(!credential)throw Error("IA não configurada.");
 const r=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:"Bearer "+credential.apiKey,"Content-Type":"application/json"},body:JSON.stringify({model:"gpt-4.1-mini",store:false,max_output_tokens:600,instructions:"Analise apenas as contagens agregadas do relatório CRM ProAR. Em português brasileiro, sugira até cinco ações administrativas de revisão. Não suponha causas de perda, consentimento, probabilidade de fechamento, receita, dados pessoais, clientes ou desempenho individual. openWithoutLink inclui situações sem vínculo confirmado e não comprova oportunidade ativa. Os grupos de inconsistências podem se sobrepor. Não execute nem proponha disparo automático, mudança de status, cobrança ou conversão sem aprovação humana. Não invente dados. Responda em texto simples.",input:JSON.stringify(metrics)}),signal:AbortSignal.timeout(12000),cache:"no-store"});
 if(!r.ok)throw Error("IA indisponível.");
 const data=await r.json();const advice=String(data.output_text||data.output?.flatMap((item:{content?:{type:string;text?:string}[]})=>item.content||[]).filter((p:{type:string})=>p.type==="output_text").map((p:{text?:string})=>p.text||"").join("")||"").trim();
 if(!advice||advice.length>10000)throw Error("Resposta indisponível.");
 return advice;
}
