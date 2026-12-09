// components/admin/MetaPermissionTest.jsx
// ─────────────────────────────────────────────────────────────────────────────
// 🆕 Admin → Meta testers → "App Review test calls".
// Meta needs at least one successful API call per permission before you can request it
// in App Review. This button makes those calls with YOUR connected Facebook/Instagram.
// Meta's App Review page updates the "API test calls" counts within about 24 hours.
// ─────────────────────────────────────────────────────────────────────────────
import React, { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, XCircle, MinusCircle, Loader2, PlayCircle, ExternalLink } from 'lucide-react';
import { metaAccessAPI } from '../../services/api';
import { cn } from '../../lib/utils';

const META_APP_ID = process.env.REACT_APP_META_APP_ID || '1108979541367564';
const REVIEW_URL = `https://developers.facebook.com/apps/${META_APP_ID}/app-review/permissions/`;

const MetaPermissionTest = () => {
  const [allowActions, setAllowActions] = useState(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState(null);

  const run = async () => {
    setRunning(true);
    try {
      const { data } = await metaAccessAPI.adminTestPermissions(allowActions);
      setReport(data);
      const ok = data.results.filter((r) => r.ok === true).length;
      toast.success(`${ok} of ${data.results.length} permission tests passed`);
    } catch (e) {
      toast.error(e?.response?.data?.detail || 'Could not run the tests');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">App Review test calls</p>
          <p className="mt-0.5 text-sm text-slate-600">
            Meta needs one successful API call per permission before you can request it. Connect your own Facebook
            and Instagram on the Accounts page, then run this. Counts show on{' '}
            <a href={REVIEW_URL} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:underline">
              App Review → Permissions <ExternalLink className="h-3 w-3" />
            </a>{' '}
            within about 24 hours.
          </p>
        </div>
        <button type="button" onClick={run} disabled={running}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlayCircle className="h-4 w-4" />}
          Run test calls
        </button>
      </div>

      <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={allowActions} onChange={(e) => setAllowActions(e.target.checked)} className="mt-0.5" />
        <span>
          Also run write tests: create a <b>hidden</b> post on your Page and delete it straight away
          (pages_manage_posts), and like then unlike one comment (pages_manage_engagement). Nothing stays visible.
        </span>
      </label>

      {report && (
        <div className="mt-4">
          <p className="mb-2 text-xs text-slate-500">
            Facebook: {report.facebookAccount || 'not connected'}{report.page ? ` · Page: ${report.page}` : ''} · Instagram: {report.instagramAccount || 'not connected'}
          </p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {report.results.map((r) => (
              <li key={r.permission} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                {r.ok === true && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />}
                {r.ok === false && <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />}
                {r.ok === null && <MinusCircle className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />}
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-[13px] font-semibold text-slate-900">{r.permission}</p>
                  <p className={cn('mt-0.5 break-words', r.ok === false ? 'text-red-600' : 'text-slate-600')}>{r.detail}</p>
                  {r.endpoint !== '-' && <p className="mt-0.5 font-mono text-[11px] text-slate-400">{r.endpoint}</p>}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default MetaPermissionTest;
