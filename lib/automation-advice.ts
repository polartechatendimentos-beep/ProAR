import {AI_ADVICE_OUTPUT_LIMIT,automationAiPaused,safeAutomationCounters} from "./automation-ai-governance";
// Only aggregated counters are sent. No customer messages, documents, employee names or credentials.
export async function automationAdvice(metrics:Record<string,unknown>){
 if(automationAiPaused(process.env.PROAR_AUTOMATION_AI_PAUSED))throw new Error("IA pausada.");
 const key=process.env.OPENAI_API_KEY;
 if(!key)throw new Error("IA não configurada.");
 const safe=safeAutomationCounters(metrics);
 if(!Object.keys(safe).length)throw new Error("Indicadores indisponíveis.");
 const response=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},signal:AbortSignal.timeout(20000),body:JSON.stringify({model:process.env.PROAR_AUTOMATION_AI_MODEL||"gpt-4o-mini",messages:[{role:"system",content:"Você auxilia gestores do ProAR. Com base apenas nas contagens fornecidas, sugira até cinco ações administrativas de revisão, em português brasileiro. Não invente informações, não autorize pagamentos, cobranças ou decisões, não execute ferramentas. Indique limites dos indicadores. Use texto simples."},{role:"user",content:JSON.stringify(safe)}],max_completion_tokens:AI_ADVICE_OUTPUT_LIMIT,store:false})});
 if(!response.ok)throw new Error("Serviço de IA indisponível.");
 const data=await response.json();const advice=data.choices?.[0]?.message?.content;
 if(typeof advice!=="string"||!advice.trim())throw new Error("Resposta indisponível.");
 return advice.slice(0,6000);
}
