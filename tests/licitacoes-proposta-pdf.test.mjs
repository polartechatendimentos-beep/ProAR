import test from "node:test";
import assert from "node:assert/strict";
import {proposalPdf} from "../lib/procurement/proposal-pdf.ts";
const item={lot:"1",code:"01",description:"Manutenção preventiva e higienização de aparelhos de ar-condicionado.",unit:"UN",quantity:10,unitPrice:150,total:1500};
const base={company:"Empresa de Teste",cnpj:"12345678000199",agency:"Órgão de Teste",process:"PE 1/2026",object:"Climatização",scope:"Lote 1",discount:"0",validity:"60 dias",conditions:"Conforme edital",items:[item]};
test("commercial draft generates a valid paginated PDF",()=>{
 const doc=proposalPdf({...base,items:Array.from({length:100},(_,i)=>({...item,code:String(i+1),description:item.description.repeat(3)}))});
 assert.ok(doc.getNumberOfPages()>1);
 const bytes=Buffer.from(doc.output("arraybuffer"));
 assert.equal(bytes.subarray(0,5).toString(),"%PDF-");
});
test("commercial PDF rejects incomplete identifiers and inconsistent totals",()=>{
 assert.throws(()=>proposalPdf({...base,cnpj:"123"}));
 assert.throws(()=>proposalPdf({...base,items:[{...item,total:1499}]}));
 assert.throws(()=>proposalPdf({...base,items:[]}));
});
