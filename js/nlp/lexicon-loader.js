import {normalizeWord} from './normalize.js';
export const LANGS=['hi','en','kn','te','ta','mr','bn','gu'];
export const LOCALES={hi:'hi-IN',en:'en-IN',kn:'kn-IN',te:'te-IN',ta:'ta-IN',mr:'mr-IN',bn:'bn-IN',gu:'gu-IN'};
const nk=o=>Object.fromEntries(Object.entries(o||{}).map(([k,v])=>[normalizeWord(k),v]));
const nl=a=>(a||[]).map(normalizeWord);
export function buildLexicon(files){
  const lex={langs:[],numbers:{},multipliers:{},fractions:{},units:{},currency:[],per:[],stop:[],verbs:{}};
  for(const d of files){
    lex.langs.push(d.lang);
    for(const m of ['numbers','multipliers','fractions','units'])Object.assign(lex[m],nk(d[m]));
    for(const l of ['currency','per','stop'])lex[l]=[...new Set([...lex[l],...nl(d[l])])];
    for(const [v,a] of Object.entries(d.verbs||{}))lex.verbs[v]=[...new Set([...(lex.verbs[v]||[]),...nl(a)])];
  }
  return lex;
}
let cache=null;
export async function loadLexicon(langs=LANGS,base='/lexicon/'){
  const key=langs.join();
  if(cache?.key===key)return cache.lex;
  const files=[];
  for(const l of langs){
    try{const r=await fetch(`${base}${l}.json`);if(!r.ok)throw new Error(r.status);files.push(await r.json())}
    catch(e){console.warn('lexicon missing:',l,e.message)}
  }
  cache={key,lex:buildLexicon(files)};
  return cache.lex;
}
export async function loadItems(base='/lexicon/'){return (await fetch(base+'items.json')).json()}