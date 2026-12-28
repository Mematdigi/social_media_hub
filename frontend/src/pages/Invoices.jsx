// pages/Invoices.jsx
// ─────────────────────────────────────────────────────────────────────────────
// Every user: billing details (name, address, GSTIN) + all their invoices,
// each one viewable, printable and downloadable as a PDF.
// Admins see every user's invoices on Admin → Invoices.
// ─────────────────────────────────────────────────────────────────────────────
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Download, Eye, Loader2, Receipt, Save, MapPin } from 'lucide-react';
import { PageWrapper } from '../components/layout/PageWrapper';
import { PageHeader } from '../components/layout/PageHeader';
import { creditsAPI, invoicesAPI } from '../services/api';
import { downloadInvoice, invoiceError, viewInvoice } from '../utils/invoiceFiles';
import { INDIAN_STATES } from '../utils/indianStates';
import { cn } from '../lib/utils';

const inputCls = 'w-full min-w-0 h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15';
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

const Field = ({ label, hint, className, children }) => (
  <label className={cn('block', className)}>
    <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
  </label>
);

const BillingCard = ({ onSaved }) => {
  const [b, setB] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    invoicesAPI.billing().then((r) => setB(r.data)).catch((e) => { toast.error(e?.response?.data?.detail || 'Could not load billing details'); setB({}); });
  }, []);

  const set = (k) => (e) => setB((prev) => ({ ...prev, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await invoicesAPI.saveBilling(b);
      setB(data);
      toast.success('Billing details saved. They appear on your invoices.');
      onSaved?.();
    } catch (error) {
      toast.error(error?.response?.data?.detail || 'Could not save billing details');
    } finally {
      setSaving(false);
    }
  };

  if (!b) return <div className="sh-card flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div>;

  return (
    <form onSubmit={save} className="sh-card p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-heading text-lg font-bold text-slate-900"><MapPin className="h-5 w-5 text-indigo-600" />Billing details</h2>
          <p className="mt-1 text-sm text-slate-500">Printed on your invoices. Add your GSTIN if your business is GST-registered, so you can claim input tax credit.</p>
        </div>
        {!b.complete && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Address missing</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name on invoice *"><input required value={b.name || ''} onChange={set('name')} className={inputCls} autoComplete="name" /></Field>
        <Field label="Business name"><input value={b.company || ''} onChange={set('company')} className={inputCls} autoComplete="organization" placeholder="Optional" /></Field>
        <Field label="GSTIN" hint="15 characters, e.g. 23ABCDE1234F1Z5. Leave empty if you don't have one.">
          <input value={b.gstin || ''} onChange={set('gstin')} maxLength={15} className={cn(inputCls, 'uppercase tracking-wide')} placeholder="Optional" />
        </Field>
        <Field label="Phone"><input value={b.phone || ''} onChange={set('phone')} className={inputCls} autoComplete="tel" inputMode="tel" placeholder="Optional" /></Field>
        <Field label="Address line 1 *" className="sm:col-span-2"><input required value={b.address1 || ''} onChange={set('address1')} className={inputCls} autoComplete="address-line1" /></Field>
        <Field label="Address line 2" className="sm:col-span-2"><input value={b.address2 || ''} onChange={set('address2')} className={inputCls} autoComplete="address-line2" placeholder="Optional" /></Field>
        <Field label="City *"><input required value={b.city || ''} onChange={set('city')} className={inputCls} autoComplete="address-level2" /></Field>
        <Field label="State *">
          <select required value={b.state || ''} onChange={set('state')} className={inputCls}>
            <option value="">Choose your state</option>
            {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
            {b.state && !INDIAN_STATES.includes(b.state) && <option value={b.state}>{b.state}</option>}
          </select>
        </Field>
        <Field label="PIN code *"><input required value={b.pincode || ''} onChange={set('pincode')} className={inputCls} inputMode="numeric" maxLength={6} autoComplete="postal-code" /></Field>
        <Field label="Country"><input value={b.country || 'India'} onChange={set('country')} className={inputCls} autoComplete="country-name" /></Field>
      </div>
      <p className="mt-4 text-xs text-slate-500">Invoices made before you add an address pick up these details the next time you open them. Once an invoice has an address, it stays as issued — contact us to correct it.</p>
      <div className="mt-5 flex justify-end">
        <button type="submit" disabled={saving} className="sh-btn-gradient inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save details
        </button>
      </div>
    </form>
  );
};

export const InvoiceActions = ({ invoice }) => {
  const [busy, setBusy] = useState(null);
  const run = async (kind) => {
    setBusy(kind);
    try {
      if (kind === 'view') await viewInvoice(invoice.id);
      else if ((await downloadInvoice(invoice)) === 'print') toast.info('Choose "Save as PDF" in the print window.');
    } catch (e) {
      toast.error(await invoiceError(e, 'Could not open the invoice'));
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => run('view')} disabled={Boolean(busy)} aria-label={`View invoice ${invoice.invoiceNo}`}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60">
        {busy === 'view' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}View
      </button>
      <button type="button" onClick={() => run('pdf')} disabled={Boolean(busy)} aria-label={`Download invoice ${invoice.invoiceNo} as PDF`}
        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
        {busy === 'pdf' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}PDF
      </button>
    </div>
  );
};

// Admins also get "All customers" here (the same view as Admin → Invoices)
const AdminInvoices = lazy(() => import('../components/admin/InvoicesTab'));

export default function Invoices() {
  const [list, setList] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [params, setParams] = useSearchParams();
  const view = isAdmin && params.get('view') === 'all' ? 'all' : 'mine';

  useEffect(() => { creditsAPI.get().then((r) => setIsAdmin(Boolean(r.data?.isAdmin))).catch(() => {}); }, []);

  const load = useCallback(() => {
    invoicesAPI.list().then((r) => setList(r.data || [])).catch((e) => { toast.error(e?.response?.data?.detail || 'Could not load invoices'); setList([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <PageWrapper>
      <PageHeader icon={Receipt} title="Invoices" subtitle={view === 'all' ? 'Every customer\'s invoices and your company details' : 'Your billing details and every invoice for your payments'} />

      {isAdmin && (
        <div role="tablist" aria-label="Whose invoices" className="mb-6 inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
          {[['mine', 'My invoices'], ['all', 'All customers (admin)']].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setParams(id === 'all' ? { view: 'all' } : {}, { replace: true })}
              className={cn('h-10 rounded-lg px-4 text-sm font-semibold transition-colors', view === id ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:text-slate-900')}>
              {label}
            </button>
          ))}
        </div>
      )}

      {view === 'all' ? (
        <Suspense fallback={<Loader2 className="h-6 w-6 animate-spin text-indigo-500" />}><AdminInvoices /></Suspense>
      ) : (<>

      <section className="sh-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-4 sm:px-6">
          <h2 className="font-heading text-lg font-bold text-slate-900">Your invoices</h2>
          {list && list.length > 0 && <span className="text-sm text-slate-500">{list.length} invoice{list.length === 1 ? '' : 's'}</span>}
        </div>
        {!list ? (
          <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-indigo-500" /></div>
        ) : list.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-slate-600">No invoices yet. An invoice is created for every plan or top-up you pay for.</p>
            <Link to="/credits" className="mt-4 inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-indigo-700 shadow-sm hover:border-indigo-300">See plans</Link>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr><th className="px-6 py-3">Invoice</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Plan</th><th className="px-4 py-3 text-right">GST</th><th className="px-4 py-3 text-right">Total</th><th className="px-6 py-3 text-right"><span className="sr-only">Actions</span></th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.map((i) => (
                    <tr key={i.id}>
                      <td className="px-6 py-4 font-semibold text-slate-900">{i.invoiceNo}{i.test && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">TEST</span>}</td>
                      <td className="px-4 py-4 text-slate-600">{date(i.invoiceDate)}</td>
                      <td className="px-4 py-4 text-slate-700">{i.packName}</td>
                      <td className="px-4 py-4 text-right tabular-nums text-slate-600">{i.gstRate ? rupees(i.tax) : '—'}</td>
                      <td className="px-4 py-4 text-right font-semibold tabular-nums text-slate-900">{rupees(i.total)}</td>
                      <td className="px-6 py-4"><div className="flex justify-end"><InvoiceActions invoice={i} /></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile cards */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {list.map((i) => (
                <li key={i.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 break-all">{i.invoiceNo}{i.test && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">TEST</span>}</p>
                      <p className="text-sm text-slate-500">{i.packName} · {date(i.invoiceDate)}</p>
                    </div>
                    <p className="font-semibold tabular-nums text-slate-900">{rupees(i.total)}</p>
                  </div>
                  <div className="mt-3"><InvoiceActions invoice={i} /></div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div className="mt-6 sm:mt-8"><BillingCard onSaved={load} /></div>
      </>)}
    </PageWrapper>
  );
}
