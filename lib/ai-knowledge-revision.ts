export const knowledgeChangedMessage="Outra pessoa alterou esta base. Atualize a lista antes de tentar novamente.";

export function entryMatchesRevision(entry:{revision?:number},expected:unknown){
 return typeof expected==="number"&&Number.isSafeInteger(expected)&&expected>=0&&(entry.revision??0)===expected;
}

const normalized=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").replace(/\s+/g," ").trim();
const words=(value:string)=>normalized(value).match(/[a-z0-9]{3,}/g)??[];
const stop=new Set(["para","com","uma","que","qual","como","por","das","dos","pelo","pela","meu","minha","seu","sua","estou","esta","esse","essa","cliente","resposta"]);

export function relatedKnowledge<T extends {question:string;answer:string;topic:string}>(entries:readonly T[],question:string,topic:string){
 const query=[...new Set(words(question).filter(word=>!stop.has(word)))];
 if(!query.length)return [];
 const seen=new Set<string>();
 return entries.map(entry=>{
  const q=new Set(words(entry.question)),a=new Set(words(entry.answer));
  const relevance=query.reduce((sum,word)=>sum+(q.has(word)?3:a.has(word)?1:0),0);
  return {entry,relevance,score:relevance+(normalized(topic)===normalized(entry.topic)?0.25:0)};
 }).filter(row=>row.relevance>0).sort((a,b)=>b.score-a.score).flatMap(({entry})=>{
  const key=normalized(entry.answer);
  if(seen.has(key))return [];
  seen.add(key);
  return [entry];
 }).slice(0,5);
}

export function searchTrainingEntries<T extends {question:string;answer:string;topic:string}>(entries:readonly T[],search:string){
 const terms=normalized(search).split(" ").filter(Boolean);
 return entries.filter(entry=>terms.every(term=>normalized([entry.topic,entry.question,entry.answer].join(" ")).includes(term)));
}
