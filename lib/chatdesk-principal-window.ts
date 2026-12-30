import {canReadChat,type ChatActor,type ChatConversation} from "./chatdesk-local.ts";
type Page={companyId:string;actor:ChatActor;items:ChatConversation[];hasMore:boolean;nextOffset:number;settings:{companyId:string}};
export class PrincipalQueueScopeChanged extends Error {}
export class PrincipalQueueAccessError extends Error {
  readonly status:401|403;
  constructor(status:401|403,message:string){super(message);this.status=status;}
}
export function principalQueueScope(page:Pick<Page,"companyId"|"actor"|"settings">){
  const {companyId,actor,settings}=page;
  if(!companyId||!actor?.username||settings?.companyId!==companyId||typeof actor.admin!=="boolean"||typeof actor.canWrite!=="boolean"||!Array.isArray(actor.sectors)||!Array.isArray(actor.writeSectors))throw new PrincipalQueueScopeChanged("Não foi possível confirmar as permissões desta fila.");
  return JSON.stringify([companyId,actor.username,actor.admin,actor.canWrite,[...actor.sectors].sort(),[...actor.writeSectors].sort()]);
}
/** Reconsult every opened page, fail closed on identity changes and use only fresh authorized rows. */
export async function readPrincipalWindow<P extends Page>(load:(offset:number)=>Promise<P>,throughOffset:number,previousScope:string){
  if(!Number.isSafeInteger(throughOffset)||throughOffset<0||throughOffset>100000)throw Error("Limite da fila inválido.");
  let first:P|undefined,scope="",offset=0;const items=new Map<string,ChatConversation>();
  for(;;){
    const page=await load(offset),nextScope=principalQueueScope(page);
    if(!first){first=page;scope=nextScope;if(previousScope&&scope!==previousScope)throughOffset=0;}
    else if(scope!==nextScope)throw new PrincipalQueueScopeChanged("A sessão ou as permissões mudaram durante a consulta. Atualize a Central.");
    if(!Array.isArray(page.items)||typeof page.hasMore!=="boolean"||!Number.isSafeInteger(page.nextOffset)||page.nextOffset<offset||(page.hasMore&&page.nextOffset<=offset))throw Error("A fila retornou uma página inválida.");
    for(const item of page.items){
      if(item.companyId!==page.companyId||item.channelId!==undefined||!/^[1-9]\d{9,14}$/.test(item.phone)||!canReadChat(page.actor,item))continue;
      const older=items.get(item.phone);
      if(!older||older.revision<=item.revision)items.set(item.phone,item);
    }
    if(!page.hasMore||page.nextOffset>throughOffset)return {data:{...first,items:[...items.values()],hasMore:page.hasMore,nextOffset:page.nextOffset},scope,throughOffset:offset};
    offset=page.nextOffset;
  }
}
