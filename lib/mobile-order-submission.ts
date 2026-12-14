import type { FieldOrderCommand } from "./mobile-workday";
export type PendingOrderSubmission = {
  command: FieldOrderCommand;
  queuedAt: number;
  sentAt?: number;
  blocked?: boolean;
  error?: string;
  /** Failed deliveries so far, used only to space automatic retries after reconnection. */
  attempts?: number;
  lastAttemptAt?: number;
};
/** A retry always uses the same persisted command, including its idempotency key. */
export function queueOrderSubmission(command: FieldOrderCommand, now = Date.now()): PendingOrderSubmission {
  return {command: JSON.parse(JSON.stringify(command)) as FieldOrderCommand, queuedAt: now};
}
export function orderSubmissionFailure(pending: PendingOrderSubmission, message: string, status?: number, now = Date.now()): PendingOrderSubmission {
  return {...pending, error: message, attempts: (pending.attempts || 0) + 1, lastAttemptAt: now, blocked: status !== undefined && status >= 400 && status < 500 && status !== 408 && status !== 429};
}
export function orderSubmissionConfirmed(pending: PendingOrderSubmission, result: {saved?:boolean; orderId?:string; completedAt?:string|null; status?:string;reviewStatus?:string}) {
  return result.saved === true && result.orderId === pending.command.orderId && (pending.command.action !== "request-review" || ["pending","accepted","returned"].includes(result.reviewStatus||"")) && (pending.command.action !== "finish" || Boolean(result.completedAt && /conclu[ií]d|finalizad|encerrad/i.test(result.status || "")));
}

/** Cleanup and refresh may fail without invalidating a receipt already verified by the caller. */
export async function runAfterOrderConfirmation(clear:()=>Promise<unknown>,refresh:()=>Promise<unknown>|void) {
  const safely=async(action:()=>Promise<unknown>|void)=>{
    try{await action();return true;}catch{return false;}
  };
  const cleared=await safely(clear);
  const refreshed=await safely(refresh);
  return {cleared,refreshed};
}
