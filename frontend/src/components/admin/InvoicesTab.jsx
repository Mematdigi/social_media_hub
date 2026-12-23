// components/admin/InvoicesTab.jsx — Admin → Invoices
// Every user's invoices (search, dates, totals), open / download any of them,
// correct the customer's details on one invoice, and edit your company details.
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Pencil, Save, Search, X } from 'lucide-react';
import { invoicesAPI } from '../../services/api';
import { InvoiceActions } from '../../pages/Invoices';
import { INDIAN_STATES } from '../../utils/indianStates';
import { cn } from '../../lib/utils';

const inputCls = 'w-full min-w-0 h-10 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-4 focus:ring-indigo-500/15';
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const date = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const errorText = (e, fallback) => e?.response?.data?.detail || e?.message || fallback;

const L = ({ label, className, children }) => (
  <label className={cn('block text-xs font-semibold text-slate-500', className)}>{label}<div className="mt-1">{children}</div></label>
);

const BILL_FIELDS = [['name', 'Name *'], ['company', 'Business name'], ['gstin', 'GSTIN'], ['email', 'Email'], ['phone', 'Phone'], ['address1', 'Address line 1'], ['address2', 'Address line 2'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN code'], ['country', 'Country']];

const BillToEditor = ({ invoice, onClose, onSaved }) => {
  const [b, setB] = useState({ country: 'India', ...(invoice.billTo || {}), name: invoice.billTo?.name || invoice.userName, email: invoice.billTo?.email || invoice.userEmail });
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      onSaved((await invoicesAPI.setBillTo(invoice.id, b)).data);
      toast.success(`Updated ${invoice.invoiceNo}`);
      onClose();
    } catch (error) {
      toast.error(errorText(error, 'Could not update the invoice'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save} className="mt-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
      <p className="mb-3 text-sm font-semibold text-slate-800">Customer details on {invoice.invoiceNo}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {BILL_FIELDS.map(([k, label]) => (
          <L key={k} label={label}>
            {k === 'state' ? (
              <select value={b.state || ''} onChange={(e) => setB({ ...b, state: e.target.value })} className={inputCls}>
                <option value="">—</option>
                {INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}
              </select>
            ) : (
              <input value={b[k] || ''} required={k === 'name'} onChange={(e) => setB({ ...b, [k]: k === 'gstin' ? e.target.value.toUpperCase() : e.target.value })} className={inputCls} />
            )}
          </L>
        ))}
      </div>
      <div className="mt-3 flex justify-end gap-2">
        <button type="button" onClick={onClose} className="h-10 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-600">Cancel</button>
        <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save
        </button>
      </div>
    </form>
  );
};

const SELLER_FIELDS = [
  ['brand', 'Brand name'], ['legalName', 'Legal company name'], ['gstin', 'GSTIN'], ['pan', 'PAN'], ['cin', 'CIN'],
  ['address1', 'Address line 1'], ['address2', 'Address line 2'], ['city', 'City'], ['state', 'State'], ['pincode', 'PIN code'],
  ['email', 'Email'], ['phone', 'Phone'], ['website', 'Website'], ['sac', 'SAC code'], ['gstRate', 'GST rate % (when prices include GST)'], ['prefix', 'Invoice number prefix'],
];

const SellerCard = () => {
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { invoicesAPI.seller().then((r) => setS(r.data)).catch((e) => toast.error(errorText(e, 'Could not load company details'))); }, []);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      setS((await invoicesAPI.saveSeller(s)).data);
      toast.success('Company details saved. All invoices show them now.');
    } catch (error) {
      toast.error(errorText(error, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };
  if (!s) return <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />;
  return (
    <form onSubmit={save}>
      <h3 className="mb-1 font-heading text-lg font-bold text-slate-900">Your company on invoices</h3>
      <p className="mb-4 text-sm text-slate-500">
        With a GSTIN, invoices are “Tax Invoices” with CGST + SGST (same state as the customer) or IGST (other states).
        Without one, no GST is shown unless the plan adds GST on top. Check the SAC code and GST rate with your CA.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SELLER_FIELDS.map(([k, label]) => (
          <L key={k} label={label}>
            {k === 'state' ? (
              <select value={s.state || ''} onChange={(e) => setS({ ...s, state: e.target.value })} className={inputCls}>
                <option value="">—</option>
                {INDIAN_STATES.map((x) => <option key={x}>{x}</option>)}
              </select>
            ) : (
              <input value={s[k] ?? ''} type={k === 'gstRate' ? 'number' : 'text'} min={k === 'gstRate' ? 0 : undefined} max={k === 'gstRate' ? 28 : undefined}
                onChange={(e) => setS({ ...s, [k]: ['gstin', 'pan', 'prefix'].includes(k) ? e.target.value.toUpperCase() : e.target.value })} className={inputCls} />
            )}
          </L>
        ))}
        <L label="Footer note" className="sm:col-span-2 lg:col-span-4">
          <textarea value={s.note || ''} onChange={(e) => setS({ ...s, note: e.target.value })} rows={2} className={cn(inputCls, 'h-auto')} />
        </L>
      </div>
      <p className="mt-3 text-xs text-slate-500">Numbers run in order per financial year, e.g. {s.prefix || 'SJ'}/2026-27/0001. Changing the prefix affects new invoices only. Test payments are numbered TEST/….</p>
      <div className="mt-4 flex justify-end">
        <button type="submit" disabled={saving} className="inline-flex h-10 items-center gap-2 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save company details
        </button>
      </div>
    </form>
  );
};

export default function InvoicesTab() {
  const [filters, setFilters] = useState({ search: '', from: '', to: '', test: 'exclude' });
  const [query, setQuery] = useState(filters);
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    setData(null);
    try { setData((await invoicesAPI.adminList(query)).data); } catch (e) { toast.error(errorText(e, 'Could not load invoices')); setData({ invoices: [], totals: {} }); }
  }, [query]);
  useEffect(() => { load(); }, [load]);

  const replace = (inv) => setData((d) => ({ ...d, invoices: d.invoices.map((x) => (x.id === inv.id ? inv : x)) }));
  const t = data?.totals || {};

  return (
    <div className="space-y-8">
      <section>
        <form onSubmit={(e) => { e.preventDefault(); setQuery(filters); }} className="mb-4 flex flex-wrap items-end gap-3">
          <L label="Search" className="min-w-[14rem] flex-1">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} placeholder="Invoice no., name, email, GSTIN…" className={cn(inputCls, 'pl-9')} />
            </div>
          </L>
          <L label="From"><input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className={inputCls} /></L>
          <L label="To"><input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className={inputCls} /></L>
          <L label="Test payments">
            <select value={filters.test} onChange={(e) => setFilters({ ...filters, test: e.target.value })} className={inputCls}>
              <option value="exclude">Hide</option><option value="all">Show</option><option value="only">Only test</option>
            </select>
          </L>
          <button type="submit" className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700">Apply</button>
        </form>

        <div className="mb-4 grid gap-3 sm:grid-cols-4">
          {[['Invoices', t.count ?? 0, false], ['Taxable value', t.taxable, true], ['GST collected', t.tax, true], ['Total received', t.total, true]].map(([label, v, money]) => (
            <div key={label} className="sh-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className="mt-1 font-heading text-2xl font-bold tabular-nums text-slate-900">{money ? rupees(v) : v}</p>
            </div>
          ))}
        </div>
        <p className="mb-3 text-xs text-slate-500">Totals leave out test payments.</p>

        {!data ? <Loader2 className="h-6 w-6 animate-spin text-indigo-500" /> : data.invoices.length === 0 ? (
          <p className="sh-card p-6 text-center text-slate-500">No invoices match.</p>
        ) : (
          <div className="sh-card divide-y divide-slate-100">
            {data.invoices.map((i) => (
              <div key={i.id} className="p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="min-w-[min(100%,15rem)] flex-1">
                    <p className="font-semibold text-slate-900 break-all">
                      {i.invoiceNo}
                      {i.test && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">TEST</span>}
                      {!i.billingComplete && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">NO ADDRESS</span>}
                    </p>
                    <p className="text-sm text-slate-600 break-words">{i.billTo?.company || i.billTo?.name || i.userName} · {i.userEmail}{i.billTo?.gstin ? ` · GSTIN ${i.billTo.gstin}` : ''}</p>
                    <p className="text-xs text-slate-500">{date(i.invoiceDate)} · {i.packName} · Taxable {rupees(i.taxable)} · GST {rupees(i.tax)}</p>
                  </div>
                  <p className="font-semibold tabular-nums text-slate-900">{rupees(i.total)}</p>
                  <button type="button" onClick={() => setEditing(editing === i.id ? null : i.id)} aria-label={`Edit customer details on ${i.invoiceNo}`}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm hover:border-indigo-300">
                    {editing === i.id ? <X className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}Details
                  </button>
                  <InvoiceActions invoice={i} />
                </div>
                {editing === i.id && <BillToEditor invoice={i} onClose={() => setEditing(null)} onSaved={replace} />}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="sh-card p-5 sm:p-6"><SellerCard /></section>
    </div>
  );
}
