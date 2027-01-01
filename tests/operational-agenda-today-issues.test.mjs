import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {runInNewContext} from 'node:vm';
import * as mobileActions from '../lib/agenda-mobile-actions.ts';
import * as calendar from '../lib/agenda-calendar.ts';
import * as annualVisit from '../lib/private-maintenance-visit-display.ts';
import * as agendaTv from '../lib/agenda-tv.ts';
import * as insights from '../lib/agenda-insights.ts';
import * as workspace from '../lib/order-workspace-state.ts';
import * as usability from '../lib/daily-usability.ts';
import * as suggestions from '../lib/agenda-scheduling-suggestions.ts';
import * as teamPlanning from '../lib/agenda-team-planning.ts';
import * as competencies from '../lib/field-service-competencies.ts';
import * as visualStatus from '../lib/proar-visual-status.ts';
import * as commercial from '../lib/commercial-opportunities.ts';
import * as editHistory from '../lib/agenda-edit-history.ts';
import * as operationalLayout from '../lib/operational-layout.ts';

const require=createRequire(import.meta.url);
const ts=require('typescript');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const src=readFileSync(new URL('../components/OperationalAgenda.tsx',import.meta.url),'utf8');
const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,target:ts.ScriptTarget.ES2022}}).outputText;
const today='2026-11-27';
const modules={
 '../lib/private-maintenance-visit-display':annualVisit,
 '../lib/operational-layout':operationalLayout,
 '../lib/agenda-mobile-actions':mobileActions,
 '../lib/agenda-calendar':{...calendar,agendaToday:()=>today},
 '../lib/agenda-tv':agendaTv,
 '../lib/agenda-insights':insights,
 '../lib/order-workspace-state':workspace,
 '../lib/daily-usability':usability,
 '../lib/agenda-scheduling-suggestions':suggestions,
 '../lib/agenda-team-planning':teamPlanning,
 '../lib/field-service-competencies':competencies,
 './FieldManagementPanel':{FieldManagementPanel:()=>null},
 '@/components/BrazilianScheduleInput':{BrazilianScheduleInput:({kind,value,...rest})=>React.createElement('input',{'aria-label':rest['aria-label'],type:'text',lang:'pt-BR',readOnly:true,value:kind==='date'?value.split('-').reverse().join('/'):value})},
 '../lib/proar-visual-status':visualStatus,
 '../lib/commercial-opportunities':commercial,
 './OperationalAgenda.module.css':{__esModule:true,default:new Proxy({},{get:(_,key)=>String(key)})},
 '@/lib/agenda-edit-history':editHistory,
 './AgendaBatchScheduler':{AgendaBatchScheduler:()=>null},
 './QuickScheduleAssistant':{QuickScheduleAssistant:()=>null},
};
let narrow=false;
let simulateTv=false;let hookCall=0;
const mod={exports:{}};
runInNewContext(js,{exports:mod.exports,module:mod,require:name=>name==="react"?{...React,useSyncExternalStore:()=>narrow,useState:(initial)=>{const call=hookCall++;return React.useState(simulateTv&&call===12?true:simulateTv&&call===13?"Semana":initial);}}:modules[name]??require(name)});
const row=(id,changes={})=>({id,client:'Cliente teste',unit:'Unidade teste',service:'Instalação',address:'Rua teste',status:'Agendada',tone:'blue',date:today,time:'08:30',tech:'Técnico A',...changes});
const markup=(orders,editable=true,props={})=>{hookCall=0;return renderToStaticMarkup(React.createElement(mod.exports.OperationalAgenda,{companyId:'synthetic',orders,onCreate(){},onSelect(){},onScheduleUpdate:editable?async()=>true:undefined,...props}));};
const block=html=>html.match(/<section class="todayIssues"[\s\S]*?<\/section>/)?.[0]||'';

