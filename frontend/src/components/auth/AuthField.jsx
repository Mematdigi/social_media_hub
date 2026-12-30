// One box on the Sign in / Sign up forms: icon, live tick when the value is fine, error or hint,
// and for passwords a show/hide button and a Caps Lock warning
import React, { useState } from 'react';
import { Check, Eye, EyeOff } from 'lucide-react';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

export const AuthField = ({ id, label, icon: Icon, type = 'text', value, onChange, error, hint, valid, ...props }) => {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const isPassword = type === 'password';
  const note = error || (caps && 'Caps Lock is on') || hint;
  const checkCaps = (e) => { if (isPassword) setCaps(Boolean(e.getModifierState?.('CapsLock'))); };

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="group relative">
        <span className={`pointer-events-none absolute left-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-lg transition-colors
          ${error ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600 group-focus-within:bg-indigo-600 group-focus-within:text-white'}`}>
          <Icon className="h-[18px] w-[18px]" />
        </span>
        <Input
          id={id}
          type={isPassword && shown ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={checkCaps}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          aria-invalid={Boolean(error)}
          aria-describedby={note ? `${id}-note` : undefined}
          className={`h-12 bg-white pl-14 pr-12 ${error ? 'border-red-400 focus-visible:border-red-500 focus-visible:ring-red-500/15' : 'border-slate-300'}`}
          {...props}
        />
        {isPassword ? (
          <button
            type="button"
            onClick={() => setShown(!shown)}
            aria-label={shown ? 'Hide password' : 'Show password'}
            className="absolute right-0.5 top-0.5 inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:text-slate-900"
          >
            {shown ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        ) : valid && !error && (
          <span className="pointer-events-none absolute right-3.5 top-3.5 grid h-5 w-5 place-items-center rounded-full bg-emerald-600 text-white">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        )}
      </div>
      {note && <p id={`${id}-note`} className={`text-[0.8125rem] ${error ? 'font-medium text-red-600' : caps ? 'font-medium text-amber-700' : 'text-slate-600'}`}>{note}</p>}
    </div>
  );
};

// ── Password strength (advice only: the rule is still 6 characters) ──────────
const LEVELS = [
  { text: 'Too short. Use at least 6 characters.', bar: 'bg-red-500' },
  { text: 'Weak. Add numbers, capitals or symbols.', bar: 'bg-red-500' },
  { text: 'Fair. A few more characters will help.', bar: 'bg-amber-500' },
  { text: 'Good password', bar: 'bg-emerald-500' },
  { text: 'Strong password', bar: 'bg-emerald-600' },
];
export const passwordLevel = (p) => {
  if (p.length < 6) return 0;
  if (new Set(p).size < 4) return 1; // "aaaaaa", "121212"
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  return Math.min(4, Math.max(1, (p.length >= 8 ? 1 : 0) + (p.length >= 12 ? 1 : 0) + kinds - 1));
};

export const PasswordStrength = ({ value }) => {
  const level = passwordLevel(value);
  const filled = value ? Math.max(1, level) : 0;
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`h-1.5 rounded-full transition-colors duration-300 ${n <= filled ? LEVELS[level].bar : 'bg-slate-200'}`} />
        ))}
      </div>
      <p role="status" className="text-[0.8125rem] text-slate-600">{value ? LEVELS[level].text : 'At least 6 characters'}</p>
    </div>
  );
};
