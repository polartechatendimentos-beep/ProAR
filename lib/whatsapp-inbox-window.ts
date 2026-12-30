/** Refresh the already opened, authorized prefix of a single inbox. Never reuse stale rows. */
export async function readInboxWindow<T extends {phone:string},S>(
  load:(offset:number)=>Promise<{items:T[];hasMore:boolean;nextOffset:number;visibleSectors?:S[]}>,
  throughOffset:number,
  visible:(item:T)=>boolean,
){
  if(!Number.isSafeInteger(throughOffset)||throughOffset<0||throughOffset>100000)throw Error("Limite da fila inválido.");
  const rows=new Map<string,T>();let offset=0;let initialScope:string|undefined;
  for(;;){
    const page=await load(offset);
    if(!Array.isArray(page.items)||typeof page.hasMore!=="boolean"||!Number.isSafeInteger(page.nextOffset)||page.nextOffset<offset||(page.hasMore&&page.nextOffset<=offset))throw Error("A fila retornou uma página inválida.");
    const scope=page.visibleSectors===undefined?"unknown":JSON.stringify([...page.visibleSectors].map(String).sort());
    if(initialScope!==undefined&&scope!==initialScope)throw Error("Permissões da fila mudaram. Atualize.");
    initialScope=scope;
    for(const item of page.items)if(visible(item))rows.set(item.phone,item);
    if(!page.hasMore||page.nextOffset>throughOffset)return {items:[...rows.values()],hasMore:page.hasMore,nextOffset:page.nextOffset,visibleSectors:page.visibleSectors,throughOffset:offset};
    offset=page.nextOffset;
  }
}
