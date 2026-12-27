import { buildWebmailMime } from "@/lib/webmail-mime";
import { randomUUID } from "node:crypto";
import type { SendMailOptions } from "nodemailer";
import { discoverWebmailFolders, parseWebmailFolder, signedMailText, webmailRecipients, webmailSignature, type MailFolder } from "@/lib/webmail-folders";
import { NextRequest, NextResponse } from "next/server";
import { ImapFlow } from "imapflow";
import nodemailer from "nodemailer";
import { simpleParser } from "mailparser";
import { GET as getState } from "../../state/route";
import { hasPermission } from "@/lib/permissions";
import type { MailPreview } from "@/lib/chatdesk-inbox";
import { webmailSalesContext } from "@/lib/webmail-sales";
import { chatAccess, readChat } from "@/lib/chatdesk-store";
import {canReadChat} from "@/lib/chatdesk-local";
import {assertActiveWhatsAppCompany,evolutionConnection} from "@/lib/evolution-tenant";
import {extraEvolutionConfig} from "@/lib/evolution-extra-channel";
import {additionalChannel} from "@/lib/whatsapp-channel-identity";
import {verifiedWhatsAppOrigin} from "@/lib/whatsapp-account-origin";
import {inboundMatchTarget} from "@/lib/proar-inbound-customer";
import {verifiedTimelineAddress,verifiedEnvelope,verifiedTimelineEnvelope,timelineScopeFields,type TimelineScope,exactMailboxAddress} from "@/lib/chatdesk-timeline";
import {attachmentHeaders,attachmentIndex,webmailAttachmentLimit,webmailAttachmentList} from "@/lib/webmail-attachments";
import { encryptTenantSecret, decryptTenantSecret } from "@/lib/tenant-crypto";
import {savedWebmailAccounts,saveWebmailAccount} from "@/lib/webmail-persistence";

import { readWebmailAccounts, webmailAccountId, webmailCookie as cookie, webmailLimit, webmailSessionSeconds, type WebmailLogin as Login } from "@/lib/webmail-accounts";

