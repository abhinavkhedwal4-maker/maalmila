import { bootPage } from './shared.js';
import { parseAck } from './nlp/parse-ack.js';
import { mount as mountMic } from './ui/mic-button.js';
import { mount as mountSupplier } from './ui/supplier-view.js';
import { mount as mountConfirm } from './ui/confirm-sheet.js';
import { escapeHtml } from './domain/invoice-render.js';

const ctx = await bootPage('supplier');
const { store, recognizer, speaker, toast } = ctx;

let pendingAck = null;

mountMic(document.getElementById('mic-mount'), store, {
  recognizer,
  speaker,
  placeholder: 'e.g. "haan manzoor hai" ya "nahi galat hai"',
  examples: ['haan manzoor hai', 'nahi galat hai dispute'],
  async onTranscript(text) {
    const claims = store.get().claims || [];
    const target = claims.find(c => c.status === 'Sent') || claims[0];
    if (!target) {
      toast('Koi pending claim nahi hai', 'warn');
      return;
    }
    const lex = await ctx.resolveLex(text);
    const status = parseAck(text, { lex });
    if (!status) {
      toast('Accept ya Dispute samajh nahi aaya — button ya clear bolein', 'warn');
      return;
    }
    pendingAck = { claimId: target.id, status, supplier: target.supplier };
    speaker.speak(`${target.id} ko ${status} mark karein?`, store.get().lang === 'en' ? 'en' : 'hi');
    store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
  }
});

mountConfirm(document.getElementById('confirm-mount'), store, {
  ...ctx,
  getSheet() {
    if (!pendingAck) return null;
    return {
      title: `Confirm Supplier Reply: ${pendingAck.claimId} → ${pendingAck.status}`,
      bodyHtml: `<p>Supplier <strong>${escapeHtml(pendingAck.supplier)}</strong> ka status <strong>${escapeHtml(pendingAck.status)}</strong> save karein?</p>`,
      confirmLabel: `Save ${pendingAck.status}`,
      readBackText: `${pendingAck.claimId} ko ${pendingAck.status} save karein?`,
      onConfirm() {
        store.dispatch({ type: 'CLAIM_ACK', payload: { claimId: pendingAck.claimId, status: pendingAck.status } });
        toast(`${pendingAck.claimId} marked ${pendingAck.status}`, 'success');
        pendingAck = null;
      },
      onCancel() {
        pendingAck = null;
        store.dispatch({ type: 'LANG_SET', payload: store.get().lang });
      }
    };
  }
});

mountSupplier(document.getElementById('supplier-mount'), store, {
  ...ctx,
  onAck(id, status) {
    toast(`${id} marked ${status}`, status === 'Accepted' ? 'success' : 'warn');
  }
});