test('Agenda real destaca hoje, distingue as duas pendências e mantém os demais casos fora do bloco',()=>{
 const html=block(markup([
  row('OS-SEM-TECNICO',{tech:' Sem técnico '}),
  row('OS-SEM-HORARIO',{time:'25:00'}),
  row('OS-AMBAS',{tech:'Não informada',time:''}),
  row('OS-MAIS',{tech:'',time:''}),
  row('OS-OK'),
  row('OS-OK-ID',{tech:'',employeeId:'assigned'}),
  row('OS-ENCERRADA',{tech:'',status:'Finalizada'}),
  row('OS-AMANHA',{date:'2026-11-28',tech:''}),
  row('OS-SEM-DATA',{date:'',tech:''}),
 ]));
 assert.match(html,/Corrigir programação de hoje <b>4<\/b>/);
 assert.match(html,/08:30 • Sem técnico/);
 assert.match(html,/>Sem horário<\/span>/);
 assert.match(html,/>Sem técnico e sem horário<\/span>/);
 assert.match(html,/Corrigir programação de OS-SEM-TECNICO/);
 assert.match(html,/<details><summary>Ver mais 1 pendência de hoje<\/summary>/);
 assert.doesNotMatch(html,/OS-OK|OS-ENCERRADA|OS-AMANHA|OS-SEM-DATA/);
});
test('Agenda não mostra ação de edição sem callback e não cria bloco vazio ou de outra empresa',()=>{
 const html=block(markup([row('OS-ABRIR',{time:''})],false));
 assert.match(html,/aria-label="Abrir OS-ABRIR">Abrir OS/);
 assert.doesNotMatch(html,/Corrigir programação de OS-ABRIR/);
 assert.equal(block(markup([row('OS-OK')])), '');
 assert.equal(block(markup([row('OS-OUTRA',{companyId:'other',time:''})])), '');
});

