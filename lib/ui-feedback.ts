export function safeFeedbackError(message:string, fallback="Não foi possível concluir esta operação. Tente novamente.") {
  const value=String(message||"").trim();
  const lower=value.toLocaleLowerCase("pt-BR");
  if (/sistema bloqueado/.test(lower)) return "Sistema bloqueado. Entre em contato com a equipe da ProAR.";
  if (/unauthorized|sess[aã]o.*expir|jwt.*expir/.test(lower)) return "Sua sessão expirou. Entre novamente no sistema.";
  if (/forbidden|permission denied|sem permiss[aã]o|acesso negado/.test(lower)) return "Você não possui permissão para realizar esta operação.";
  if (/conflict|conflito|revision|duplicate key/.test(lower)) return "Este registro foi alterado por outro usuário. Atualize a tela e tente novamente.";
  if (/timeout|timed out|aborterror|tempo limite/.test(lower)) return "A operação demorou mais que o esperado. Tente novamente.";
  if (/failed to fetch|networkerror|network request failed|offline/.test(lower)) return "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.";
  if (/database|postgres|supabase|neon|econnreset|econnrefused|fetch failed/.test(lower)) return "Não foi possível acessar os dados do sistema neste momento. Tente novamente.";
  if (!value || /^\s*[\[{]/.test(value) || /<!doctype|<html|stack trace|traceback|typeerror|referenceerror|syntaxerror|internal server error|openai|anthropic|assistant|system prompt|tool call|function call|status code[:=]/i.test(value)) return fallback;
  return value.length>240?fallback:value.replace(/\s+/g," ").trim();
}

export type FeedbackTone = "success" | "change" | "error" | "warning" | "info";
export type FeedbackAction = { label: string; onClick: () => void };

export type FeedbackMessage = {
  id?: string;
  title?: string;
  message: string;
  tone?: FeedbackTone;
  duration?: number;
  detail?: string;
  actions?: FeedbackAction[];
};

export const feedbackEventName = "proar:notify";

const defaultTitle: Record<FeedbackTone,string> = {
  success: "Operação concluída",
  error: "Não foi possível concluir",
  warning: "Atenção",
  info: "Informação",
  change: "Alteração concluída",
};

export function inferFeedbackTone(message: string): FeedbackTone {
  const value=message.toLocaleLowerCase("pt-BR");
  if (/\b(salvando|gravando|carregando|processando|sincronizando|enviando)\b/.test(value)&&!/erro|falha|não foi possível|sem confirmação/.test(value)) return "info";
  if (/sem confirmação|não (?:foi |está )?confirmad|ainda não confirm|guardad[oa] neste aparelho|salv[oa] (?:neste aparelho|só no dispositivo|localmente)|conflito|aguardando sincroniza/.test(value)) return "warning";
  if (/falha|erro|não foi possível|não (?:foi |foram )?(?:salv|grav|alter|cancel|envi)|inv[aá]l|bloquead|indisponível|não localizado/.test(value)) return "error";
  if (/atenção|sem internet|pendente|aguard|alerta/.test(value)) return "warning";
  if (/cancelad[oa] sem alterações|operação não realizada|alterações descartadas/.test(value)) return "info";
  if (/atualizad|alterad|editad/.test(value)) return "change";
  if (/sucesso|salv|grav|criad|cadastrad|exclu|removid|confirmad|conclu|sincronizad|emitid|aprovad|recebid|cancelad|inativad/.test(value)) return "success";
  return "info";
}


/** Preserve the explicit tone unless a saving operation is still local, unconfirmed or failed. */
export function operationalFeedbackPresentation(input:FeedbackMessage){
 const value=input.message.toLocaleLowerCase("pt-BR");
 const pending=/sem confirmação|não (?:foi |está )?confirmad|ainda não confirm|guardad[oa] neste aparelho|salv[oa] (?:neste aparelho|só no dispositivo|localmente)|aguardando sincroniza|sincronização pendente/.test(value);
 const failed=/\b(?:falha|erro) ao (?:salvar|gravar|alterar|cancelar|enviar|sincronizar)|não foi possível|não (?:foi |foram )?(?:salv|grav|alter|cancel|envi)/.test(value);
 const processing=/\b(salvando|gravando|carregando|processando|sincronizando|enviando)\b/.test(value)&&!failed&&!pending;
 const inferred=inferFeedbackTone(input.message);
 const tone:FeedbackTone=pending?"warning":failed?"error":processing?"info":input.tone??inferred;
 let title=input.title??defaultTitle[tone];
 if(pending)title=/sincroniza|neste aparelho|localmente/.test(value)?"Aguardando sincronização":"Confirmação pendente";
 else if(failed)title="Operação não concluída";
 else if(processing)title="Em andamento";
 else if((!input.title||input.title===defaultTitle.success)&&tone==="success"&&/salv[oa]|grav[oa]|cadastrad[oa]|criad[oa]/.test(value))title="Salvo com sucesso";
 else if((!input.title||input.title===defaultTitle.success)&&tone==="success"&&/cancelad[oa]/.test(value))title="Cancelado com sucesso";
 // Never offer a blind retry where the status of the previous write is unknown.
 const detail=input.detail??(pending?"Confira a confirmação antes de repetir a operação.":failed?"Revise os dados e confira se o registro foi criado antes de tentar novamente.":undefined);
 return {tone,title,detail};
}

export function notifyFeedback(input: FeedbackMessage | string) {
  if (typeof window === "undefined") return;
  const payload: FeedbackMessage = typeof input === "string" ? { message: input } : input;
  const presentation=operationalFeedbackPresentation(payload);
  const tone=presentation.tone;
  const safeMessage=tone==="error"?safeFeedbackError(payload.message):payload.message;
  const safeDetail=presentation.detail?safeFeedbackError(presentation.detail,"Detalhes técnicos registrados para suporte."):undefined;
  window.dispatchEvent(new CustomEvent<FeedbackMessage>(feedbackEventName,{
    detail:{
      ...payload,
      message:safeMessage,
      detail:safeDetail,
      id:payload.id ?? (/sistema bloqueado/i.test(safeMessage) ? "system-blocked" : /obras online indisponíveis|lista de obras online indisponível|banco online indisponível/i.test(safeMessage) ? "works-online-unavailable" : `feedback-${Date.now()}-${Math.random().toString(36).slice(2,8)}`),
      tone,
      title:presentation.title,
      duration:payload.duration ?? (tone==="error" ? 6500 : tone==="warning" ? 5200 : 3600),
    }
  }));
}

export const notifySuccess=(message:string,title="Operação concluída",duration=3600)=>notifyFeedback({message,title,tone:"success",duration});
export const notifyError=(message:string,title="Não foi possível concluir",duration=6500)=>notifyFeedback({message,title,tone:"error",duration});
export const notifyWarning=(message:string,title="Atenção",duration=5200)=>notifyFeedback({message,title,tone:"warning",duration});
export const notifyInfo=(message:string,title="Informação",duration=3600)=>notifyFeedback({message,title,tone:"info",duration});
export const notifyChange=(message:string,title="Dados atualizados",duration=3600)=>notifyFeedback({message,title,tone:"change",duration});

type ConstraintIssue=Pick<ValidityState,"valueMissing"|"typeMismatch"|"patternMismatch"|"tooShort"|"tooLong"|"rangeUnderflow"|"rangeOverflow"|"stepMismatch"|"badInput">;
export function fieldValidationNotice(type:string,validity:ConstraintIssue) {
  if(validity.valueMissing)return type==="email"?"Informe o e-mail.":type==="password"?"Informe a senha.":"Preencha o campo obrigatório indicado.";
  if(type==="email"&&validity.typeMismatch)return "Confira o formato do e-mail, como nome@empresa.com.br.";
  if(validity.tooShort||validity.tooLong)return "Confira o tamanho permitido para o campo indicado.";
  if(validity.rangeUnderflow||validity.rangeOverflow||validity.stepMismatch||validity.badInput)return "Confira o valor permitido para o campo indicado.";
  if(validity.patternMismatch||validity.typeMismatch)return "Confira o formato do campo indicado.";
  return "Revise o campo destacado e tente novamente.";
}
