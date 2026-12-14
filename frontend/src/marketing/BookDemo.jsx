import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Layout, useSeo } from './components';
import api from '../services/api';
import { BRAND } from './brand';

const EMPTY = { name: '', email: '', phone: '', company: '', date: '', time: '', website: '' };
const FIELDS = [
  ['name', 'Full name', 'text', 'name'],
  ['email', 'Work email', 'email', 'email'],
  ['phone', 'Phone number', 'tel', 'tel'],
  ['company', 'Company name', 'text', 'organization'],
  ['date', 'Preferred date', 'date', 'off'],
  ['time', 'Preferred time', 'time', 'off'],
];

const pad = (n) => String(n).padStart(2, '0');
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const validate = (f) => {
  const e = {};
  if (f.name.trim().length < 2) e.name = 'Enter your name';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  const digits = f.phone.replace(/\D/g, '');
  if (!/^[+\d\s()-]+$/.test(f.phone) || digits.length < 8 || digits.length > 15) e.phone = 'Enter a valid phone number';
  if (!f.company.trim()) e.company = 'Enter your company name';
  if (!f.date) e.date = 'Pick a date';
  if (!f.time) e.time = 'Pick a time';
  if (f.date && f.time && new Date(`${f.date}T${f.time}`) <= new Date()) e.date = 'Pick a date and time in the future';
  return e;
};

export default function BookDemo() {
  useSeo(`Book a Demo — ${BRAND.name}`, `Book a walkthrough of ${BRAND.name} at a time that suits you.`);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [failure, setFailure] = useState('');

  const change = (e) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setErrors((x) => ({ ...x, [name]: undefined }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const found = validate(form);
    setErrors(found);
    setFailure('');
    if (Object.keys(found).length) {
      document.getElementById(`demo-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setStatus('sending');
    try {
      await api.post('/public/demo', { ...form, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }, { timeout: 30000 });
      setStatus('sent');
    } catch (error) {
      setStatus('idle');
      setFailure(error.response?.data?.detail || `We could not send your request. Please email ${BRAND.email}.`);
    }
  };

  return (
    <Layout>
      <section className="mk-glow mk-section">
        <div className="mk-wrap grid gap-10 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <span className="mk-tag">Book a Demo</span>
            <h1 className="mk-h2 mt-4">See {BRAND.name} with your own use case</h1>
            <p className="mk-lead mt-4">Tell us when suits you. We will contact you to confirm the time.</p>
            <ul className="mt-6 space-y-3 text-slate-700">
              {['Connecting your pages and channels', 'Creating a post with the AI Agent', 'Scheduling, inbox and analytics', 'Which plan fits you'].map((x) => (
                <li key={x} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />{x}</li>
              ))}
            </ul>
          </div>

          <div className="mk-card !p-6 sm:!p-8 lg:col-span-3 hover:!transform-none">
            {status === 'sent' ? (
              <div className="py-12 text-center" role="status">
                <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                <h2 className="mt-4 text-2xl">Request received</h2>
                <p className="mt-2 text-slate-600">We will contact you at {form.email} to confirm your demo.</p>
                <button type="button" className="mk-btn mk-btn--ghost mt-6" onClick={() => { setForm(EMPTY); setStatus('idle'); }}>Send another request</button>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
                {FIELDS.map(([name, label, type, autoComplete]) => (
                  <div key={name}>
                    <label htmlFor={`demo-${name}`} className="mb-1.5 block text-sm font-semibold text-slate-700">{label}</label>
                    <input
                      id={`demo-${name}`} name={name} type={type} autoComplete={autoComplete} className="mk-input"
                      value={form[name]} onChange={change} maxLength={120}
                      min={type === 'date' ? localDay(new Date()) : undefined}
                      aria-invalid={Boolean(errors[name])} aria-describedby={errors[name] ? `demo-${name}-error` : undefined}
                    />
                    {errors[name] && <p id={`demo-${name}-error`} className="mt-1 text-sm font-medium text-red-600">{errors[name]}</p>}
                  </div>
                ))}
                {/* Honeypot: people never see it, simple bots fill it */}
                <input type="text" name="website" value={form.website} onChange={change} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px]" />
                {failure && <p className="sm:col-span-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{failure}</p>}
                <button type="submit" disabled={status === 'sending'} className="mk-btn sh-btn-gradient disabled:opacity-60 sm:col-span-2">
                  {status === 'sending' ? 'Sending…' : 'Request demo'}
                </button>
                <p className="text-xs text-slate-400 sm:col-span-2">We use these details only to arrange your demo. <a href="/privacy-policy" className="underline">Privacy Policy</a></p>
              </form>
            )}
          </div>
        </div>
      </section>
    </Layout>
  );
}