export const runtime = "nodejs";
const host = "email-ssl.com.br";
const cookiePath = "/api/atendimento/webmail";
const json = (value: unknown, status = 200) => NextResponse.json(value, {status, headers: {"Cache-Control":"private, no-store"}});
type Scope = NonNullable<ReturnType<typeof chatAccess>>;
class MailError extends Error {}
function mailScope(scope:Scope) { return {company:scope.companyId,actor:scope.actor.username}; }
async function credentials(req:NextRequest,scope:Scope) {
  const saved=await savedWebmailAccounts(mailScope(scope));
  for(const [id,entry] of readWebmailAccounts(req.cookies.getAll(),mailScope(scope),decryptTenantSecret)){
    if(!saved.has(id)&&saved.size<webmailLimit)saved.set(id,entry);
  }
  return saved;
}
function accountList(accounts:Awaited<ReturnType<typeof credentials>>) {
  return Array.from(accounts.values(),({id,login,name})=>({id,address:login.user,persistence:name===""?"saved":"session"}));
}
async function withClient<T>(auth: Login, work: (client: ImapFlow) => Promise<T>) {
  const client = new ImapFlow({host, port:993, secure:true, auth, logger:false, connectionTimeout:8000, greetingTimeout:8000, socketTimeout:15000});
  client.on("error", () => {});
  try { await client.connect(); return await work(client); }
  finally { client.close(); }
}
async function withInbox<T>(auth: Login, work: (client: ImapFlow) => Promise<T>) {
  return withClient(auth,async client=>{await client.mailboxOpen("INBOX",{readOnly:true});return work(client);});
}
async function openFolder(client:ImapFlow,folder:MailFolder,readOnly=true) {
  const path=folder==="inbox"?"INBOX":discoverWebmailFolders(await client.list())[folder];
  if(!path)throw new MailError("Esta pasta não foi encontrada na hospedagem.");
  await client.mailboxOpen(path,{readOnly});
}
const signatureCookie=(id:string)=>"proar_mail_sig_"+id;
function savedSignature(req:NextRequest,scope:Scope,id:string) {
  try {
    const stored=JSON.parse(decryptTenantSecret(req.cookies.get(signatureCookie(id))?.value||""));
    const {company,actor}=mailScope(scope);
    return stored.purpose==="mail-signature"&&stored.company===company&&stored.actor===actor&&stored.account===id
      ? webmailSignature(stored.text)||"" : "";
  }catch{return "";}
}
async function boundedJson(req:NextRequest) {
  const reader=req.body?.getReader();
  if(!reader)throw new MailError("Solicitação vazia.");
  const pieces:Uint8Array[]=[];
  let size=0;
  while(true){
    const part=await reader.read();
    if(part.done)break;
    size+=part.value.byteLength;
    if(size>3_100_000){void reader.cancel().catch(()=>{});throw new MailError("Limite de tamanho dos anexos excedido.");}
    pieces.push(part.value);
  }
  try{return JSON.parse(Buffer.concat(pieces).toString("utf8"));}
  catch{throw new MailError("Solicitação inválida.");}
}
function mailFiles(input:unknown):NonNullable<SendMailOptions["attachments"]> {
  if(input===undefined)return [];
  if(!Array.isArray(input)||input.length>5)throw new MailError("Anexe até cinco arquivos.");
  let bytes=0;
  return input.map(file=>{
    if(!file||typeof file.name!=="string"||!file.name.trim()||file.name.length>180||
      typeof file.content!=="string"||!file.content.length||file.content.length%4!==0||!/^[a-z0-9+/]+={0,2}$/i.test(file.content))throw new MailError("Anexo inválido.");
    const content=Buffer.from(file.content,"base64");
    bytes+=content.byteLength;
    if(bytes>2_000_000)throw new MailError("Limite total de 2 MB para envio de anexos.");
    return {filename:file.name.replace(/[\/\\\x00-\x1f\x7f]/g,"_"),content};
  });
}
function messageId(uid: unknown) {
  const id = Number(uid);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 4294967295) throw new MailError("Mensagem inválida.");
  return id;
}
async function detail(client: ImapFlow, uid: number, validity: string) {
  if (!client.mailbox || String(client.mailbox.uidValidity) !== validity) throw new MailError("A caixa mudou. Atualize a lista.");
  const meta = await client.fetchOne(uid, {size:true}, {uid:true});
  if (!meta) throw new MailError("Mensagem indisponível.");
  if ((meta.size || 0) > 5_000_000) throw new MailError("Mensagem acima de 5 MB. Abra no Webmail Locaweb.");
  const row = await client.fetchOne(uid, {source:true}, {uid:true});
  if (!row || !row.source) throw new MailError("Mensagem indisponível.");
  return simpleParser(row.source, {skipImageLinks:true, skipTextToHtml:true});
}
async function authorizedTimelineAddress(req:NextRequest,scope:Scope,context:TimelineScope|null,writing=false) {
 if(!context||req.headers.get("X-Proar-Company-ID")!==scope.companyId||!hasPermission(scope.session,"clientes.visualizar")||(Array.isArray(scope.session.entitledModules)&&!scope.session.entitledModules.includes("Clientes")))return null;
 const {timelinePhone:phone,timelineChannel,timelineAccountNumber,timelineEventId}=context;
 const channel=timelineChannel==="principal"?undefined:additionalChannel(timelineChannel);
 await assertActiveWhatsAppCompany(scope.companyId);
 const config=channel?extraEvolutionConfig(scope.companyId,channel):(await evolutionConnection(scope.companyId))?.config;
 if(!config)return null;
 const [chat,origin]=await Promise.all([readChat(scope.companyId,phone,channel),verifiedWhatsAppOrigin(config,channel??"principal")]);
 if(!chat||!canReadChat(scope.actor,chat)||origin.accountNumber!==timelineAccountNumber||!inboundMatchTarget(chat,scope.companyId,phone,origin,timelineEventId))return null;
 if(writing&&(!scope.actor.canWrite||chat.optOut||(!scope.actor.admin&&(!scope.actor.writeSectors.includes(chat.sector)||(chat.assignee&&chat.assignee!==scope.actor.username)))))return null;
 const reply=await getState(req);
 if(!reply.ok)throw Error("Cadastro indisponível.");
 const {canonicalCompanyId,state}=await reply.json();
 if(canonicalCompanyId!==scope.companyId||(state?._companyId&&state._companyId!==scope.companyId)||!Array.isArray(state?.customers))return null;
 return verifiedTimelineAddress(phone,state.customers);
}
function parsedAddresses(value:Awaited<ReturnType<typeof detail>>["to"]){
  return (Array.isArray(value)?value:value?[value]:[]).flatMap(group=>group.value.flatMap(entry=>entry.address?[entry.address]:[])).join(", ");
}
export async function GET(req: NextRequest) {
  const scope = chatAccess(req);
  if (!scope) return json({error:"Entre no Atendimento."},403);
  let accounts:Awaited<ReturnType<typeof credentials>>;
  try{accounts=await credentials(req,scope);}catch{return json({error:"Armazenamento de e-mail temporariamente indisponível. Tente novamente."},503);}
  const query = req.nextUrl.searchParams;
  const available = accountList(accounts);
  if(query.has("context")&&!hasPermission(scope.session,"clientes.visualizar"))return json({error:"Seu perfil não pode consultar clientes."},403);
  if(query.has("health")){
    if(!scope.actor.admin)return json({error:"Acesso restrito à administração."},403);
    const rows=await Promise.all([...accounts.values()].map(async ({id,login})=>{
      try{return await withInbox(login,async client=>{
        if(!client.mailbox)throw Error();
        const end=client.mailbox.exists;
        const entries=end?await client.fetchAll(Math.max(1,end-11)+":"+end,{internalDate:true}):[];
        const checkedAt=new Date().toISOString();
        const times=entries.map(row=>Date.parse(String(row.internalDate||""))).filter(t=>Number.isFinite(t)&&t<=Date.parse(checkedAt));
        return {id,address:login.user,status:"verified",lastInbound:times.length?new Date(Math.max(...times)).toISOString():null,checkedAt};
      });}catch{return {id,address:login.user,status:"unavailable",lastInbound:null,checkedAt:new Date().toISOString()};}
    }));
    return json({companyId:scope.companyId,rows});
  }
  if (query.has("accounts")) return json({accounts:available});
  if(query.has("timelinePhone")) {
    const context=timelineScopeFields(Object.fromEntries(query));
    try {
      const address=await authorizedTimelineAddress(req,scope,context,query.has("uid"));
      if(address===null)return json({error:"Conversa não disponível para este perfil."},403);
      if(!address)return json({items:[],status:"no_verified_link"});
      if(query.has("uid")){
        const account=accounts.get(query.get("account")||"");
        if(!account)return json({error:"Caixa não conectada."},403);
        const mail=await withInbox(account.login,client=>detail(client,messageId(query.get("uid")),query.get("validity")||""));
        if(!verifiedEnvelope(mail.from?.value,address)||!verifiedEnvelope((mail.replyTo||mail.from)?.value,address)||exactMailboxAddress(parsedAddresses(mail.to))!==exactMailboxAddress(account.login.user)||Boolean(parsedAddresses(mail.cc)||parsedAddresses(mail.bcc))||await authorizedTimelineAddress(req,scope,context,true)!==address)return json({error:"Destinatário ou conversa mudou."},403);
        return json({recipient:address});
      }
      if(!accounts.size)return json({items:[],status:"no_mailbox"});
      const snapshots=await Promise.all([...accounts.values()].map(async ({id,login})=>{
        const result:{items:MailPreview[];partial:boolean}={items:[],partial:false};
        for(const folder of ["inbox","sent"] as const){
          try{
            const snapshot=await withClient(login,async client=>{
              await openFolder(client,folder);
              if(!client.mailbox)throw Error();
              const validity=String(client.mailbox.uidValidity);
              const found=await client.search(folder==="inbox"?{from:address}:{to:address},{uid:true});
              const ids=Array.isArray(found)?found.sort((a,b)=>b-a):[];
              const rows=ids.length?await client.fetchAll(ids.slice(0,25),{envelope:true,flags:true,uid:true},{uid:true}):[];
              const items=rows.flatMap((row):MailPreview[]=>{
                if(!verifiedTimelineEnvelope(folder,row.envelope,address,exactMailboxAddress(login.user)))return [];
                const date=Date.parse(String(row.envelope?.date||""));if(!Number.isFinite(date))return [];
                return [{accountId:id,address:login.user,validity,uid:row.uid,folder,sender:folder==="sent"?address:(row.envelope?.from?.[0]?.name||address).slice(0,180),subject:(row.envelope?.subject||"(Sem assunto)").slice(0,240),date:new Date(date).toISOString(),unread:folder==="inbox"&&!row.flags?.has("\\Seen")}];
              });
              return {items,partial:ids.length>25};
            });
            result.items.push(...snapshot.items);result.partial||=snapshot.partial;
          }catch{result.partial=true;}
        }
        return result;
      }));
      if(await authorizedTimelineAddress(req,scope,context)!==address)return json({error:"Conversa mudou. Atualize."},409);
      const items=snapshots.flatMap(row=>row.items).sort((a,b)=>Date.parse(b.date!)-Date.parse(a.date!));
      return json({items:items.slice(0,40),status:snapshots.some(row=>row.partial)||items.length>40?"partial":"ready"});
    }catch{return json({error:"Não foi possível consultar os e-mails vinculados agora."},503);}
  }
  if (query.has("avisos")) {
    const snapshots=await Promise.all([...accounts.values()].map(async ({id,login})=>{
      try{return await withInbox(login,async client=>{
        if(!client.mailbox)return null;
        const end=client.mailbox.exists;
        const rows=end?await client.fetchAll(Math.max(1,end-19)+":"+end,{uid:true}):[];
        return {key:id,validity:String(client.mailbox.uidValidity),uids:rows.map(row=>row.uid)};
      });}catch{return null;}
    }));
    return json({boxes:snapshots.filter(box=>box!==null),connected:accounts.size,unavailable:snapshots.filter(box=>box===null).length});
  }
  if (query.has("watch")) {
    const snapshots = await Promise.all([...accounts.values()].map(async ({id,login}) => {
      try {return await withInbox(login,async client=>{
        if(!client.mailbox)return {id,marker:null,items:[] as MailPreview[]};
        const validity=String(client.mailbox.uidValidity);
        const marker=validity+":"+client.mailbox.uidNext;
        const end=client.mailbox.exists;
        const fetch=end ? await client.fetchAll(Math.max(1,end-11)+":"+end,{envelope:true,flags:true,uid:true}) : [];
        const items=fetch.map(row=>{const date=Date.parse(String(row.envelope?.date||""));return {accountId:id,address:login.user,validity,uid:row.uid,
          sender:(row.envelope?.from?.[0]?.name||row.envelope?.from?.[0]?.address||"Remetente sem nome").slice(0,180),
          subject:(row.envelope?.subject||"(Sem assunto)").slice(0,240),date:Number.isFinite(date)?new Date(date).toISOString():undefined,unread:!row.flags?.has("\\Seen")};});
        return {id,marker,items};
      });}
      catch {return {id,marker:null,items:[] as MailPreview[]};}
    }));
    return json({accounts:available,markers:snapshots.map(({id,marker})=>({id,marker})),
      inbox:{items:snapshots.flatMap(s=>s.items),connected:available.length,unavailable:snapshots.filter(s=>!s.marker).length}});
  }
  const folder=parseWebmailFolder(query.get("folder")??"inbox");
  if(!folder)return json({error:"Pasta inválida."},400);
  if (query.has("attachment")) {
    const index=attachmentIndex(query.get("attachment"));
    const account=accounts.get(query.get("account")||"");
    const validity=query.get("validity")||"";
    const uid=query.get("uid");
    if(!account)return json({error:"Esta caixa de e-mail não está conectada na sessão."},404);
    if(index===null||!/^\d{1,20}$/.test(validity)||!uid||!/^\d{1,10}$/.test(uid))return json({error:"Anexo inválido."},400);
    try {
      const mail=await withClient(account.login,async client=>{await openFolder(client,folder);return detail(client,messageId(uid),validity);});
      const part=mail.attachments[index];
      if(!part||!part.content.byteLength)return json({error:"Anexo não encontrado neste e-mail."},404);
      if(part.content.byteLength>webmailAttachmentLimit)return json({error:"Anexo acima do limite da Central. Abra no webmail da hospedagem."},413);
      return new NextResponse(new Uint8Array(part.content),{headers:attachmentHeaders(part,index)});
    }catch(error){return json({error:error instanceof MailError?error.message:"Não foi possível abrir este anexo agora."},502);}
  }
  const selected = query.get("account");
  const account = selected ? accounts.get(selected) : accounts.values().next().value;
  if (!account) return json({connected:false,accounts:available});
  const auth = account.login;
  if(query.has("signature"))return query.get("account")?json({signature:savedSignature(req,scope,account.id)}):json({error:"Selecione uma conta."},400);
  try {
    return await withClient(auth,async client => {
      if(query.has("folders"))return json({folders:Object.keys(discoverWebmailFolders(await client.list()))});
      await openFolder(client,folder);
      if (!client.mailbox) throw new MailError("Caixa indisponível.");
      const validity = String(client.mailbox.uidValidity);
      if (query.has("uid")) {
        const mail = await detail(client,messageId(query.get("uid")),query.get("validity") || "");
        if (query.has("context")) {
          // Verify sender from the selected authorized mailbox, not from free-form browser input.
          const sender = mail.from?.value[0]?.address;
          if (!sender) return json({kind:"none"});
          const reply = await getState(req);
          if (!reply.ok) return json({error:"Cadastro de clientes indisponível."},503);
          const data = await reply.json();
          const main=String(process.env.PROAR_PRIMARY_COMPANY_SLUG||"polartech").trim().toLowerCase();
          const expected=String(scope.session.companySlug||"").trim().toLowerCase()===main
            ? String(process.env.PROAR_PRIMARY_COMPANY_ID||"polartech-principal").replace(/[^a-z0-9_-]/gi,"").slice(0,80)||"polartech-principal" : scope.companyId;
          if(data.canonicalCompanyId!==expected||(data.state?._companyId&&data.state._companyId!==expected))return json({error:"Base operacional fora da empresa atual."},403);
          const customers=data.state?.customers, orders=data.state?.serviceOrders;
          if (!Array.isArray(customers))return json({error:"Cadastro de clientes indisponível."},503);
          return json(webmailSalesContext(sender,customers,hasPermission(scope.session,"os.visualizar")&&Array.isArray(orders)?orders:[]));
        }
        const autoSubmitted=String(mail.headers.get("auto-submitted")??"").trim().toLowerCase();
        const precedence=String(mail.headers.get("precedence")??"").trim().toLowerCase();
        const automatic=Boolean((autoSubmitted&&autoSubmitted!=="no")||["bulk","list","junk"].includes(precedence)||mail.headers.has("list-id"));
        return json({connected:true, automatic, recipient:(mail.replyTo || mail.from)?.value[0]?.address || "", subject:mail.subject || "", to:parsedAddresses(mail.to), ...(folder==="drafts"?{cc:parsedAddresses(mail.cc),bcc:parsedAddresses(mail.bcc)}:{}), text:(mail.text || "").slice(0,50000), from:mail.from?.text || "", attachments:mail.attachments.map(a=>a.filename || "Anexo"),attachmentList:webmailAttachmentList(mail.attachments)});
      }
      const before = query.get("before");
      if (before && query.get("validity") !== validity) throw new MailError("A caixa mudou. Atualize a lista.");
      const upper = Math.min(Number(client.mailbox.uidNext)-1, before ? messageId(before)-1 : 4294967295);
      const term = (query.get("q") || "").trim().slice(0,150);
      const ids = upper > 0 ? await client.search({uid:"1:"+upper, ...(query.get("unread")==="1"?{seen:false}:{}), ...(term?{or:[{from:term},{subject:term}]}:{})}, {uid:true}) : [];
      const ordered = (ids || []).sort((a,b)=>b-a);
      const selected = ordered.slice(0,25);
      const rows = selected.length ? await client.fetchAll(selected,{envelope:true, flags:true,uid:true},{uid:true}) : [];
      return json({connected:true, account:auth.user, accountId:account.id, accounts:available, marker:validity+":"+client.mailbox.uidNext, validity, folder, more:ordered.length>25, messages:rows.sort((a,b)=>b.uid-a.uid).map(row=>({uid:row.uid,subject:row.envelope?.subject || "(Sem assunto)",from:(folder==="sent"?row.envelope?.to:row.envelope?.from)?.map(a=>a.name ? a.name+" <"+a.address+">" : a.address).join(", ") || "",date:row.envelope?.date, unread:!row.flags?.has("\\Seen")}))});
    });
  } catch (e) {return json({error:e instanceof MailError ? e.message : "Falha ao consultar a Locaweb. Atualize ou reconecte a conta."},502);}
}

