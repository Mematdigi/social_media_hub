// components/auth/OtpVerification.jsx — 🆕 the "enter the 6-digit code we emailed you" step
// Used by Login, Register and Delete Account. Works with the backend in routes/auth.js:
//   challenge  = { challengeId, email (masked), purpose, expiresIn, resendIn, codeLength }
//   onVerify(code, rememberDevice) → Promise  (throws the axios error on a wrong code)
//   onResend()                     → Promise<challenge>
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, MailCheck, RotateCw, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/button';

const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export default function OtpVerification({
  challenge,
  onVerify,
  onResend,
  onBack,
  backLabel = 'Use a different email',
  showRemember = false,
  submitLabel = 'Verify & continue',
  title = 'Check your email',
}) {
  const length = challenge?.codeLength || 6;
  const [digits, setDigits] = useState(() => Array(length).fill(''));
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [remember, setRemember] = useState(true);
  const [locked, setLocked] = useState(false);     // too many tries / used / unknown → must start again
  const [notice, setNotice] = useState('');
  const [resendAt, setResendAt] = useState(() => Date.now() + (challenge?.resendIn ?? 60) * 1000);
  const [expiresAt, setExpiresAt] = useState(() => Date.now() + (challenge?.expiresIn ?? 600) * 1000);
  const [now, setNow] = useState(Date.now());
  const inputs = useRef([]);
  const submitted = useRef('');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => { inputs.current[0]?.focus(); }, []);

  const resendIn = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const expiresIn = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = expiresIn === 0;
  const code = digits.join('');

  const focus = (i) => {
    const el = inputs.current[Math.max(0, Math.min(length - 1, i))];
    if (el) { el.focus(); el.select?.(); }
  };

  const submit = useCallback(async (value) => {
    if (verifying || locked || value.length !== length) return;
    submitted.current = value;
    setVerifying(true);
    setError('');
    setNotice('');
    try {
      await onVerify(value, showRemember && remember);
    } catch (err) {
      const data = err?.response?.data || {};
      if (data.restart) setLocked(true);
      if (data.expired) setExpiresAt(Date.now());
      setError(data.detail || err?.message || 'That code didn’t work. Please try again.');
      setDigits(Array(length).fill(''));
      submitted.current = '';
      setTimeout(() => focus(0), 0);
    } finally {
      setVerifying(false);
    }
  }, [verifying, locked, length, onVerify, showRemember, remember]); // eslint-disable-line react-hooks/exhaustive-deps

  // Send automatically once every box is filled
  useEffect(() => {
    if (code.length === length && !digits.includes('') && submitted.current !== code) submit(code);
  }, [code, digits, length, submit]);

  const fill = (start, text) => {
    const clean = String(text).replace(/\D/g, '').slice(0, length - start);
    if (!clean) return;
    setDigits((prev) => {
      const next = [...prev];
      clean.split('').forEach((d, k) => { next[start + k] = d; });
      return next;
    });
    setError('');
    focus(start + clean.length);
  };

  const onChange = (i, e) => {
    const v = e.target.value;
    if (!v) { setDigits((p) => { const n = [...p]; n[i] = ''; return n; }); return; }
    fill(i, v.length > 1 && digits[i] && v.startsWith(digits[i]) ? v.slice(1) : v);
  };

  const onKeyDown = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) {
      e.preventDefault();
      setDigits((p) => { const n = [...p]; n[i - 1] = ''; return n; });
      focus(i - 1);
    } else if (e.key === 'ArrowLeft') { e.preventDefault(); focus(i - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); focus(i + 1); }
    else if (e.key === 'Enter' && code.length === length) { e.preventDefault(); submitted.current = ''; submit(code); }
  };

  const onPaste = (i, e) => {
    e.preventDefault();
    fill(i, e.clipboardData.getData('text'));
  };

  const resend = async () => {
    if (resendIn > 0 || resending) return;
    setResending(true);
    setError('');
    try {
      const fresh = await onResend();
      setResendAt(Date.now() + (fresh?.resendIn ?? 60) * 1000);
      setExpiresAt(Date.now() + (fresh?.expiresIn ?? 600) * 1000);
      setDigits(Array(length).fill(''));
      submitted.current = '';
      setLocked(false);
      setNotice(`We sent a new code to ${fresh?.email || challenge?.email}.`);
      focus(0);
    } catch (err) {
      const data = err?.response?.data || {};
      if (data.resendIn) setResendAt(Date.now() + data.resendIn * 1000);
      if (data.restart) setLocked(true);
      setError(data.detail || 'Could not send a new code. Please try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="otp-step">
      <div className="flex flex-col min-[380px]:flex-row items-start gap-3.5">
        <div className="shrink-0 w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 inline-flex items-center justify-center ring-1 ring-indigo-100">
          <MailCheck className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-[1.5rem] sm:text-[1.75rem] leading-tight font-heading font-bold text-slate-900">{title}</h1>
          <p className="mt-1 text-slate-500 text-[0.9375rem]">
            Enter the {length}-digit code we sent to
            <span className="block font-semibold text-slate-800 [overflow-wrap:anywhere]">{challenge?.email}</span>
          </p>
        </div>
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); submitted.current = ''; submit(code); }}
        className="space-y-5"
        noValidate
      >
        <fieldset disabled={verifying || locked} className="min-w-0">
          <legend className="sr-only">Verification code</legend>
          <div className="grid gap-2 sm:gap-2.5" style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => { inputs.current[i] = el; }}
                data-testid={`otp-digit-${i}`}
                aria-label={`Digit ${i + 1}`}
                value={d}
                onChange={(e) => onChange(i, e)}
                onKeyDown={(e) => onKeyDown(i, e)}
                onPaste={(e) => onPaste(i, e)}
                onFocus={(e) => e.target.select()}
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                maxLength={length}
                className={`w-full min-w-0 aspect-[5/6] max-h-16 rounded-xl border text-center font-heading text-xl sm:text-2xl font-bold text-slate-900 bg-slate-50/60 outline-none transition
                  focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-60
                  ${error ? 'border-red-300' : d ? 'border-indigo-300 bg-white' : 'border-slate-200'}`}
              />
            ))}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[0.8125rem]">
          <span className={expired ? 'font-medium text-red-600' : 'text-slate-500'}>
            {expired ? 'This code has expired — send a new one.' : <>Code expires in <span className="font-semibold tabular-nums text-slate-700">{fmt(expiresIn)}</span></>}
          </span>
          <button
            type="button"
            onClick={resend}
            disabled={resendIn > 0 || resending}
            data-testid="otp-resend"
            className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 hover:text-indigo-700 disabled:text-slate-400 disabled:cursor-not-allowed"
          >
            <RotateCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            {resending ? 'Sending…' : resendIn > 0 ? <>Resend in <span className="tabular-nums">{resendIn}s</span></> : 'Resend code'}
          </button>
        </div>

        {error && (
          <div className="sh-callout bg-red-50 border-red-200" role="alert">
            <p className="text-red-700">{error}</p>
          </div>
        )}
        {!error && notice && (
          <div className="sh-callout bg-emerald-50 border-emerald-200" role="status">
            <p className="text-emerald-700">{notice}</p>
          </div>
        )}

        {showRemember && (
          <label className="flex items-start gap-3 p-3 rounded-xl border border-slate-200 bg-slate-50/60 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              data-testid="otp-remember"
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 accent-indigo-600 shrink-0"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-800">Remember this device for 30 days</span>
              <span className="block text-xs text-slate-500">You won’t need a code on this browser. Don’t tick this on a shared computer.</span>
            </span>
          </label>
        )}

        {locked ? (
          <Button type="button" onClick={onBack} className="w-full h-12 rounded-xl text-[0.9375rem]">
            Start again
          </Button>
        ) : (
          <Button
            type="submit"
            data-testid="otp-submit"
            disabled={verifying || code.length !== length || expired}
            className="w-full h-12 rounded-xl text-[0.9375rem]"
          >
            {verifying ? (
              <span className="flex items-center gap-2">
                <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Verifying…
              </span>
            ) : (
              <span className="flex items-center gap-2"><ShieldCheck className="w-[18px] h-[18px]" /> {submitLabel}</span>
            )}
          </Button>
        )}
      </form>

      <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-x-4 gap-y-3 text-sm">
        <button type="button" onClick={onBack} className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 font-medium text-slate-500 hover:text-slate-800 self-start sm:self-auto">
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </button>
        <span className="text-xs text-slate-400 sm:text-right">Can’t find it? Check spam or promotions.</span>
      </div>
    </div>
  );
}
