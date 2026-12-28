import {createHash} from "node:crypto";
/** Identidade estável por empresa, destinatário e conteúdo da arte, inclusive após recarregar a página. */
export function prospectFolderRequestId(companyId:string,phone:string,bytes:Uint8Array){
 const hash=createHash("sha256").update(bytes).digest("hex");
 const key=createHash("sha256").update(JSON.stringify(["prospect-folder-v1",companyId,phone,hash])).digest("hex").slice(0,32);
 return [key.slice(0,8),key.slice(8,12),key.slice(12,16),key.slice(16,20),key.slice(20,32)].join("-");
}
