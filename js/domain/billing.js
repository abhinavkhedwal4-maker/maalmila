import {convert} from '../nlp/units.js';
export const formatINR=p=>p==null?'—':new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);
// All money is integer paise. Returns null when no price is known (never guesses).
export function priceLine(line,items){
  if(line.lineTotalPaise!=null)return line.lineTotalPaise;
  const it=items.find(i=>i.id===line.itemId);
  let rate=line.unitPricePaise,per=line.unit;
  if(rate==null){
    if(it?.defaultPricePaise==null)return null;
    rate=it.defaultPricePaise;per=it.defaultUnit;
  }
  const q=convert(line.qty,line.unit||per,per);
  return q==null?null:Math.round(rate*q);
}
export function buildBill(lines,items,{gstPercent=0}={}){
  const out=lines.map(l=>({...l,totalPaise:priceLine(l,items)}));
  const missing=out.flatMap((l,i)=>l.totalPaise==null?[i]:[]);
  const subtotalPaise=out.reduce((s,l)=>s+(l.totalPaise||0),0);
  const gstPaise=Math.round(subtotalPaise*gstPercent/100);
  return {lines:out,subtotalPaise,gstPaise,totalPaise:subtotalPaise+gstPaise,complete:!missing.length,missing};
}