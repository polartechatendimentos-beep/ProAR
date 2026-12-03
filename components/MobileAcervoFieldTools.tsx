'use client';

import {useState} from 'react';
import {componentReferences,decodeAcervoLeds,ledManual} from '@/lib/mobile-acervo-field';
import styles from './ProARFieldMobile.module.css';

const counts=Array.from({length:12},(_,i)=>i+1);
export function AcervoLedDecoder({initialModel='',saved,onFavorite}:{initialModel?:string;saved:boolean;onFavorite:()=>void}){
 const [model,setModel]=useState(initialModel);
 const [operation,setOperation]=useState('');
 const [timer,setTimer]=useState('');
 const [economy,setEconomy]=useState('');
 const [submitted,setSubmitted]=useState(false);
 const decoded=submitted?decodeAcervoLeds(model,operation,timer,economy):null;
 function sequence(label:string,value:string,set:(v:string)=>void){
  return <label className={styles.formLabel}>{label}<select value={value} onChange={e=>{set(e.target.value);setSubmitted(false)}}><option value="">Selecione</option><option value="off">Apagado</option><option value="continuous">Pisca sem pausa</option>{counts.map(n=><option key={n} value={n}>{n} {n===1?'piscada':'piscadas'} e pausa</option>)}</select></label>;
 }
 return <article className={styles.detailCard}>
  <h2>Decodificador de piscadas</h2>
  <p>Confira a etiqueta e observe um ciclo completo de cada luz. Quatro piscadas sem identificar o LED e o modelo não bastam para indicar um código.</p>
  <label className={styles.formLabel}>Marca e modelo da etiqueta<select value={model} onChange={e=>{setModel(e.target.value);setOperation('');setTimer('');setEconomy('');setSubmitted(false)}}><option value="">Selecione um modelo documentado</option><option value={ledManual.model}>{ledManual.brand} · {ledManual.model}</option><option value="other">Outro modelo</option></select></label>
  {model==='other'&&<p role="status">Este modelo ainda não tem padrão de LEDs cadastrado. Consulte o manual específico, sem reaproveitar a leitura de outro aparelho.</p>}
  {model===ledManual.model&&<>
   <p>{ledManual.market}. Confirme a aplicabilidade do manual antes de usar a referência.</p>
   <form onSubmit={e=>{e.preventDefault();setSubmitted(true)}}>
    {sequence('Operation · verde',operation,setOperation)}
    {sequence('Timer · laranja',timer,setTimer)}
    {sequence('Economy · verde',economy,setEconomy)}
    <button type="submit" className={styles.primaryAction} disabled={!operation||!timer||!economy}>Consultar sequência</button>
   </form>
   <div aria-live="polite">{submitted&&(decoded?
    <div className={styles.libraryAnswer}><h3>{decoded.code} · {ledManual.model}</h3><p><strong>O que significa:</strong> {decoded.meaning}</p><p>A sequência indica onde investigar, não confirma a causa nem a peça a trocar.</p></div>:
    <p role="status">Nenhuma correspondência validada para esta combinação. Reveja os três LEDs e compare com o manual.</p>)}</div>
   <p><a href={ledManual.url} target="_blank" rel="noopener noreferrer">Manual oficial Fujitsu · tabela de LEDs ↗</a></p>
   <button type="button" className={styles.secondaryAction} aria-pressed={saved} onClick={onFavorite}>{saved?'★ Modelo favorito':'☆ Favoritar modelo'}</button>
  </>}
 </article>;
}

export function AcervoComponentReferences(){
 const [reference,setReference]=useState('');
 const entry=componentReferences.find(item=>item.id===reference);
 return <article className={styles.detailCard}>
  <h2>Referências de componentes</h2>
  <p>Consulta para equipe técnica. Selecione o manual da linha e confira o modelo e a identificação do sensor. NTCs não são intercambiáveis só pelo valor nominal.</p>
  <label className={styles.formLabel}>Fabricante, linha e componente<select value={reference} onChange={e=>setReference(e.target.value)}><option value="">Selecione uma referência documentada</option>{componentReferences.map(row=><option value={row.id} key={row.id}>{row.brand} · {row.family} · {row.component}</option>)}</select></label>
  {entry&&<div className={styles.libraryAnswer}><h3>{entry.component}</h3><p>{entry.brand} · {entry.family}</p><p><a href={entry.source} target="_blank" rel="noopener noreferrer">{entry.kind==='sensor'?'Abrir tabela oficial de resistência':'Abrir esquema oficial; confira o modelo na página'} · p. {entry.page} do PDF ↗</a></p></div>}
  <p className={styles.warning}>Sem tabela ou pinagem validada para o modelo e a revisão da placa? Consulte o fabricante. Não use valores genéricos nem energize componentes para testar por tentativa.</p>
 </article>;
}
