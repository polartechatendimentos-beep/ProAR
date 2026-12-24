export type ExtraQuote={id:string;direction:"in"|"out";text:string};
export type ExtraDraft={reply:string;note:string;quote:ExtraQuote|null;replyId?:string;noteId?:string};
export type ExtraDraftStore=Record<string,ExtraDraft>;
export const emptyExtraDraft:ExtraDraft={reply:"",note:"",quote:null};
export function extraDraftKey(company:string,operator:string,channel:string,account:string|undefined,phone:string){
 return company&&operator&&channel&&account&&phone?JSON.stringify([company,operator,channel,account,phone]):"";
}
export function changeExtraDraftText(entry:ExtraDraft,mode:"reply"|"note",update:string|((before:string)=>string)){
 const next=(typeof update==="function"?update(entry[mode]):update).slice(0,3000);
 if(next===entry[mode])return entry;
 return {...entry,[mode]:next,[mode==="reply"?"replyId":"noteId"]:undefined};
}
export function changeExtraDraftQuote(entry:ExtraDraft,quote:ExtraQuote|null){return {...entry,quote,replyId:undefined};}
export function setExtraDraft(store:ExtraDraftStore,key:string,update:(entry:ExtraDraft)=>ExtraDraft){
 if(!key)return store;const next=update(store[key]||emptyExtraDraft);const copy={...store};if(!next.reply&&!next.note&&!next.quote&&!next.replyId&&!next.noteId)delete copy[key];else copy[key]=next;return copy;
}
