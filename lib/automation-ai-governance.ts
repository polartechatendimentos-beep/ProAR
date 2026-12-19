const operationalCounters=[
 "activeFlows","tasks","approvals","overdue","completed","completedOnTime","completedWithSla",
 "expiredDocuments","expiringContracts","overdueReceivables","overduePayables","reconciliation",
 "crmPendingFollowups","crmOpen","integrationEvents"
] as const;
export const AI_DRAFT_OUTPUT_LIMIT=1800;
export const AI_ADVICE_OUTPUT_LIMIT=500;
export function automationAiPaused(value:unknown){return typeof value==="string"&&/^(1|true|sim)$/i.test(value.trim());}
export function safeAutomationCounters(metrics:unknown){
 if(metrics===null||typeof metrics!=="object"||Array.isArray(metrics))return {};
 const raw=metrics as Record<string,unknown>;
 return Object.fromEntries(operationalCounters.flatMap(key=>{
  const value=raw[key];
  return Object.hasOwn(raw,key)&&typeof value==="number"&&Number.isSafeInteger(value)&&value>=0?[[key,value]]:[];
 }));
}

/** Best-effort blocker for obvious identifiers; free text must still be reviewed by the operator. */
export function automationDraftInput(raw:unknown){
 if(typeof raw!=="string"||raw.length>1200||raw.trim().length<12)return {ok:false as const,error:"Descreva uma rotina em 12 a 1.200 caracteres, sem dados pessoais."};
 const description=raw.trim();
 const obviousPrivate=[
  /[\p{L}\d._%+-]+@[\p{L}\d.-]+\.[\p{L}]{2,}/iu,
  /(?:^|\D)(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}|\d{11}|\d{14})(?!\d)/,
  /(?:^|\D)(?:\+55\s*)?(?:\(\d{2}\)|\d{2})[\s.-]*\d{4,5}[\s.-]*-\d{4}(?!\d)/,
  /\b(?:sk-(?:proj-)?[\w-]{12,}|bearer\s+[A-Za-z\d._-]{12,})\b/i
 ];
 if(obviousPrivate.some(pattern=>pattern.test(description)))return {ok:false as const,error:"Remova e-mail, telefone, documento ou credencial antes de enviar."};
 return {ok:true as const,description};
}

type Data=Record<string,unknown>;
const object=(value:unknown):Data|undefined=>value!==null&&typeof value==="object"&&!Array.isArray(value)?value as Data:undefined;
/** Accept one complete message containing text only; refuse incomplete and mixed/tool responses. */
export function automationDraftText(response:unknown){
 const data=object(response);
 if(data?.status!=="completed"||!Array.isArray(data.output)||data.output.length!==1)throw Error("Resposta não concluída.");
 const message=object(data.output[0]);
 if(message?.type!=="message"||message.status!=="completed"||message.role!=="assistant"||!Array.isArray(message.content)||message.content.length!==1)throw Error("Rascunho inválido.");
 const result=object(message.content[0]);
 if(result?.type!=="output_text"||typeof result.text!=="string"||!result.text.trim()||result.text.length>24000)throw Error("Rascunho inválido.");
 return result.text;
}
