import React from 'react';
import { Building2, HeartHandshake, IndianRupee, Lock, Mail, MapPin, ShieldCheck, Sparkles, Target, Eye } from 'lucide-react';
import { CtaBand, Heading, Layout, Reveal, Shot, useSeo } from './components';
import { BRAND } from './brand';
import { PUBLISH_TO } from './content';

const PROBLEMS = [
  ['Too many apps', 'Every platform has its own composer, inbox and reports, so one post means five logins.', 'One dashboard for every connected page, account and channel.'],
  ['The same post, again and again', 'The same offer is copied into Facebook, Instagram and YouTube one by one.', 'Tick every channel and publish with one click.'],
  ['Slow content', 'Writing, designing and editing video for every post takes hours.', 'AI writes captions, creates images and videos, and suggests hashtags.'],
  ['Not knowing what to post', 'Ideas run out and festivals sneak up on you.', 'Trending topics and festival ideas right inside the editor.'],
  ['Irregular posting', 'Without a plan, days get missed.', 'A calendar with automatic publishing, even when you are offline.'],
  ['Missed comments', 'Questions sit unanswered across accounts.', 'Comments from Facebook, Instagram and YouTube in one inbox.'],
  ['Unclear results', 'Numbers are scattered across apps.', 'Followers, reach and engagement side by side.'],
];

const BELIEFS = [
  [Sparkles, 'AI does the busy work', 'Finding topics, writing, designing and resizing are jobs for software. Your time is better spent on your business.'],
  [HeartHandshake, 'You keep the final say', 'The AI drafts; you approve. Nothing is posted without your OK, and scheduled posts go out only when you said.'],
  [Lock, 'Your accounts stay yours', 'We connect through each platform’s official sign-in. We never see or store your social media passwords.'],
  [IndianRupee, 'Built for India', 'Rupee pricing, Razorpay with UPI, GST invoices, Hindi and Hinglish captions, and Indian festival ideas.'],
  [ShieldCheck, 'Honest pricing', 'Posting, scheduling, the inbox and analytics never use credits. You only pay for the AI you use.'],
];

export default function About() {
  useSeo(`About ${BRAND.name}`, `Why ${BRAND.name} exists, what it does and the company behind it.`);
  return (
    <Layout>
      <section className="mk-glow mk-section">
        <div className="mk-wrap max-w-3xl text-center">
          <span className="mk-tag">About</span>
          <h1 className="mk-h1 mt-5">Social media work, <span className="sh-text-grad">without the juggling</span></h1>
          <p className="mk-lead mt-5">{BRAND.name} is an AI social media platform from {BRAND.company}. It finds what to post, writes it, designs it, publishes it to {PUBLISH_TO.join(', ')} in one click, answers comments and shows you what worked — all in one workspace.</p>
        </div>
      </section>

      {/* Story */}
      <section className="mk-wrap grid items-center gap-10 lg:grid-cols-2">
        <Reveal>
          <h2 className="mk-h2">Why we built it</h2>
          <p className="mk-lead mt-4">We run social media for brands and media pages ourselves. Every day meant the same routine: look for a topic, write a caption, make an image, resize it, then post it page by page on every platform — and come back later to answer comments in five different apps.</p>
          <p className="mk-lead mt-4">So we built the tool we wanted: one place where AI handles the repetitive parts and one click publishes everywhere. {BRAND.name} now runs our own pages every day, and we open it up so any business, creator or agency can work the same way.</p>
        </Reveal>
        <Reveal><Shot name="publish" alt="Destinations: tick every page and channel, then publish now or schedule" /></Reveal>
      </section>

      <section className="mk-section">
        <div className="mk-wrap grid gap-5 md:grid-cols-2">
          {[[Eye, 'Our vision', 'Every business can show up online every day, consistently, whatever the size of its team.'], [Target, 'Our mission', 'Make creating and publishing simple, let AI do the repetitive work, and always leave the final say with you.']].map(([Icon, t, x]) => (
            <div key={t} className="mk-card !p-8"><span className="sh-icon-tile"><Icon /></span><h2 className="mt-4 text-2xl">{t}</h2><p className="mk-lead mt-3">{x}</p></div>
          ))}
        </div>
      </section>

      <section className="mk-section pt-0 md:pt-0">
        <div className="mk-wrap">
          <Heading tag="Before and after" title="Problems we solve" />
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="hidden bg-slate-50 px-6 py-3 text-xs font-bold uppercase tracking-widest text-slate-500 md:grid md:grid-cols-3 md:gap-6"><span>Problem</span><span>Without {BRAND.name}</span><span>With {BRAND.name}</span></div>
            <div className="divide-y divide-slate-200">
              {PROBLEMS.map(([title, before, after]) => (
                <div key={title} className="grid gap-2 p-5 md:grid-cols-3 md:gap-6 md:px-6">
                  <h3 className="text-lg">{title}</h3>
                  <p className="text-slate-500">{before}</p>
                  <p className="font-medium text-slate-800">{after}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mk-section bg-white">
        <div className="mk-wrap">
          <Heading tag="What we believe" title="How we build it" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {BELIEFS.map(([Icon, t, x]) => (
              <div key={t} className="mk-card"><span className="sh-icon-tile"><Icon /></span><h3 className="mt-4 text-lg">{t}</h3><p className="mt-2 text-sm text-slate-500">{x}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="mk-section">
        <div className="mk-wrap grid items-center gap-10 lg:grid-cols-2">
          <Reveal><Shot name="create" alt="Create post with trending topics and AI suggestions" /></Reveal>
          <div>
            <h2 className="mk-h2">The company behind it</h2>
            <p className="mk-lead mt-4">{BRAND.name} is built and run by Memat Digi Private Limited, a digital media and technology company based in New Delhi.</p>
            <ul className="mt-6 space-y-3 text-slate-700">
              <li className="flex gap-3"><Building2 className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />MEMAT DIGI PRIVATE LIMITED · GSTIN 07AAMCM3850H1ZA</li>
              <li className="flex gap-3"><MapPin className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />First Floor, Back Side Portion, GI-34, Tofeie Factory, Lawrence Road Industrial Area, New Delhi, Delhi 110035</li>
              <li className="flex gap-3"><Mail className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" /><a href={`mailto:${BRAND.email}`} className="font-semibold text-indigo-600">{BRAND.email}</a></li>
            </ul>
          </div>
        </div>
      </section>
      <CtaBand />
    </Layout>
  );
}
