import React from 'react';
import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { CtaBand, Heading, Layout, PlanCards, usePlans, useSeo } from './components';
import { FAQ } from './content';
import { BRAND } from './brand';

export default function Pricing() {
  useSeo(`Pricing — ${BRAND.name}`, `${BRAND.name} monthly plans, AI credit top-ups and Enterprise options.`);
  const plans = usePlans();
  const { data } = plans;
  const free = data?.signupCredits;
  const ent = data?.enterprise;
  const email = ent?.email || BRAND.email;

  return (
    <Layout>
      <section className="mk-glow pt-16 md:pt-24">
        <div className="mk-wrap">
          <Heading tag="Pricing" title="Choose your AI credits" text="Posting, scheduling, inbox and analytics never use credits." />
          {free && (free.post || free.image) ? (
            <p className="-mt-4 mb-10 text-center font-medium text-slate-700">
              New accounts start free with {free.post} AI posts and {free.image} AI images.
            </p>
          ) : null}
          <PlanCards plans={plans} />
        </div>
      </section>

      {data && (
        <section className="mk-section">
          <div className="mk-wrap grid gap-5 lg:grid-cols-3">
            {ent?.enabled && (
              <div className="rounded-2xl bg-slate-900 p-8 text-white lg:col-span-2">
                <h2 className="text-2xl text-white">{ent.name}</h2>
                <p className="mt-1 text-slate-300">{ent.tagline}</p>
                <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {ent.features.map((f) => <li key={f} className="flex gap-2.5 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />{f}</li>)}
                </ul>
                <p className="mt-6 font-heading text-xl font-bold">Custom pricing</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to="/book-demo" className="mk-btn bg-amber-300 text-slate-900 hover:bg-amber-200">Book a Demo</Link>
                  <a href={`mailto:${email}`} className="mk-btn border border-white/30 text-white hover:bg-white/10">Email {email}</a>
                </div>
              </div>
            )}
            {data.topups.map((t) => (
              <div key={t.id} className="mk-card">
                <h2 className="text-xl">{t.name}</h2>
                <p className="mt-3"><span className="font-heading text-3xl font-bold">₹{Number(t.price).toLocaleString('en-IN')}</span><span className="text-slate-500"> one time</span></p>
                <ul className="mt-4 space-y-2">{t.features.map((f) => <li key={f} className="flex gap-2.5 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{f}</li>)}</ul>
                <p className="mt-4 text-sm text-slate-500">Buy from Credits &amp; plans after signing in.</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mk-section">
        <div className="mk-wrap max-w-3xl">
          <Heading title="Billing questions" />
          {FAQ.slice(2, 4).map(([q, a]) => (
            <div key={q} className="mb-3 rounded-xl border border-slate-200 bg-white px-5 py-4"><h3 className="text-base">{q}</h3><p className="mt-1 text-slate-600">{a}</p></div>
          ))}
        </div>
      </section>
      <CtaBand />
    </Layout>
  );
}
