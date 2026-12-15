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
import {verifiedTimelineAddress,verifiedEnvelope} from "@/lib/chatdesk-timeline";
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
  return Array.from(accounts.values(),({id,login})=>({id,address:login.user}));
}
async function withInbox<T>(auth: Login, work: (client: ImapFlow) => Promise<T>) {
  const client = new ImapFlow({host, port:993, secure:true, auth, logger:false, connectionTimeout:8000, greetingTimeout:8000, socketTimeout:15000});
  client.on("error", () => {});
  try {
    await client.connect();
    await client.mailboxOpen("INBOX", {readOnly:true});
    return await work(client);
  } finally { client.close(); }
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
async function authorizedTimelineAddress(req:NextRequest,scope:Scope,phone:string) {
 if(!/^55\d{10,11}$/.test(phone)||!hasPermission(scope.session,"clientes.visualizar"))return null;
 const chat=await readChat(scope.companyId,phone);
 if(!chat||!canReadChat(scope.actor,chat))return null;
 const reply=await getState(req);
 if(!reply.ok)throw Error("Cadastro indisponível.");
 const {canonicalCompanyId,state}=await reply.json();
 if(canonicalCompanyId!==scope.companyId||(state?._companyId&&state._companyId!==scope.companyId)||!Array.isArray(state?.customers))return null;
 return verifiedTimelineAddress(phone,state.customers);
}
export async function GET(req: NextRequest) {
  const scope = chatAccess(req);
  if (!scope) return json({error:"Entre no Atendimento."},403);
  let accounts:Awaited<ReturnType<typeof credentials>>;
  try{accounts=await credentials(req,scope);}catch{return json({error:"Armazenamento de e-mail temporariamente indisponível. Tente novamente."},503);}
  const query = req.nextUrl.searchParams;
  const available = accountList(accounts);
  if(query.has("context")&&!hasPermission(scope.session,"clientes.visualizar"))return json({error:"Seu perfil não pode consultar clientes."},403);
  if (query.has("accounts")) return json({accounts:available});
  const timelinePhone=query.get("timelinePhone");
  if(timelinePhone!==null) {
    if(!/^55\d{10,11}$/.test(timelinePhone)||!hasPermission(scope.session,"clientes.visualizar"))return json({error:"Sem acesso ao histórico vinculado."},403);
    try {
      const address=await authorizedTimelineAddress(req,scope,timelinePhone);
      if(address===null)return json({error:"Conversa não disponível para este perfil."},403);
      if(!accounts.size)return json({items:[],status:"no_mailbox"});
      if(!address)return json({items:[],status:"no_verified_link"});
      const snapshots=await Promise.all([...accounts.values()].map(async ({id,login})=>{
        try{return await withInbox(login,async client=>{
          if(!client.mailbox)return null;
          const validity=String(client.mailbox.uidValidity),end=client.mailbox.exists;
          const envelopes=end?await client.fetchAll(Math.max(1,end-24)+":"+end,{envelope:true,flags:true,uid:true}):[];
          return envelopes.flatMap((row):MailPreview[]=>{
            if(!verifiedEnvelope(row.envelope?.from,address))return [];
            const date=Date.parse(String(row.envelope?.date||""));
            if(!Number.isFinite(date))return [];
            return [{accountId:id,address:login.user,validity,uid:row.uid,sender:(row.envelope?.from?.[0]?.name||address).slice(0,180),subject:(row.envelope?.subject||"(Sem assunto)").slice(0,240),date:new Date(date).toISOString(),unread:!row.flags?.has("\\Seen")}];
          });
        });}catch{return null;}
      }));
      return json({items:snapshots.flatMap(items=>items||[]).sort((a,b)=>Date.parse(b.date!)-Date.parse(a.date!)).slice(0,20),status:snapshots.some(items=>items===null)?"partial":"ready"});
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
  if (query.has("attachment")) {
    const index=attachmentIndex(query.get("attachment"));
    const account=accounts.get(query.get("account")||"");
    const validity=query.get("validity")||"";
    const uid=query.get("uid");
    if(!account)return json({error:"Esta caixa de e-mail não está conectada na sessão."},404);
    if(index===null||!/^\d{1,20}$/.test(validity)||!uid||!/^\d{1,10}$/.test(uid))return json({error:"Anexo inválido."},400);
    try {
      const mail=await withInbox(account.login,client=>detail(client,messageId(uid),validity));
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
  try {
    return await withInbox(auth,async client => {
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
        return json({connected:true, automatic, recipient:(mail.replyTo || mail.from)?.value[0]?.address || "", subject:mail.subject || "", text:(mail.text || "").slice(0,50000), from:mail.from?.text || "", attachments:mail.attachments.map(a=>a.filename || "Anexo"),attachmentList:webmailAttachmentList(mail.attachments)});
      }
      const before = query.get("before");
      if (before && query.get("validity") !== validity) throw new MailError("A caixa mudou. Atualize a lista.");
      const upper = Math.min(Number(client.mailbox.uidNext)-1, before ? messageId(before)-1 : 4294967295);
      const term = (query.get("q") || "").trim().slice(0,150);
      const ids = upper > 0 ? await client.search({uid:"1:"+upper, ...(query.get("unread")==="1"?{seen:false}:{}), ...(term?{or:[{from:term},{subject:term}]}:{})}, {uid:true}) : [];
      const ordered = (ids || []).sort((a,b)=>b-a);
      const selected = ordered.slice(0,25);
      const rows = selected.length ? await client.fetchAll(selected,{envelope:true, flags:true,uid:true},{uid:true}) : [];
      return json({connected:true, account:auth.user, accountId:account.id, accounts:available, marker:validity+":"+client.mailbox.uidNext, validity, more:ordered.length>25, messages:rows.sort((a,b)=>b.uid-a.uid).map(row=>({uid:row.uid,subject:row.envelope?.subject || "(Sem assunto)",from:row.envelope?.from?.map(a=>a.name ? a.name+" <"+a.address+">" : a.address).join(", ") || "",date:row.envelope?.date, unread:!row.flags?.has("\\Seen")}))});
    });
  } catch (e) {return json({error:e instanceof MailError ? e.message : "Falha ao consultar a Locaweb. Atualize ou reconecte a conta."},502);}
}

export async function POST(req: NextRequest) {
  const scope = chatAccess(req);
  if (!scope || req.headers.get("origin") !== req.nextUrl.origin) return json({error:"Acesso negado."},403);
  try {
    const body = await req.json();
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
      response.cookies.set(selected.name,"",{...options,maxAge:0});
      const legacy = readWebmailAccounts(req.cookies.getAll().filter((entry)=>entry.name===cookie),mailScope(scope),decryptTenantSecret);
      if (legacy.has(selected.id)) response.cookies.set(cookie,"",{...options,maxAge:0});
      return response;
    }
    if (body.action === "connect") {
      const user = String(body.user || "").trim(), pass = body.pass;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user) || user.length>254 || typeof pass !== "string" || !pass.length || pass.length>512) return json({error:"Confira o e-mail e a senha."},400);
      const id = webmailAccountId(mailScope(scope),user);
      if (!accounts.has(id) && accounts.size>=webmailLimit) return json({error:"Limite de quatro contas. Desconecte uma para adicionar outra."},409);
      await withInbox({user,pass}, async () => true);
      const name = cookie+"_"+id;
      const sealed = encryptTenantSecret(JSON.stringify({purpose:cookie,...mailScope(scope),user,pass,until:Date.now()+webmailSessionSeconds*1000}));
      const previous = accounts.get(id);
      const remember=body.remember===true;
      if(remember)await saveWebmailAccount(mailScope(scope),id,{user,pass});
      else if(previous?.name==="")await saveWebmailAccount(mailScope(scope),id,null);
      accounts.set(id,{id,name:remember?"":name,login:{user,pass}});
      const response = json({connected:true,accountId:id,accounts:accountList(accounts)});
      if(remember)response.cookies.set(name,"",{...options,maxAge:0});
      else response.cookies.set(name,sealed,{...options,maxAge:webmailSessionSeconds});
      if (previous?.name === cookie) response.cookies.set(cookie,"",{...options,maxAge:0});
      return response;
    }
    const auth = typeof body.account === "string" ? accounts.get(body.account)?.login : undefined;
    if (!auth || !scope.actor.canWrite) return json({error:"Reconecte a conta ou confira sua permissão de resposta."},403);
    if (body.action !== "reply" || typeof body.text !== "string" || !body.text.trim() || body.text.length>20000) return json({error:"Resposta inválida."},400);
    const mail = await withInbox(auth,client=>detail(client,messageId(body.uid),String(body.validity)));
    const address = (mail.replyTo || mail.from)?.value[0]?.address;
    if(body.timelinePhone!==undefined){
      const expected=typeof body.timelinePhone==="string"?await authorizedTimelineAddress(req,scope,body.timelinePhone):null;
      if(!expected||!verifiedEnvelope(mail.from?.value,expected)||!verifiedEnvelope((mail.replyTo||mail.from)?.value,expected))return json({error:"O destinatário não corresponde ao cadastro desta conversa."},403);
    }
    if (!address) return json({error:"Remetente sem endereço de resposta."},400);
    const smtp = nodemailer.createTransport({host, port:465, secure:true, auth, connectionTimeout:10000, socketTimeout:20000, disableFileAccess:true, disableUrlAccess:true});
    try {
      const result = await smtp.sendMail({from:auth.user,to:[{name:"",address}],subject:/^re:/i.test(mail.subject || "")?mail.subject:"Re: "+(mail.subject || ""),text:body.text.trim(),inReplyTo:mail.messageId,references:[...(Array.isArray(mail.references)?mail.references:mail.references?[mail.references]:[]),...(mail.messageId?[mail.messageId]:[])]});
      if (!result.accepted.length) throw new Error();
    } finally { smtp.close(); }
    return json({sent:true});
  } catch(e) { return json({error:e instanceof MailError ? e.message : "A Locaweb não confirmou a operação. Confira a conta antes de repetir."},502); }
}
