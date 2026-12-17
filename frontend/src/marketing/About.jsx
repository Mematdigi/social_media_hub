import React from 'react';
import { CtaBand, Heading, Layout, Reveal, Shot, useSeo } from './components';
import { BRAND } from './brand';

const PROBLEMS = [
  ['Too many apps', 'Every platform has its own composer, inbox and reports.', 'One dashboard for your connected pages and channels.'],
  ['Irregular posting', 'Without a plan, days get missed.', 'A calendar with automatic publishing.'],
  ['Slow content', 'Writing and designing every post takes hours.', 'An AI Agent that drafts captions, images and videos for your approval.'],
  ['Missed comments', 'Questions sit unanswered across accounts.', 'Comments from Facebook, Instagram and YouTube in one inbox.'],
  ['Unclear results', 'Numbers are scattered.', 'Followers, reach and engagement side by side.'],
];

const ADVANTAGES = [
  ['Pay for the AI you use', 'Everyday posting and scheduling do not consume credits.'],
  ['Built for India', 'Prices in rupees, Razorpay payments with UPI, and festival content ideas.'],
  ['Trends next to your editor', 'See what people are searching and watching before you write.'],
];

export default function About() {
  useSeo(`About ${BRAND.name}`, `Why ${BRAND.name} exists and the social media problems it solves for businesses and creators.`);
  return (
    <Layout>
      <section className="mk-glow mk-section">
        <div className="mk-wrap max-w-3xl text-center">
          <span className="mk-tag">About</span>
          <h1 className="mk-h1 mt-5">Social media work, without the juggling</h1>
          <p className="mk-lead mt-5">{BRAND.name} is a social media management platform from {BRAND.company}. It brings creating, scheduling, replying and reporting into one workspace.</p>
        </div>
      </section>

      <section className="mk-wrap grid gap-5 md:grid-cols-2">
        {[['Our vision', 'Any business can show up online consistently, whatever the size of its team.'], ['Our mission', 'Make publishing and replying simple, use AI for the repetitive work, and leave the final say with you.']].map(([t, x]) => (
          <div key={t} className="mk-card !p-8"><h2 className="text-2xl">{t}</h2><p className="mk-lead mt-3">{x}</p></div>
        ))}
      </section>

      <section className="mk-section">
        <div className="mk-wrap">
          <Heading title="Problems we solve" />
          <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {PROBLEMS.map(([title, before, after]) => (
              <div key={title} className="grid gap-2 p-5 md:grid-cols-3 md:gap-6 md:p-6">
                <h3 className="text-lg">{title}</h3>
                <p className="text-slate-500">{before}</p>
                <p className="font-medium text-slate-800">{after}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section bg-white">
        <div className="mk-wrap grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h2 className="mk-h2">Why teams choose it</h2>
            {ADVANTAGES.map(([t, x]) => (
              <div key={t} className="mt-6 border-l-2 border-indigo-400 pl-4"><h3 className="text-lg">{t}</h3><p className="mt-1 text-slate-500">{x}</p></div>
            ))}
          </div>
          <Reveal><Shot name="dashboard" alt={`${BRAND.name} dashboard`} /></Reveal>
        </div>
      </section>
      <div className="pt-20"><CtaBand /></div>
    </Layout>
  );
}
