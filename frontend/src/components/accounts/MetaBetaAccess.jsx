// components/accounts/MetaBetaAccess.jsx
// ─────────────────────────────────────────────────────────────────────────────
// 🆕 Facebook / Instagram beta access.
//
// Until Meta approves the app's Page permissions, only people added as Testers
// on the Meta app can connect. This shows a short note on the Facebook and
// Instagram cards and a dialog with the 4 easy steps:
//   1. send us your Facebook username        (saved → Admin → Meta testers)
//   2. register as a Facebook developer      (developers.facebook.com, free)
//   3. accept our invite                     (developers.facebook.com/requests)
//   4. connect Facebook in SocialHub
// The user always sees their request status. Hidden when META_BETA_MODE=false.
// 🆕 Condition: users who can't connect yet (not admin / not an approved tester) get this dialog
//    when they click Connect, instead of Facebook's "This app isn't available" page.
//    The backend checks the same thing (services/metaAccessService.js).
// ─────────────────────────────────────────────────────────────────────────────
import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ExternalLink, Loader2, Info, Check, Send } from 'lucide-react';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../ui/dialog';
import { metaAccessAPI } from '../../services/api';
import { cn } from '../../lib/utils';

const APP_NAME = 'Socail Hub memat digi'; // the name testers see on developers.facebook.com/requests

// One request shared by the Facebook and Instagram cards
let cache = null;
export const loadStatus = (force = false) => {
  if (!cache || force) {
    cache = metaAccessAPI.me().then((r) => r.data).catch(() => ({ betaMode: false, canConnect: true, request: null }));
  }
  return cache;
};

const STATUS = {
  pending:  { label: 'Request sent',        tone: 'bg-amber-50 text-amber-700',     text: 'We received your request. We will add you as a tester soon and let you know.' },
  invited:  { label: 'Invite sent',         tone: 'bg-indigo-50 text-indigo-700',   text: 'You have been added as a tester. Do steps 2 and 3 below, then connect.' },
  active:   { label: 'Access active',       tone: 'bg-emerald-50 text-emerald-700', text: 'You are all set. Click Connect on the Facebook or Instagram card.' },
  rejected: { label: 'Not approved',        tone: 'bg-red-50 text-red-700',         text: 'We could not add you this time.' },
};

const Step = ({ n, title, children, done }) => (
  <li className="flex gap-3">
    <span className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
      done ? 'bg-emerald-500 text-white' : 'bg-indigo-100 text-indigo-700')}>
      {done ? <Check className="h-3.5 w-3.5" /> : n}
    </span>
    <div className="min-w-0 flex-1">
      <p className="font-semibold text-slate-900">{title}</p>
      <div className="mt-1 text-sm text-slate-600">{children}</div>
    </div>
  </li>
);

const LinkOut = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline">
    {children} <ExternalLink className="h-3 w-3" />
  </a>
);

// open / onOpenChange (optional): let PlatformCard open the dialog when Connect is clicked
export const MetaBetaAccess = ({ platformName = 'Facebook', open: openProp, onOpenChange }) => {
  const [state, setState] = useState(null);   // { betaMode, canConnect, reason, request }
  const [openLocal, setOpenLocal] = useState(false);
  const open = openProp ?? openLocal;
  const setOpen = onOpenChange ?? setOpenLocal;
  const [username, setUsername] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    loadStatus().then((data) => { if (alive) setState(data); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (open && state?.request) {
      setUsername(state.request.facebookUsername || '');
      setNote(state.request.note || '');
    }
  }, [open, state]);

  if (!state?.betaMode) return null;
  const request = state.request;
  const info = request ? STATUS[request.status] : null;

  const submit = async (e) => {
    e?.preventDefault();
    if (!username.trim()) { toast.error('Paste your Facebook profile link or username'); return; }
    setSaving(true);
    try {
      await metaAccessAPI.request({ facebookUsername: username, note });
      setState(await loadStatus(true));
      toast.success('Request sent. We will add you as a tester soon.');
    } catch (error) {
      toast.error(error?.response?.data?.detail || 'Could not send your request');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="mb-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <div className="flex items-start gap-1.5">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500" />
          <span>
            {platformName} is in Meta review.{' '}
            {state.canConnect && !info
              ? <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">You can connect</span>
              : info
                ? <span className={cn('rounded-full px-1.5 py-0.5 font-semibold', info.tone)}>{info.label}</span>
                : 'Beta testers can connect now.'}{' '}
            <button type="button" onClick={() => setOpen(true)} className="font-semibold text-indigo-600 hover:underline">
              {request ? 'View steps' : 'Get access'}
            </button>
          </span>
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto rounded-3xl sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading">Get Facebook &amp; Instagram beta access</DialogTitle>
            <DialogDescription>
              Meta is still reviewing SocialHub. Until then, only beta testers can connect Facebook and Instagram. It takes about 3 minutes.
            </DialogDescription>
          </DialogHeader>

          {info && (
            <div className={cn('rounded-2xl px-4 py-3 text-sm', info.tone)}>
              <p className="font-semibold">{info.label}</p>
              <p className="mt-0.5">{info.text}</p>
              {request?.adminNote && <p className="mt-1 text-xs opacity-80">Note from us: {request.adminNote}</p>}
            </div>
          )}

          <ol className="mt-2 space-y-5">
            <Step n={1} title="Send us your Facebook profile" done={Boolean(request) && request.status !== 'rejected'}>
              <p className="mb-2">Open your Facebook profile and copy the link from the address bar (e.g. <span className="font-mono">facebook.com/your.name</span>).</p>
              <form onSubmit={submit} className="space-y-2">
                <input
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="facebook.com/your.name"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Your business or Page name (optional)"
                  maxLength={500}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                />
                <button type="submit" disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  {request ? 'Update request' : 'Send request'}
                </button>
              </form>
            </Step>

            <Step n={2} title="Register as a Facebook developer (free, 1 minute)" done={request?.status === 'active'}>
              <p>Open <LinkOut href="https://developers.facebook.com/">developers.facebook.com</LinkOut> while logged in to Facebook, click <b>Get Started</b> and complete the registration.</p>
            </Step>

            <Step n={3} title="Accept our invite" done={request?.status === 'active'}>
              <p>After we add you (status <b>Invite sent</b>), open <LinkOut href="https://developers.facebook.com/requests/">developers.facebook.com/requests</LinkOut> and click <b>Confirm</b> next to <b>{APP_NAME}</b>.</p>
            </Step>

            <Step n={4} title={`Connect ${platformName} in SocialHub`} done={request?.status === 'active'}>
              <p>Close this window and click <b>Connect</b>. Choose your business portfolio and your Page, then finish.</p>
              <p className="mt-1 text-xs text-slate-500">Seeing "It looks like this app isn't available"? Step 3 isn't done yet. Your Page isn't listed? You must be an admin of that Page.</p>
            </Step>
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default MetaBetaAccess;