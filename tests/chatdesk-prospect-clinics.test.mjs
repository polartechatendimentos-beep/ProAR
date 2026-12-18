import { test } from "node:test";
import assert from "node:assert/strict";
import {clinicCampaignEnabled,clinicCampaignName,clinicCampaignDraft,clinicCampaignCity,clinicCampaignRadius,clinicSegments,clinicCampaignService} from "../lib/chatdesk-prospect-clinics.ts";
import { prospectSegments } from "../lib/chatdesk-prospect.ts";
import { sdrServices } from "../lib/chatdesk-prospect-sdr.ts";

test("presets de clínicas são distintos e compatíveis com o radar e o serviço do ProAR",()=>{
 assert.equal(new Set(clinicSegments.map(clinicCampaignName)).size,2);
 assert.ok(clinicSegments.every(segment=>prospectSegments.some(s=>s.label===segment)));
 assert.ok(sdrServices.includes(clinicCampaignService));
 assert.equal(clinicCampaignCity,"Mirassol - SP");
 assert.equal(clinicCampaignRadius,25);
});
test("rascunho PolarTech fica restrito à empresa dona e cabe no campo da campanha",()=>{
 assert.equal(clinicCampaignEnabled("polartech-principal"),true);
 for(const other of ["","outra-empresa","polartech-principal-copy","main"]) assert.equal(clinicCampaignEnabled(other),false);
 assert.ok(clinicCampaignDraft.length<3000);
 assert.match(clinicCampaignDraft,/PMOC/);
 assert.match(clinicCampaignDraft,/\(17\) 2122-2806/);
 assert.match(clinicCampaignDraft,/proposta personalizada/);
});
