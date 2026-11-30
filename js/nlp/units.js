const BASE={kg:['g',1000],g:['g',1],l:['ml',1000],ml:['ml',1],dozen:['pcs',12],pcs:['pcs',1]};
const LATIN={kg:'kg',kgs:'kg',kilo:'kg',kilogram:'kg',g:'g',gm:'g',gram:'g',grams:'g',l:'l',ltr:'l',litre:'l',liter:'l',ml:'ml',dozen:'dozen',pcs:'pcs',pc:'pcs',piece:'pcs',pieces:'pcs',packet:'packet',packets:'packet',pkt:'packet',box:'box',bag:'bag',bori:'bag',dabba:'box'};
export function parseUnit(w,lex){
  if(!w)return null;
  if(Object.hasOwn(lex.units,w))return lex.units[w];
  return Object.hasOwn(LATIN,w)?LATIN[w]:null;
}
export function toBase({qty,unit}){const b=BASE[unit];return b?{qty:qty*b[1],unit:b[0]}:{qty,unit}}
export function convert(qty,from,to){
  if(from===to)return qty;
  const a=toBase({qty,unit:from}),b=toBase({qty:1,unit:to});
  return a.unit===b.unit?a.qty/b.qty:null;   // null = incompatible units
}
export const formatQty=(qty,unit)=>`${+qty.toFixed(3)} ${unit||''}`.trim();