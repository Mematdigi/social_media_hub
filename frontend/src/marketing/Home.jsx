import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarCheck, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import { CtaBand, FeatureRow, Heading, Layout, PlanCards, Reveal, Shot, usePlans, useSeo } from './components';
import TourPlayer from './TourPlayer';
import { FAQ, MODULES, PUBLISH_TO } from './content';
import { BRAND } from './brand';

const BENEFITS = [
  [Layers, 'One place, fewer tabs', 'Create, schedule, reply and measure without jumping between platform apps.'],
  [CalendarCheck, 'Stay consistent', 'Plan weeks ahead and let scheduled posts publish on their own.'],
  [CheckCircle2, 'You keep control', 'AI drafts the work. You review and approve before anything goes out.'],
  [ShieldCheck, 'Safer sign-in', 'Email verification codes protect your account.'],
];

export default function Home() {
  useSeo(`${BRAND.name} — AI social media management and scheduling`, 'Create posts with AI, schedule them, reply to comments and track results for Facebook, Instagram and YouTube. Publish to Snapchat too.');
  const plans = usePlans();
  const featured = ['agent', 'scheduler', 'inbox', 'analytics'].map((id) => MODULES.find((m) => m.id === id));

  return (
    <Layout>
      <section className="mk-glow pt-14 md:pt-20">
        <div className="mk-wrap text-center">
          <span className="mk-tag">AI Agent · Scheduler · Inbox · Analytics</span>
          <h1 className="mk-h1 mx-auto mt-5 max-w-4xl">Your social media, <span className="sh-text-grad">planned and published</span> from one place</h1>
          <p className="mk-lead mx-auto mt-5 max-w-2xl">{BRAND.name} helps you create posts with AI, schedule them, answer comments and see what works.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="mk-btn sh-btn-gradient">Get Started <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/book-demo" className="mk-btn mk-btn--ghost">Book a Demo</Link>
          </div>
          <p className="mt-4 text-sm text-slate-500">Publishes to {PUBLISH_TO.join(' · ')}</p>
          <Shot name="dashboard" eager alt={`${BRAND.name} dashboard with post totals, AI assistant and smart suggestions`} className="mx-auto mt-12 max-w-5xl text-left" />
          <p className="mt-3 text-xs text-slate-400">Real product screens, shown with sample data.</p>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="Product tour" title="See it in under a minute" text="It plays on its own. Pick any chapter to jump straight to it. No sound needed." />
          <Reveal className="mx-auto max-w-5xl"><TourPlayer /></Reveal>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white py-14">
        <div className="mk-wrap grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map(([Icon, title, text]) => (
            <div key={title} className="mk-card">
              <span className="sh-icon-tile"><Icon /></span>
              <h3 className="mt-4 text-lg">{title}</h3>
              <p className="mt-2 text-sm text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap space-y-20 md:space-y-28">
          {featured.map((m, i) => <FeatureRow key={m.id} module={m} flip={i % 2 === 1} />)}
          <p className="text-center"><Link to="/features" className="mk-btn mk-btn--ghost">See all features <ArrowRight className="h-4 w-4" /></Link></p>
        </div>
      </section>

      <section className="mk-section bg-white">
        <div className="mk-wrap">
          <Heading tag="Pricing" title="Monthly plans with AI credits" text="Posting, scheduling, inbox and analytics never use credits." />
          <PlanCards plans={plans} />
          <p className="mt-8 text-center"><Link to="/pricing" className="font-semibold text-indigo-600">Compare plans, top-ups and Enterprise →</Link></p>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap max-w-3xl">
          <Heading title="Questions people ask" />
          <div className="space-y-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="rounded-xl border border-slate-200 bg-white px-5 py-4">
                <summary className="cursor-pointer font-semibold">{q}</summary>
                <p className="mt-2 text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <CtaBand />
    </Layout>
  );
}