test('mobile Agenda renders day list before its collapsed overview, with filter controls inside a drawer',()=>{
 narrow=true;
 try{
  const html=markup([row('OS-GOOD',{customerId:'C1',address:'Rua Brasil, 22 - Mirassol'}),row('OS-MISSING',{address:'Unidade principal'})],true,{canContact:true,customers:[{id:'C1',name:'Cliente teste',phone:'(17) 99123-4567'}]});
  assert.match(html,/<dialog[^>]+aria-label="Filtros da Agenda"[\s\S]*aria-label="Buscar na agenda"[\s\S]*Ver atendimentos/);
  assert.ok(html.indexOf('class="list"')<html.indexOf('Resumo da Agenda'));
  assert.match(html,/href="\/mobile\?os=OS-GOOD"/);
  assert.match(html,/https:\/\/www.google.com\/maps\/dir\/\?api=1&amp;destination=Rua%20Brasil/);
  assert.match(html,/https:\/\/wa.me\/5517991234567/);
  assert.equal((html.match(/www.google.com\/maps\/dir\//g)||[]).length,1);
  assert.match(html,/Completar endereço/);
  const locked=markup([row('OS-GOOD',{customerId:'C1'})],false,{customers:[{id:'C1',phone:'(17) 99123-4567'}]});
  assert.doesNotMatch(locked,/wa.me|href="\/mobile\?os=/);
  assert.match(locked,/Ver endereço/);
 }finally{narrow=false;}
});
test('Agenda quick-action helper rejects placeholders, ambiguous street numbers, invalid phones and non-authorized field IDs',()=>{
 for(const address of ['Unidade principal','Rua Sete','Rua 7 de Setembro','Rua Sem Nome, s/n','Rua Sem Nome, CEP 15130-000'])assert.equal(mobileActions.agendaRouteUrl(address),null,address);
 assert.match(mobileActions.agendaRouteUrl('Rua Geraldo Ribeiro de Andrade 171'),/171$/);
 assert.equal(mobileActions.agendaWhatsAppUrl('123'),null);
 const href=mobileActions.agendaFieldUrl('#OS-123');
 assert.equal(mobileActions.authorizedAgendaFieldOrder(href.split('?')[1],[{id:'#OS-123'}],true),'#OS-123');
 assert.equal(mobileActions.authorizedAgendaFieldOrder(href.split('?')[1],[{id:'#OS-123'}],false),null);
 assert.equal(mobileActions.authorizedAgendaFieldOrder(href.split('?')[1],[{id:'#OS-456'}],true),null);
});

test('Agenda põe cliente e serviço antes da unidade e separa o tipo da situação',()=>{
 const html=markup([row('OS-IDENTIDADE',{customerId:'C1',client:'Nome antigo',unit:'Prefeitura / escola',room:'Sala 4',service:'Higienização completa',status:'Agendada'})],false,{customers:[{id:'C1',name:'CLIENTE ATUAL'}]});
 const content=html.match(/data-agenda-service="cleaning"[\s\S]*?<\/button>/)?.[0]||'';
 assert.match(content, /data-agenda-service="cleaning" data-proar-tone="emerald"/);
 assert.match(content, /eventClient">CLIENTE ATUAL<\/strong><span class="eventService">Higienização completa<\/span><small class="eventContext">Prefeitura \/ escola • Sala 4<\/small>/);
 assert.match(content, /eventStatus statusScheduled" data-proar-tone="cyan"/);
 assert.match(html,/aria-current="date"/);
});
test('Agenda no computador mostra filtros, indicadores recolhidos e logo depois o calendário',()=>{
 const html=markup([row('OS-HOJE'),row('OS-SEM-TEC',{tech:''}),row('OS-SEM-HORA',{time:''})]);
 const filtersAt=html.indexOf('aria-label="Buscar na agenda"');
 const panelAt=html.indexOf('<details class="management">');
 const calendarAt=html.indexOf('class="calendarScroll"');
 assert.ok(filtersAt>0&&filtersAt<panelAt&&panelAt<calendarAt,'ordem: filtros, indicadores, calendário');
 assert.doesNotMatch(html.slice(0,panelAt),/class="stats"|class="todayIssues"|Programação pendente/);
 const summary=html.slice(panelAt).match(/<summary>[\s\S]*?<\/summary>/)?.[0]||'';
 assert.match(summary,/Hoje <b>3<\/b>/);
 assert.match(summary,/Sem técnico <b>1<\/b>/);
 assert.match(summary,/Corrigir hoje <b>2<\/b>/);
 assert.match(html,/role="group" aria-label="Ações da Agenda"/);
 assert.match(html,/class="timeChip"><svg[\s\S]*?<\/svg>08:30/);
 assert.match(html,/class="timeChip timeMissing">/);
});

test('Agenda sem dependência de preferência antiga mantém o calendário e os controles acessíveis',()=>{
 const html=markup([row('OS-1'),row('OS-2',{tech:'',time:''})]);
 assert.match(html,/<details class="management"><summary>/);
 assert.match(html,/Exibidas <b>2<\/b>/);
 assert.match(html,/class="managementShow">Mostrar/);
 assert.match(html,/class="managementHide">Recolher/);
 assert.doesNotMatch(src,/proar\.agenda\.indicadores|setIndicatorsOpen/);
 assert.match(html,/aria-label="Data de referência"/);
 assert.match(html,/aria-label="Técnico"/);
 assert.match(html,/aria-label="Situação"/);
});

test('Agenda oferece o Modo TV no computador e não no celular',()=>{
 assert.match(markup([row('OS-TV')]),/Modo TV<\/span>/);
 narrow=true;
 try{assert.doesNotMatch(markup([row('OS-TV')]),/Modo TV/);}finally{narrow=false;}
});

test('Modo TV semanal renderiza cliente, técnico, status e horário sem endereço ou cadastro de ações',()=>{
 simulateTv=true;
 try{
  const html=markup([row('OS-TV',{service:'Higienização, Rua Oculta 100',address:'Rua Oculta 100',tech:'Kaio'}),row('OS-TV-FUTURA',{date:'2026-11-28',client:'Cliente da semana',tech:'Kaio',status:'Faturada'}),row('OS-CANCELADA',{status:'Cancelada',client:'Cliente cancelado'})]);
  assert.match(html,/Agenda em Modo TV/);
  assert.match(html,/AGENDA DA SEMANA/);
  assert.match(html,/\bCLIENTE DA SEMANA\b/);
  assert.match(html,/\bCLIENTE TESTE\b/);
  assert.doesNotMatch(html,/Cliente (?:da semana|teste)/);
  assert.match(html,/Kaio/);
  assert.match(html,/Higienização/);
  assert.match(html,/1 concluído\(s\)/);
  assert.match(html,/Atualização não confirmada/);
  assert.doesNotMatch(html,/Rua Oculta|CLIENTE CANCELADO|Cliente cancelado|Agendar serviço/);
 }finally{simulateTv=false;}
});
