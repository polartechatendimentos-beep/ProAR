import test from "node:test";
import assert from "node:assert/strict";
import {dossierIds,dossierManifest} from "../lib/procurement/dossier-manifest.ts";
import {dossierZip} from "../lib/procurement/dossier-zip.ts";
const doc={id:"doc1",name:"Certidão / ../ Federal",companyId:"empresa1",tenderId:"",uploaded:true,review:"approved",validUntil:"2027-01-01",noExpiry:false,mime:"application/pdf",size:5,sha256:"a".repeat(64),_revision:2};
test("manifest deduplicates linked documents and excludes other companies or expired evidence",()=>{
 const ids=dossierIds([{documentId:"doc1",description:"Certidão",category:"CND Federal"}],["doc1"]);
 assert.deepEqual(ids,["doc1"]);
 const manifest=dossierManifest(ids,[doc],"empresa1","edital1","2026-12-12");
 assert.equal(manifest.total,5);
 assert.match(manifest.files[0].filename,/^001-[a-zA-Z0-9_-]+\.pdf$/);
 assert.throws(()=>dossierManifest(ids,[{...doc,companyId:"empresa2"}],"empresa1","edital1","2026-12-12"));
 assert.throws(()=>dossierManifest(ids,[{...doc,validUntil:"2026-12-01"}],"empresa1","edital1","2026-12-12"));
 assert.throws(()=>dossierManifest(ids,[{...doc,tenderId:"outro"}],"empresa1","edital1","2026-12-12"));
 assert.throws(()=>dossierManifest(ids,[{...doc,review:"received"}],"empresa1","edital1","2026-12-12"));
 assert.throws(()=>dossierIds([{documentId:"",description:"Pendente",category:"Outros"}]));
});
test("ZIP preserves original bytes and rejects unsafe names",()=>{
 const bytes=new TextEncoder().encode("%PDF-");
 const zip=Buffer.from(dossierZip([["001-certidao.pdf",bytes]]));
 assert.equal(zip.readUInt32LE(0),0x04034b50);
 const length=zip.readUInt16LE(26);
 assert.equal(zip.subarray(30,30+length).toString(),"001-certidao.pdf");
 assert.deepEqual(zip.subarray(30+length,30+length+5),Buffer.from(bytes));
 assert.equal(zip.readUInt32LE(zip.length-22),0x06054b50);
 assert.throws(()=>dossierZip([["../certidao.pdf",bytes]]));
 assert.throws(()=>dossierZip([["001-certidao.pdf",bytes],["001-certidao.pdf",bytes]]));
});
