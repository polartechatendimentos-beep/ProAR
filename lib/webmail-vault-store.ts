import {databaseFetch} from "./supabase-rest";
import {resolveTenantDb,tenantHeaders} from "./tenant-rest";
import {encryptTenantSecret,decryptTenantSecret} from "./tenant-crypto";
import {decodeMailVault,sealMailVault,mailVaultAccounts,mailVaultId,type MailScope,type StoredMailAccount} from "./webmail-vault-model";
import {webmailLimit} from "./webmail-accounts";
export class MailVaultError extends Error{}
type Accounts=Map<string,StoredMailAccount>;
type Snapshot={accounts:Accounts|null;updatedAt:string|null};
async function storage(scope:MailScope){
 const db=await resolveTenantDb(scope.company);
 if(!db.url||!db.key)throw new MailVaultError("Cofre de e-mail indisponível. Tente novamente sem cadastrar outra vez.");
 const endpoint=db.url+"/rest/v1/proar_state",id=mailVaultId(scope),headers=tenantHeaders(db.key);
 const query=endpoint+"?id=eq."+encodeURIComponent(id);
 async function read():Promise<Snapshot>{
  const response=await databaseFetch(query+"&select=payload,updated_at&limit=1",{headers,cache:"no-store"});
  if(!response.ok)throw new Error("read");
  const rows=await response.json();
  if(!Array.isArray(rows)||rows.length>1)throw new Error("read");
  if(!rows.length)return {accounts:null,updatedAt:null};
  const row=rows[0];
  if(typeof row.payload?.sealed!=="string"||typeof row.updated_at!=="string"||!Number.isFinite(Date.parse(row.updated_at)))throw new Error("vault");
  return {accounts:decodeMailVault(scope,row.payload.sealed,decryptTenantSecret),updatedAt:row.updated_at};
 }
 async function write(snapshot:Snapshot,accounts:Accounts){
  const payload={sealed:sealMailVault(scope,accounts,encryptTenantSecret)};
  const updated_at=new Date(Math.max(Date.now(),snapshot.updatedAt?Date.parse(snapshot.updatedAt)+1:0)).toISOString();
  const response=await databaseFetch(snapshot.updatedAt?query+"&updated_at=eq."+encodeURIComponent(snapshot.updatedAt):endpoint+"?on_conflict=id",{
   method:snapshot.updatedAt?"PATCH":"POST",
   headers:{...headers,Prefer:snapshot.updatedAt?"return=representation":"resolution=ignore-duplicates,return=representation"},
   body:JSON.stringify(snapshot.updatedAt?{payload,updated_at}:{id,payload,updated_at})
  });
  if(!response.ok)throw new Error("write");
  const rows=await response.json();
  if(!Array.isArray(rows))throw new Error("write");
  return rows.length===1;
 }
 return {read,write};
}
export async function persistentMailAccounts(scope:MailScope,legacy:Accounts,change?:(accounts:Accounts)=>void){
 try{
  const db=await storage(scope);
  for(let attempt=0;attempt<4;attempt++){
   const snapshot=await db.read();
   const accounts=mailVaultAccounts(snapshot.accounts,legacy);
   if(!change&&(snapshot.accounts!==null||!accounts.size))return accounts;
   change?.(accounts);
   if(accounts.size>webmailLimit)throw new MailVaultError("Limite de quatro contas. Desconecte uma para adicionar outra.");
   if(await db.write(snapshot,accounts))return accounts;
  }
  throw new MailVaultError("O cofre foi atualizado em outra sessão. Atualize a lista e tente novamente.");
 }catch(error){
  if(error instanceof MailVaultError)throw error;
  throw new MailVaultError("Não foi possível acessar o cofre de e-mail. As contas não foram removidas. Atualize antes de tentar reconectar.");
 }
}
