import test from 'node:test';
import assert from 'node:assert/strict';
import { hasPermission } from '../lib/permissions.ts';
import { applyManualFieldStatus,manualFieldStatusChoices } from '../lib/mobile-manual-status.ts';

test('troca manual de status requer permissão explícita na matriz de OS',()=>{
 const s={role:'Gerência',permissions:['Ordens de Serviço','os.editar']};
 assert.equal(hasPermission(s,'os.status.alterar'),false);
 assert.equal(hasPermission({...s,permissions:[...s.permissions,'Ordens de serviço:Alterar status']},'os.status.alterar'),true);
 assert.equal(hasPermission({...s,role:'Administrador'},'os.status.alterar'),true);
});
test('status manual não faz check-in, não conclui nem reabre e não ignora pausa',()=>{
 const clean={id:'OS-1',status:'Agendada',fieldVersion:2,date:'2026-12-03',time:'15:00'};
 const cmd=status=>({status,reason:'Cliente pediu retorno',requestId:'id-exemplo-1'});
 assert.throws(()=>applyManualFieldStatus(clean,cmd('Aguardando retorno'),false,'gestor','now'),{status:403});
 for(const forbidden of ['Em andamento','Concluída','Cancelada','Faturada','Aguardando retorno ']) {
  assert.throws(()=>applyManualFieldStatus(clean,cmd(forbidden),true,'gestor','now'),{status:409});
 }
 for (const current of ['Cancelada','Concluída','Faturada','Serviço concluído','Aguardando assinatura']) {
  assert.deepEqual(manualFieldStatusChoices({...clean,status:current}),[]);
 }
 assert.deepEqual(manualFieldStatusChoices({...clean,fieldAttendancePaused:true}),[]);
 const changed=applyManualFieldStatus(clean,cmd('Aguardando retorno'),true,'gestor','now');
 assert.equal(changed.fieldVersion,3);
 assert.equal(changed.date,clean.date);
 assert.equal(changed.time,clean.time);
 assert.equal(changed.checkInAt,undefined);
 assert.equal(changed.checkOutAt,undefined);
 assert.equal(changed.fieldEvents[0].createdBy,'gestor');
 assert.match(changed.fieldEvents[0].note,/Agendada → Aguardando retorno.*Cliente pediu retorno/);
 assert.throws(()=>applyManualFieldStatus(clean,{...cmd('Aguardando retorno'),reason:' '},true,'gestor','now'));
 assert.ok(manualFieldStatusChoices({...changed,checkInAt:'check-in confirmado'}).includes('Em andamento'));
});
