// components/admin/MetaTestersTab.jsx
// ─────────────────────────────────────────────────────────────────────────────
// 🆕 Admin → Meta testers: people asking for Facebook / Instagram beta access.
//
// For each request:
//   1. Click "Open Meta roles" → Add People → Tester → paste their username → Add
//   2. Click "Invite sent" here (the user sees it and accepts on developers.facebook.com/requests)
//   3. When they connect Facebook, the request becomes "Active" automatically
// ─────────────────────────────────────────────────────────────────────────────
import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Check, Copy, ExternalLink, Loader2, Send, X } from 'lucide-react';
import { metaAccessAPI } from '../../services/api';
import { cn } from '../../lib/utils';
import MetaPermissionTest from './MetaPermissionTest'; // 🆕 App Review test calls

const META_APP_ID = process.env.REACT_APP_META_APP_ID || '1108979541367564';
const ROLES_URL = `https://developers.facebook.com/apps/${META_APP_ID}/roles/roles/`;

const STATUSES = ['pending', 'invited', 'active', 'rejected', 'all'];
const TONE = {
  pending: 'bg-amber-50 text-amber-700',
  invited: 'bg-indigo-50 text-indigo-700',
  active: 'bg-emerald-50 text-emerald-700',
  rejected: 'bg-red-50 text-red-700',
};
const inputCls = 'w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const errorText = (e, fallback) => e?.response?.data?.detail || e?.message || fallback;

const MetaTestersTab = () => {
  const [status, setStatus] = useState('pending');
  const [data, setData] = useState(null);
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setData(null);
    try { setData((await metaAccessAPI.adminList(status)).data); }
    catch (e) { toast.error(errorText(e, 'Could not load requests')); setData({ requests: [], counts: {} }); }
  }, [status]);
  useEffect(() => { load(); }, [load]);

  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); toast.success(`Copied ${text}`); }
    catch (_) { toast.error('Copy failed'); }
  };

  const setRequestStatus = async (r, next) => {
    setBusy(r.id);
    try {
      await metaAccessAPI.adminSetStatus(r.id, next, notes[r.id] || '');
      toast.success(next === 'invited' ? `${r.userEmail} can now accept the invite` : `Marked as ${next}`);
      load();
    } catch (e) {
      toast.error(errorText(e, 'Could not update the request'));
    } finally {
      setBusy(null);
    }
  };

  const counts = data?.counts || {};

  return (
    <div>
      <MetaPermissionTest />

      <div className="mb-4 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">How to add a tester (about 30 seconds)</p>
        <ol className="mt-1 list-decimal space-y-0.5 pl-5">
          <li>Copy the person's Facebook username below.</li>
          <li>Open <a href={ROLES_URL} target="_blank" rel="noreferrer" className="font-semibold text-indigo-600 hover:underline">Meta roles</a> → <b>Add People</b> → <b>Tester</b> → paste → <b>Add</b>.</li>
          <li>Click <b>Invite sent</b> here. They accept at developers.facebook.com/requests and connect; the request turns <b>Active</b> by itself.</li>
        </ol>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)}
            className={cn('rounded-full px-3 py-1.5 text-sm font-medium capitalize', status === s ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50')}>
            {s}{s !== 'all' && counts[s] != null ? ` (${counts[s]})` : ''}
          </button>
        ))}
      </div>

      {!data ? <Loader2 className="h-6 w-6 animate-spin text-indigo-500" /> : data.requests.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center text-slate-400">No {status === 'all' ? '' : status} requests</p>
      ) : (
        <div className="space-y-3">
          {data.requests.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900">{r.userName || r.userEmail}</p>
                  <p className="text-sm text-slate-600">{r.userEmail}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono text-slate-800">{r.facebookUsername}</span>
                    <button type="button" onClick={() => copy(r.facebookUsername)} className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
                      <Copy className="h-3 w-3" /> Copy
                    </button>
                    <a href={r.facebookUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline">
                      Profile <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  {r.note && <p className="mt-2 rounded-lg bg-slate-50 px-2 py-1 text-sm text-slate-700">User: {r.note}</p>}
                  {r.adminNote && <p className="mt-1 text-xs text-slate-500">Your note: {r.adminNote}</p>}
                  <p className="mt-1 text-xs text-slate-400">Requested {new Date(r.createdAt).toLocaleString('en-IN')}</p>
                </div>
                <span className={cn('rounded-full px-2.5 py-1 text-xs font-semibold capitalize', TONE[r.status])}>{r.status}</span>
              </div>

              {r.status !== 'active' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input value={notes[r.id] || ''} onChange={(e) => setNotes((n) => ({ ...n, [r.id]: e.target.value }))}
                    placeholder="Note (optional, the user sees it)" className={cn(inputCls, 'min-w-[200px] flex-1')} />
                  {r.status !== 'invited' && (
                    <button type="button" disabled={busy === r.id} onClick={() => setRequestStatus(r, 'invited')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                      {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Invite sent
                    </button>
                  )}
                  <button type="button" disabled={busy === r.id} onClick={() => setRequestStatus(r, 'active')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
                    <Check className="h-4 w-4" /> Active
                  </button>
                  {r.status !== 'rejected' && (
                    <button type="button" disabled={busy === r.id} onClick={() => setRequestStatus(r, 'rejected')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700">
                      <X className="h-4 w-4" /> Reject
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MetaTestersTab;