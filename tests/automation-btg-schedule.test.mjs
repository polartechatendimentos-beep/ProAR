import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
assert.ok(!cfg.crons.some(({ path }) => path.startsWith("/api/cron/btg-pix")), "A homologação não deve registrar agendamento bancário automático.");
const route = readFileSync(new URL("../app/api/cron/btg-pix-sandbox/route.ts", import.meta.url), "utf8");
const masterGate = route.indexOf('if(process.env.PROAR_BTG_SANDBOX_ENABLED!=="true")return reply({status:"disabled"})');
assert.ok(masterGate > 0 && masterGate < route.indexOf("await refreshBtgCompanySession(company)"));
assert.ok(masterGate < route.indexOf("await btgCompanySession(company)"));
console.log("BTG sandbox: agendamento não registrado e flag principal obrigatória");

const qrRoute = readFileSync(new URL("../app/api/automation/btg-pix/qr/route.ts", import.meta.url), "utf8");
const qrGate = qrRoute.indexOf('if(process.env.PROAR_BTG_SANDBOX_ENABLED!=="true")return new NextResponse(null,{status:503');
assert.ok(qrGate >= 0, "Consulta QR precisa respeitar a desativação do sandbox.");
for (const operation of ["sessionFromRequest(request)", "await automationSql().query", "await fetch(url"]) {
  const position = qrRoute.indexOf(operation);
  assert.ok(position > qrGate, "A flag deve bloquear antes de: " + operation);
}
console.log("BTG QR: flag principal obrigatória antes de consulta ou tráfego externo");
