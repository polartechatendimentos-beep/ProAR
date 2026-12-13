import test from "node:test";
import assert from "node:assert/strict";
import {pncpFileUrl,readPncpPdf} from "../lib/procurement/pncp-pdf.ts";
import {reviewNumber,reviewPrice,csvCell} from "../lib/procurement/item-pricing.ts";
const ref={cnpj:"53221701000117",year:2026,sequence:95,document:1};
test("PNCP download only accepts fixed public origin and numeric identifiers",async()=>{
 assert.equal(pncpFileUrl(ref),"https://pncp.gov.br/api/pncp/v1/orgaos/53221701000117/compras/2026/95/arquivos/1");
 assert.throws(()=>pncpFileUrl({...ref,cnpj:"https://example.com"}));
 assert.throws(()=>pncpFileUrl({...ref,document:0}));
 const valid=await readPncpPdf(ref,100,async(url,init)=>{assert.equal(init.redirect,"error");return new Response("%PDF-test");});
 assert.equal(valid.toString(),"%PDF-test");
 await assert.rejects(()=>readPncpPdf(ref,5,async()=>new Response("%PDF-test")));
 await assert.rejects(()=>readPncpPdf(ref,100,async()=>new Response("<html>error</html>")));
});
test("pricing requires human confirmation and flags loss or ceiling breach",()=>{
 const row={quantity:"10",cost:"120,00",price:"100,00",ceiling:"95,00",confirmed:true};
 assert.equal(reviewPrice({...row,confirmed:false}),null);
 assert.deepEqual(reviewPrice(row),{totalCost:1200,totalPrice:1000,margin:-20,aboveCeiling:true,negativeMargin:true});
 assert.equal(reviewPrice({...row,ceiling:""}).aboveCeiling,null);
 assert.equal(reviewNumber("1.234,56"),1234.56);
 assert.equal(csvCell("=1+1"),"\"'=1+1\"");
});
