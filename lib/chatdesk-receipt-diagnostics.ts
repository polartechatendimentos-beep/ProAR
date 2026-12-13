export const receiptEvents=["MESSAGES_UPSERT","MESSAGES_UPDATE"];
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
export function receiptConfirmed(stored:unknown,url:string,token:string){
 const root=object(stored),webhook=object(root.webhook??root),headers=object(webhook.headers);
 const events=webhook.events;
 return webhook.enabled===true&&webhook.url===url&&Boolean(token)&&headers["x-proar-webhook-secret"]===token&&Array.isArray(events)&&receiptEvents.every(event=>events.includes(event));
}
export function receiptConnectionStatus(value:unknown){
 const state=object(object(value).instance).state;
 return state==="open"?"connected":typeof state==="string"&&state.length>0?"disconnected":"unknown";
}
