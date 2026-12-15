function dbOpen():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open("proar-prospect-images-v1",1);
  req.onupgradeneeded=()=>{req.result.createObjectStore("images");};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error("Abra a Central em apenas uma aba e tente novamente."));
 });
}
export const localProspectImageKey=(company:string,operator:string,plan:string)=>JSON.stringify([company,operator,plan]);
export async function localProspectImage(key:string,next?:File|null):Promise<File|null>{
 const db=await dbOpen();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction("images",next===undefined?"readonly":"readwrite");
  const store=tx.objectStore("images");
  const req=next===undefined?store.get(key):next===null?store.delete(key):store.put(next,key);
  tx.oncomplete=()=>resolve(req.result instanceof File?req.result:null);
  tx.onabort=tx.onerror=()=>reject(tx.error||Error("Armazenamento indisponível."));
 });}finally{db.close();}
}
