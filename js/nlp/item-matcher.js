import {tokenize} from './normalize.js';
export function buildIndex(items){
  const map=new Map();let max=1;
  for(const it of items)for(const names of Object.values(it.names||{}))for(const n of names){
    const t=tokenize(n);if(!t.length)continue;
    max=Math.max(max,t.length);map.set(t.join(' '),it.id);
  }
  return {map,max,items};
}
function lev(a,b){
  const d=[...Array(b.length+1).keys()];
  for(let i=1;i<=a.length;i++){
    let p=d[0];d[0]=i;
    for(let j=1;j<=b.length;j++){const t=d[j];d[j]=Math.min(d[j]+1,d[j-1]+1,p+(a[i-1]===b[j-1]?0:1));p=t}
  }
  return d[b.length];
}
// Longest exact match first; then a one-typo fuzzy match for words of 5+ letters.
export function matchAt(t,i,idx){
  for(let n=Math.min(idx.max,t.length-i);n>=1;n--){
    const id=idx.map.get(t.slice(i,i+n).join(' '));
    if(id)return {itemId:id,start:i,end:i+n,fuzzy:false};
  }
  const w=t[i];
  if(w&&w.length>=5&&/^\p{L}+$/u.test(w))for(const [k,id] of idx.map)
    if(!k.includes(' ')&&Math.abs(k.length-w.length)<=1&&lev(k,w)<=1)return {itemId:id,start:i,end:i+1,fuzzy:true};
  return null;
}