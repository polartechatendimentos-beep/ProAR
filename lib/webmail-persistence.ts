import {createHash} from "node:crypto";
import {chatDb} from "./chatdesk-store";
import {databaseFetch} from "./supabase-rest";
import {tenantHeaders} from "./tenant-rest";
import {commitJsonState} from "./state-commit";
import {encryptTenantSecret,decryptTenantSecret} from "./tenant-crypto";
import {webmailAccountId,webmailLimit,type WebmailLogin} from "./webmail-accounts";

type Scope={company:string;actor:string};
type Stored={id:string;sealed:string};
type RecordData={company:string;actor:string;revision:number;accounts:Stored[]};
const recordId=(scope:Scope)=>"webmail-credentials:"+createHash("sha256").update(JSON.stringify([scope.company,scope.actor])).digest("hex");
async function load(scope:Scope){
 const db=await chatDb(scope.company), headers=tenantHeaders(db.key), id=recordId(scope);
 const response=await databaseFetch(`${db.url}/rest/v1/proar_state?select=payload&id=eq.${encodeURIComponent(id)}&limit=1`,{headers,cache:"no-store"});
 if(!response.ok)throw new Error("Webmail storage unavailable");
 const rows=await response.json() as {payload:RecordData}[];
 if(!Array.isArray(rows)||rows.length>1)throw new Error("Invalid webmail storage");
 const previous=rows[0]?.payload??null;
 if(rows.length&&(!previous||previous.company!==scope.company||previous.actor!==scope.actor||!Number.isSafeInteger(previous.revision)||previous.revision<1||!Array.isArray(previous.accounts)||previous.accounts.length>webmailLimit))throw new Error("Invalid webmail scope");
 return {db,headers,id,previous};
}
export async function savedWebmailAccounts(scope:Scope){
 const {previous}=await load(scope);
 const accounts=new Map<string,{id:string;name:string;login:WebmailLogin}>();
 for(const row of previous?.accounts??[]){
  const value=JSON.parse(decryptTenantSecret(row.sealed));
  if(value.purpose!=="webmail-persisted"||value.company!==scope.company||value.actor!==scope.actor||typeof value.user!=="string"||typeof value.pass!=="string"||!value.pass||row.id!==webmailAccountId(scope,value.user)||accounts.has(row.id))throw new Error("Invalid webmail credential");
  accounts.set(row.id,{id:row.id,name:"",login:{user:value.user,pass:value.pass}});
 }
 return accounts;
}
export async function saveWebmailAccount(scope:Scope,id:string,login:WebmailLogin|null){
 if(login&&id!==webmailAccountId(scope,login.user))throw new Error("Invalid webmail account");
 for(let attempt=0;attempt<4;attempt++){
  const {db,headers,id:record,previous}=await load(scope);
  const accounts=(previous?.accounts??[]).filter(row=>row.id!==id);
  if(login){
   if(accounts.length>=webmailLimit)throw new Error("Webmail account limit");
   accounts.push({id,sealed:encryptTenantSecret(JSON.stringify({purpose:"webmail-persisted",...scope,...login}))});
  }else if(accounts.length===(previous?.accounts??[]).length)return;
  const result=await commitJsonState(databaseFetch,db.url,headers,record,previous,{...scope,revision:(previous?.revision??0)+1,accounts});
  if(result.ok)return;
  if(!result.conflict)break;
 }
 throw new Error("Webmail storage unavailable");
}
