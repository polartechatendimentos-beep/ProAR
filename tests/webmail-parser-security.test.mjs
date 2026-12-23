import test from 'node:test';
import assert from 'node:assert/strict';
import { simpleParser } from 'mailparser';
import { buildWebmailMime } from '../lib/webmail-mime.ts';
const addr={from:'fixture@example.invalid',to:['client@example.invalid'],cc:[],bcc:[]};
const parserOptions={skipImageLinks:true,skipTextToHtml:true};

test('webmail dependency upgrade preserves HTML-only messages and text fallback', async()=>{
 const raw=Buffer.from(['From: fixture@example.invalid','To: client@example.invalid','Subject: =?UTF-8?B?T3LDp2FtZW50bw==?=','MIME-Version: 1.0','Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: 8bit','','<html><body><p>Olá, cliente!</p><p>Serviço &amp; instalação.</p><a href="https://example.invalid/ordem">Ordem</a><img src="cid:logo" alt="Logo"></body></html>'].join('\r\n'));
 const mail=await simpleParser(raw,parserOptions);
 assert.equal(mail.subject,'Orçamento');
 assert.match(mail.text,/Olá, cliente!/);
 assert.match(mail.text,/Serviço & instalação/);
 assert.match(mail.text,/Ordem/);
 assert.match(mail.html,/cid:logo/);
});

test('webmail dependency upgrade preserves plain text, signatures and binary attachments', async()=>{
 const payload=Buffer.from([0,1,2,127,128,255]);
 const {raw}=await buildWebmailMime({subject:'Manutenção',text:'Concluído.\n-- \nPolarTech',inReplyTo:'<thread@example.invalid>',attachments:[{filename:'relatório.bin',content:payload}]},addr);
 const mail=await simpleParser(raw,parserOptions);
 assert.equal(mail.subject,'Manutenção');
 assert.match(mail.text,/Concluído/);
 assert.match(mail.text,/PolarTech/);
 assert.equal(mail.inReplyTo,'<thread@example.invalid>');
 assert.equal(mail.attachments[0].filename,'relatório.bin');
 assert.deepEqual(mail.attachments[0].content,payload);
});
