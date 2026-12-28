import test from "node:test";
import assert from "node:assert/strict";
import {directoryNameForChat,enrichDirectoryNames,displayChatContactName} from "../lib/chatdesk-directory-name.ts";
const chat={companyId:"office-a",phone:"5517999990000",name:"Perfil WhatsApp",messages:[]};
const customer={id:"C1",name:"Cliente Cadastrado",phone:"(17) 99999-0000",status:"Ativo"};
test("exact Brazilian phone resolves only one active customer in a company",()=>{
 assert.equal(directoryNameForChat(chat,"office-a",[customer]),"Cliente Cadastrado");
 assert.equal(directoryNameForChat(chat,"office-b",[customer]),undefined);
 assert.equal(directoryNameForChat({...chat,phone:"120363001234567@g.us"},"office-a",[customer]),undefined);
 assert.equal(directoryNameForChat({...chat,phone:"5517999990001"},"office-a",[customer]),undefined);
});
test("refuse duplicate phone, duplicate record ID and inactive customers",()=>{
 assert.equal(directoryNameForChat(chat,"office-a",[customer,{...customer,id:"C2",status:"Inativo"}]),undefined);
 assert.equal(directoryNameForChat(chat,"office-a",[customer,{...customer,phone:"11988880000"}]),undefined);
 assert.equal(directoryNameForChat(chat,"office-a",[{...customer,status:"Inativo"}]),undefined);
});
test("show directory label without changing profile name, identity or conversation",()=>{
 const [result]=enrichDirectoryNames([chat],"office-a",[customer]);
 assert.equal(displayChatContactName(result),"Cliente Cadastrado");
 assert.equal(result.name,"Perfil WhatsApp");
 assert.equal(result.phone,chat.phone);
 assert.deepEqual(result.messages,chat.messages);
 assert.equal(chat.directoryCustomerName,undefined);
 const [cleared]=enrichDirectoryNames([result],"office-a",[]);
 assert.equal(displayChatContactName(cleared),"Perfil WhatsApp");
});
test("matches telephone and WhatsApp but not two records with same telephone",()=>{
 assert.equal(directoryNameForChat(chat,"office-a",[{...customer,phone:"",whatsapp:"+55 (17) 99999-0000"}]),"Cliente Cadastrado");
 assert.equal(directoryNameForChat(chat,"office-a",[{...customer,whatsapp:"+55 (17) 99999-0000"},{...customer,id:"C2",phone:"",whatsapp:"17999990000"}]),undefined);
});
