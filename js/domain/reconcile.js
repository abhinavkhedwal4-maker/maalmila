export const keyOf=l=>l.itemId||l.rawName;
export function reconcileLine(o,r){
  const received=r?.received??null,damaged=r?.damaged??0;
  const missing=received==null?null:Math.max(0,o.qty-received);
  return {...o,received,damaged,missing,claimQty:received==null?null:missing+damaged};
}
export function reconcile(orderLines,receipt=[]){
  const by=new Map(receipt.map(r=>[keyOf(r),r]));
  const lines=orderLines.map(o=>reconcileLine(o,by.get(keyOf(o))));
  const status=lines.some(l=>l.received==null)?'Pending':lines.some(l=>l.claimQty>0)?'Partial':'Complete';
  return {lines,status};
}
// "baaki sab theek": every unmentioned line is received in full.
export function fillOk(orderLines,receipt=[]){
  const seen=new Set(receipt.map(keyOf));
  return [...receipt,...orderLines.filter(o=>!seen.has(keyOf(o)))
    .map(o=>({itemId:o.itemId,rawName:o.rawName,received:o.qty,damaged:0}))];
}
export const claimLines=lines=>lines.filter(l=>l.claimQty>0)
  .map(l=>({name:l.rawName,itemId:l.itemId,missing:l.missing,damaged:l.damaged}));