export async function POST(req: NextRequest) {
  const scope = chatAccess(req);
  if (!scope || req.headers.get("origin") !== req.nextUrl.origin) return json({error:"Acesso negado."},403);
  try {
    const body = await boundedJson(req);
    if(!body||typeof body!=="object")return json({error:"Solicitação inválida."},400);
    const options = {httpOnly:true,secure:true,sameSite:"strict" as const,path:cookiePath};
    const accounts = await credentials(req,scope);
    if (body.action === "disconnect") {
      const selected = typeof body.account === "string" ? accounts.get(body.account) : accounts.values().next().value;
      if (!selected) return json({error:"Conta não está conectada."},404);
      await saveWebmailAccount(mailScope(scope),selected.id,null);
      accounts.delete(selected.id);
      let backgroundRevoked=true;
      if(process.env.PROAR_INBOX_PUSH_OPERATOR){try{const {revokeInboxPush,pushCompany}=await import("@/lib/chatdesk-inbox-push-store");if(scope.companyId===pushCompany())await revokeInboxPush(scope.companyId,scope.actor.username);}catch{backgroundRevoked=false;}}
      const response = json({connected:accounts.size>0,accounts:accountList(accounts),backgroundRevoked});
      // The saved-credential record has an empty cookie name. Clear its canonical session cookie too.
      response.cookies.set(cookie+"_"+selected.id,"",{...options,maxAge:0});
      if(selected.name&&selected.name!==cookie+"_"+selected.id)response.cookies.set(selected.name,"",{...options,maxAge:0});
      const legacy = readWebmailAccounts(req.cookies.getAll().filter((entry)=>entry.name===cookie),mailScope(scope),decryptTenantSecret);
      if (legacy.has(selected.id)) response.cookies.set(cookie,"",{...options,maxAge:0});
      return response;
    }
    if (body.action === "connect") {
      const user = String(body.user || "").trim(), pass = body.pass;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user) || user.length>254) return json({error:"Informe um endereço de e-mail válido.",field:"user"},400);
      if (typeof pass !== "string" || !pass.length || pass.length>512) return json({error:"Informe a senha da conta de e-mail.",field:"pass"},400);
      const id = webmailAccountId(mailScope(scope),user);
      if (!accounts.has(id) && accounts.size>=webmailLimit) return json({error:"Limite de quatro contas. Desconecte uma para adicionar outra."},409);
      try { await withInbox({user,pass}, async () => true); }
      catch (error) {
        if(error&&typeof error==="object"&&(("authenticationFailed" in error&&error.authenticationFailed===true)||("serverResponseCode" in error&&error.serverResponseCode==="AUTHENTICATIONFAILED"))){
          return json({error:"A hospedagem não aceitou o e-mail ou a senha. Confira os dois dados e tente novamente.",field:"pass"},422);
        }
        return json({error:"Não foi possível acessar a hospedagem agora. Confira a conexão e tente novamente."},503);
      }
      const name = cookie+"_"+id;
      const sealed = encryptTenantSecret(JSON.stringify({purpose:cookie,...mailScope(scope),user,pass,until:Date.now()+webmailSessionSeconds*1000}));
      const previous = accounts.get(id);
      const remember=body.remember===true;
      if(remember)await saveWebmailAccount(mailScope(scope),id,{user,pass});
      else if(previous?.name==="")await saveWebmailAccount(mailScope(scope),id,null);
      accounts.set(id,{id,name:remember?"":name,login:{user,pass}});
      const response = json({connected:true,accountId:id,persistence:remember?"saved":"session",accounts:accountList(accounts)});
      if(remember)response.cookies.set(name,"",{...options,maxAge:0});
      else response.cookies.set(name,sealed,{...options,maxAge:webmailSessionSeconds});
      if (previous?.name === cookie) response.cookies.set(cookie,"",{...options,maxAge:0});
      return response;
    }
    const account = typeof body.account === "string" ? accounts.get(body.account) : undefined;
    if (!account || !scope.actor.canWrite) return json({error:"Reconecte a conta ou confira sua permissão de escrita."},403);
    const auth=account.login;
    if(body.action==="signature"){
      const text=webmailSignature(body.text);
      if(text===null)return json({error:"Reduza a assinatura e use apenas texto."},400);
      const response=json({signature:text});
      response.cookies.set(signatureCookie(account.id),text?encryptTenantSecret(JSON.stringify({purpose:"mail-signature",...mailScope(scope),account:account.id,text})):"",{...options,maxAge:text?31536000:0});
      return response;
    }
    const folder=parseWebmailFolder(body.folder??"inbox");
    if(!folder)return json({error:"Pasta inválida."},400);
    if(body.action==="move"||body.action==="read"){
      const target=parseWebmailFolder(body.target);
      if(body.action==="move"&&(!target||target===folder||!["inbox","junk","trash","archive"].includes(target)))return json({error:"Destino inválido."},400);
      await withClient(auth,async client=>{
        const paths=discoverWebmailFolders(await client.list());
        if(!paths[folder])throw new MailError("A pasta não existe.");
        await client.mailboxOpen(paths[folder]!,{readOnly:false});
        if(!client.mailbox||String(client.mailbox.uidValidity)!==String(body.validity))throw new MailError("A caixa mudou. Atualize a lista.");
        const uid=messageId(body.uid);
        if(!await client.fetchOne(uid,{uid:true},{uid:true}))throw new MailError("Mensagem indisponível.");
        if(body.action==="move"){
          if(!target||!paths[target])throw new MailError("A pasta de destino não existe.");
          if(!client.capabilities.has("MOVE"))throw new MailError("A hospedagem não permite mover mensagens com segurança pela Central.");
          if(!await client.messageMove(uid,paths[target]!,{uid:true}))throw new MailError("A hospedagem não confirmou a mudança de pasta.");
        }else{
          if(typeof body.read!=="boolean")throw new MailError("Marcação inválida.");
          const options={uid:true};
          if(!(body.read?await client.messageFlagsAdd(uid,["\\Seen"],options):await client.messageFlagsRemove(uid,["\\Seen"],options)))throw new MailError("A hospedagem não confirmou a marcação.");
        }
      });
      return json({updated:true});
    }
    if(!["reply","compose","forward","draft","resume"].includes(body.action)||typeof body.text!=="string"||!body.text.trim()||body.text.length>20000)return json({error:"Mensagem inválida."},400);
    if(body.action==="resume"&&folder!=="drafts")return json({error:"Selecione um rascunho da hospedagem."},400);
    if(body.timelinePhone!==undefined&&(body.action!=="reply"||folder!=="inbox"))return json({error:"Ação indisponível no histórico vinculado."},403);
    const mail=body.action==="compose"||body.action==="draft"?null:await withClient(auth,async client=>{await openFolder(client,folder);return detail(client,messageId(body.uid),String(body.validity));});
    const address=(mail?.replyTo||mail?.from)?.value[0]?.address;
    if(body.timelinePhone!==undefined){
      const expected=await authorizedTimelineAddress(req,scope,timelineScopeFields(body),true);
      if(!expected||!verifiedEnvelope(mail?.from?.value,expected)||!verifiedEnvelope((mail?.replyTo||mail?.from)?.value,expected)||exactMailboxAddress(parsedAddresses(mail?.to))!==exactMailboxAddress(auth.user)||Boolean(parsedAddresses(mail?.cc)||parsedAddresses(mail?.bcc)))return json({error:"O destinatário não corresponde ao cadastro desta conversa."},403);
    }
    const to=webmailRecipients(body.action==="reply"?address:body.to);
    const cc=webmailRecipients(body.timelinePhone===undefined?body.cc??"":"");
    const bcc=webmailRecipients(body.timelinePhone===undefined?body.bcc??"":"");
    if(!to||(!to.length&&body.action!=="draft")||!cc||!bcc||new Set([...to,...cc,...bcc]).size>10)return json({error:"Confira os destinatários. Limite de dez endereços por mensagem."},400);
    const subject=body.action==="reply"?(/^re:/i.test(mail?.subject||"")?mail?.subject:"Re: "+(mail?.subject||"")):body.subject;
    if(typeof subject!=="string"||/[\r\n]/.test(subject)||subject.length>400||!subject.trim())return json({error:"Confira o assunto do e-mail."},400);
    const signature=body.action==="draft"||body.useSignature===false?"":savedSignature(req,scope,account.id);
    let text=signedMailText(body.text,signature);
    let attachments=mailFiles(body.timelinePhone===undefined?body.attachments:undefined);
    if(body.action==="forward"&&mail){
      text+="\n\n---------- Mensagem encaminhada ----------\nDe: "+(mail.from?.text||"")+"\nAssunto: "+(mail.subject||"")+"\n\n"+(mail.text||"").slice(0,50000);
    }
    if((body.action==="forward"||body.action==="resume")&&mail&&body.includeOriginal===true){
        const total=attachments.reduce((sum,file)=>sum+(Buffer.isBuffer(file.content)?file.content.length:0),0)+mail.attachments.reduce((sum,file)=>sum+file.content.length,0);
        if(total>2_000_000||attachments.length+mail.attachments.length>5)throw new MailError("Os anexos excedem o limite de cinco arquivos ou 2 MB.");
        attachments=[...attachments,...mail.attachments.map(a=>({filename:a.filename||"Anexo",content:a.content}))];
    }
    const messageIdHeader="<"+randomUUID()+"@"+auth.user.split("@").at(-1)+">";
    const mailOptions:SendMailOptions={from:auth.user,to,cc,bcc,subject,text,attachments,messageId:messageIdHeader,
      ...(body.action==="reply"&&mail?{inReplyTo:mail.messageId,references:[...(Array.isArray(mail.references)?mail.references:mail.references?[mail.references]:[]),...(mail.messageId?[mail.messageId]:[])]}:{})};
    const {raw,envelope}=await buildWebmailMime(mailOptions,{from:auth.user,to,cc,bcc,privateDraft:body.action==="draft"});
    if(body.action==="draft"){
      await withClient(auth,async client=>{
        const drafts=discoverWebmailFolders(await client.list()).drafts;
        if(!drafts||!await client.append(drafts,raw,["\\Draft","\\Seen"]))throw new MailError("A hospedagem não confirmou o rascunho.");
      });
      return json({saved:true});
    }
    if(body.timelinePhone!==undefined&&(!address||await authorizedTimelineAddress(req,scope,timelineScopeFields(body),true)!==exactMailboxAddress(address)))return json({error:"Conversa ou destinatário mudou antes do envio."},409);
    const smtp = nodemailer.createTransport({host, port:465, secure:true, auth, connectionTimeout:10000, socketTimeout:20000, disableFileAccess:true, disableUrlAccess:true});
    let result;
    try {
      // Stream-generated MIME may keep Bcc; the live MIME excludes it above. Only the SMTP envelope carries those addresses.
      result=await smtp.sendMail({raw,envelope});
      if(!result.accepted.length) return json({error:"A hospedagem não aceitou os destinatários."},422);
    }catch{
      return json({error:"O envio não foi confirmado. Confira Enviados antes de tentar novamente.",uncertain:true},502);
    }finally{smtp.close();}
    let archived=false;
    try {
      archived=await withClient(auth,async client=>{
        const sent=discoverWebmailFolders(await client.list()).sent;
        if(!sent)return false;
        await client.mailboxOpen(sent,{readOnly:true});
        const existing=await client.search({header:{"message-id":messageIdHeader}},{uid:true});
        return Array.isArray(existing)&&Boolean(existing.length||await client.append(sent,raw,["\\Seen"]));
      });
    }catch{/* SMTP acceptance is not undone by a failed IMAP copy. */}
    return json({sent:true,archived,rejected:result.rejected});
  } catch(e) { return json({error:e instanceof MailError ? e.message : "A Locaweb não confirmou a operação. Confira a conta antes de repetir."},e instanceof MailError?400:502); }
}
