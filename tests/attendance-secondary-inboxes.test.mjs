import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const groups=readFileSync("app/atendimento/GroupInbox.tsx","utf8"),page=readFileSync("app/atendimento/page.tsx","utf8"),mail=readFileSync("app/atendimento/Webmail.tsx","utf8"),css=readFileSync("app/atendimento/webmail.module.css","utf8");
test("group preview derives only from explicitly consulted history, keyed by the confirmed number",()=>{
 assert.match(groups,/setPreviews\(previous=>\(\{\.\.\.previous,\[selected\]/);
 assert.match(groups,/Abra para consultar o histórico/);
 assert.match(groups,/Somente leitura/);
 assert.doesNotMatch(groups,/method:\s*["']POST/);
 assert.match(page,/key=\{companyId\+":"\+groupChannel\+":"\+groupAccount.accountNumber\}/);
});
test("mail keeps its inbox visible without a selected message and refresh remains explicit",()=>{
 assert.match(css,/columns\[data-reading=false\] \.inbox\{display:block!important\}/);
 assert.match(mail,/aria-label="Atualizar e-mails e contas"/);
 assert.match(mail,/aria-label="Remetente ou assunto"/);
 assert.match(mail,/name="remember" type="checkbox"/);
});
