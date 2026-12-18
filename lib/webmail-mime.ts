import nodemailer, {type SendMailOptions} from "nodemailer";

/** The display headers are distinct from the SMTP envelope. Never put blind
 * recipients into the MIME submitted to SMTP, even when using raw transport. */
export async function buildWebmailMime(message:SendMailOptions,{
  from,to,cc,bcc,privateDraft=false,
}:{from:string;to:string[];cc:string[];bcc:string[];privateDraft?:boolean}){
  const transport=nodemailer.createTransport({streamTransport:true,buffer:true,newline:"windows",disableFileAccess:true,disableUrlAccess:true});
  try {
    const {message:raw}=await transport.sendMail({...message,from,to,cc,bcc:privateDraft?bcc:undefined});
    if(!Buffer.isBuffer(raw))throw new Error("Não foi possível preparar a mensagem.");
    return {raw,envelope:{from,to:[...new Set([...to,...cc,...bcc])]}};
  } finally {transport.close();}
}
