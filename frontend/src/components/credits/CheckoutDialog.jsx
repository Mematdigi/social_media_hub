// components/credits/CheckoutDialog.jsx
// Step 1 of every purchase: confirm billing details (they go on the GST invoice)
// and see the exact price, GST split and total. Step 2 opens Razorpay.
// After payment, <PaymentReceipt> shows the invoice that was just generated.
import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Download, Eye, FileText, Image as ImageIcon, Loader2, Lock, MapPin, Receipt, ShieldCheck, Video, X } from 'lucide-react';
import { invoicesAPI, paymentsAPI } from '../../services/api';
import { downloadInvoice, invoiceError, viewInvoice } from '../../utils/invoiceFiles';
import { INDIAN_STATES } from '../../utils/indianStates';
import { cn } from '../../lib/utils';

const inputCls = 'w-full min-w-0 h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15';
const rs = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const errText = (e, f) => e?.response?.data?.detail || e?.message || f;

const Field = ({ label, className, children }) => (
  <label className={cn('block', className)}>
    <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
    {children}
  </label>
);

const Modal = ({ label, onClose, children, wide }) => {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label}
        className={cn('relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-white shadow-2xl outline-none sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-md')}>
        {onClose && (
          <button type="button" onClick={onClose} aria-label="Close" className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-xl text-slate-500 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
};

const CreditsLine = ({ credits = {} }) => (
  <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
    {Number(credits.post) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-indigo-700"><FileText className="h-3.5 w-3.5" />{credits.post} post</span>}
    {Number(credits.image) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-pink-700"><ImageIcon className="h-3.5 w-3.5" />{credits.image} image</span>}
    {Number(credits.video) > 0 && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-amber-800"><Video className="h-3.5 w-3.5" />{credits.video} video</span>}
  </div>
);

export const CheckoutDialog = ({ pack, test, onClose, onConfirm }) => {
  const [b, setB] = useState(null);
  const [q, setQ] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    invoicesAPI.billing().then((r) => setB(r.data)).catch(() => setB({ country: 'India' }));
  }, []);

  // Price + GST split; re-checked when the state changes (CGST+SGST vs IGST)
  useEffect(() => {
    let alive = true;
    paymentsAPI.quote(pack.id, b?.state || '')
      .then((r) => { if (alive) setQ(r.data); })
      .catch((e) => { if (alive) { toast.error(errText(e, 'Could not get the price.')); onClose(); } });
    return () => { alive = false; };
  }, [pack.id, b?.state, onClose]);

  const set = (k) => (e) => setB((prev) => ({ ...prev, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await invoicesAPI.saveBilling(b); // checked on the server (GSTIN, PIN, phone)
      onConfirm(pack);                  // parent opens Razorpay (or the test checkout)
    } catch (error) {
      toast.error(errText(error, 'Please check your billing details.'));
      setSaving(false);
    }
  };

  return (
    <Modal label={`Buy ${pack.name}`} onClose={saving ? null : onClose} wide>
      {!b || !q ? (
        <div className="flex justify-center p-16"><Loader2 className="h-7 w-7 animate-spin text-indigo-500" /></div>
      ) : (
        <form onSubmit={submit} className="grid md:grid-cols-[1.35fr_1fr]">
          <div className="p-5 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">Step 1 of 2</p>
            <h2 className="mt-1 flex items-center gap-2 font-heading text-xl font-bold text-slate-900"><MapPin className="h-5 w-5 text-indigo-600" />Billing details</h2>
            <p className="mt-1 text-sm text-slate-500">These are printed on your GST invoice. Add your GSTIN if your business is registered, to claim input tax credit.</p>
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
              <Field label="Name on invoice *"><input required value={b.name || ''} onChange={set('name')} className={inputCls} autoComplete="name" /></Field>
              <Field label="Business name"><input value={b.company || ''} onChange={set('company')} className={inputCls} autoComplete="organization" placeholder="Optional" /></Field>
              <Field label="GSTIN"><input value={b.gstin || ''} onChange={set('gstin')} maxLength={15} className={cn(inputCls, 'uppercase tracking-wide')} placeholder="Optional, e.g. 23ABCDE1234F1Z5" /></Field>
              <Field label="Phone"><input value={b.phone || ''} onChange={set('phone')} className={inputCls} autoComplete="tel" inputMode="tel" placeholder="Optional" /></Field>
              <Field label="Address *" className="sm:col-span-2"><input required value={b.address1 || ''} onChange={set('address1')} className={inputCls} autoComplete="address-line1" placeholder="House / office, street" /></Field>
              <Field label="Address line 2" className="sm:col-span-2"><input value={b.address2 || ''} onChange={set('address2')} className={inputCls} autoComplete="address-line2" placeholder="Optional" /></Field>
              <Field label="City *"><input required value={b.city || ''} onChange={set('city')} className={inputCls} autoComplete="address-level2" /></Field>
              <Field label="State *">
                <select required value={b.state || ''} onChange={set('state')} className={inputCls}>
                  <option value="">Choose your state</option>
                  {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  {b.state && !INDIAN_STATES.includes(b.state) && <option value={b.state}>{b.state}</option>}
                </select>
              </Field>
              <Field label="PIN code *"><input required value={b.pincode || ''} onChange={set('pincode')} pattern="[1-9][0-9]{5}" title="6-digit PIN code" className={inputCls} inputMode="numeric" maxLength={6} autoComplete="postal-code" /></Field>
              <Field label="Country"><input value={b.country || 'India'} onChange={set('country')} className={inputCls} autoComplete="country-name" /></Field>
            </div>
          </div>

          <aside className="flex flex-col border-t border-slate-200 bg-slate-50 p-5 sm:p-7 md:rounded-r-3xl md:border-l md:border-t-0">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-500">Order summary</p>
            <p className="mt-2 font-heading text-lg font-bold text-slate-900">{q.pack.name}</p>
            <CreditsLine credits={q.pack.credits} />
            <dl className="mt-5 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-slate-600">{q.gstShown ? 'Taxable value' : 'Price'}</dt><dd className="font-medium text-slate-900">{rs(q.taxable)}</dd></div>
              {q.gstShown && (q.intra ? (
                <>
                  <div className="flex justify-between"><dt className="text-slate-600">CGST @ {q.rate / 2}%</dt><dd className="text-slate-900">{rs(q.cgst)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-600">SGST @ {q.rate / 2}%</dt><dd className="text-slate-900">{rs(q.sgst)}</dd></div>
                </>
              ) : (
                <div className="flex justify-between"><dt className="text-slate-600">IGST @ {q.rate}%</dt><dd className="text-slate-900">{rs(q.igst)}</dd></div>
              ))}
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base"><dt className="font-bold text-slate-900">Total</dt><dd className="font-bold text-slate-900">{rs(q.total)}</dd></div>
            </dl>
            {q.gstShown && !b.state && <p className="mt-2 text-xs text-slate-500">Pick your state to see CGST + SGST or IGST.</p>}
            <p className="mt-4 text-xs text-slate-500">Sold by {q.seller.name}{q.seller.gstin ? ` · GSTIN ${q.seller.gstin}` : ''}. Your invoice is generated as soon as the payment succeeds.</p>
            <div className="mt-auto pt-6">
              <button type="submit" disabled={saving} className="sh-btn-gradient inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white shadow-lg disabled:opacity-60">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                {test ? `Continue to test payment · ${rs(q.total)}` : `Save & pay ${rs(q.total)}`}
              </button>
              <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500"><ShieldCheck className="h-4 w-4 text-emerald-600" />{test ? 'Test mode — no money is taken' : 'Secure payment by Razorpay · UPI, cards, net banking'}</p>
            </div>
          </aside>
        </form>
      )}
    </Modal>
  );
};

// Shown right after a successful payment
export const PaymentReceipt = ({ receipt, onClose }) => {
  const [busy, setBusy] = useState(null);
  const inv = receipt.invoice;
  const run = async (kind) => {
    setBusy(kind);
    try {
      if (kind === 'view') await viewInvoice(inv.id);
      else if ((await downloadInvoice(inv)) === 'print') toast.info('Choose "Save as PDF" in the print window.');
    } catch (e) {
      toast.error(await invoiceError(e, 'Could not open the invoice'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal label="Payment successful" onClose={onClose}>
      <div className="p-6 text-center sm:p-8">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-9 w-9" /></span>
        <h2 className="mt-4 font-heading text-2xl font-bold text-slate-900">{receipt.test ? 'Test payment successful' : 'Payment successful'}</h2>
        <p className="mt-1 text-sm text-slate-600">{receipt.packName} credits have been added to your account.</p>
        <dl className="mt-6 space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
          {inv ? (
            <>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Invoice no.</dt><dd className="font-semibold text-slate-900">{inv.invoiceNo}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Date</dt><dd className="text-slate-900">{new Date(inv.invoiceDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Amount paid</dt><dd className="font-semibold text-slate-900">{rs(inv.amount)}</dd></div>
            </>
          ) : (
            <div className="flex gap-2 text-slate-600"><Receipt className="h-4 w-4 shrink-0" />Your invoice is being prepared — it will appear on the Invoices page in a minute.</div>
          )}
          {receipt.paymentId && <div className="flex justify-between gap-3"><dt className="text-slate-500">Payment ID</dt><dd className="truncate text-slate-900">{receipt.paymentId}</dd></div>}
        </dl>
        {inv && (
          <div className="mt-5 grid grid-cols-2 gap-3">
            <button type="button" onClick={() => run('view')} disabled={Boolean(busy)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60">
              {busy === 'view' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}View invoice
            </button>
            <button type="button" onClick={() => run('pdf')} disabled={Boolean(busy)} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
              {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Download PDF
            </button>
          </div>
        )}
        <button type="button" onClick={onClose} className="mt-3 h-11 w-full rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100">Done</button>
      </div>
    </Modal>
  );
};
