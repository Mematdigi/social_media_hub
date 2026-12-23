import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Building2, CalendarCheck, CalendarHeart, CheckCircle2, ClipboardList, Images,
  Languages, Layers, Link2, MessageSquare, Newspaper, PenLine, RefreshCw, Send, ShieldCheck, Store,
  Trash2, TrendingUp, UserRound, Users,
} from 'lucide-react';
import { CtaBand, FeatureRow, Heading, Layout, PlanCards, Reveal, Shot, usePlans, useSeo } from './components';
import TourPlayer from './TourPlayer';
import { FAQ, INSIGHTS_FROM, MODULES, PUBLISH_TO } from './content';
import { BRAND } from './brand'; 

// Every line below describes something the app does today.

const FACTS = [
  [String(PUBLISH_TO.length), 'platforms to publish to', PUBLISH_TO.join(' · ')],
  [String(INSIGHTS_FROM.length), 'platforms in one inbox', INSIGHTS_FROM.join(' · ')],
  ['7 · 30 · 90', 'day analytics', 'Followers, reach and engagement'],
  ['0', 'credits for posting', 'Posting, scheduling, inbox and analytics are free to use'],
];

const STEPS = [
  [Link2, 'Connect your channels', 'Sign in with Facebook, Instagram, YouTube or Snapchat. Add as many pages and profiles as you manage.'],
  [PenLine, 'Create with AI', 'Ask the AI Agent for a post, or write your own. Captions, hashtags, images and short videos in your tone and language.'],
  [Send, 'Publish or schedule', 'Pick the channels, then publish now or set a time. One post goes to every channel you tick.'],
  [MessageSquare, 'Reply and measure', 'Answer comments from one inbox and see which posts bring followers and engagement.'],
];

const BENEFITS = [
  [Layers, 'One place, fewer tabs', 'Create, schedule, reply and measure without jumping between platform apps.'],
  [CalendarCheck, 'Stay consistent', 'Plan weeks ahead and let scheduled posts publish on their own.'],
  [CheckCircle2, 'You keep control', 'AI drafts the work. You review and approve before anything goes out.'],
  [ShieldCheck, 'Safer sign-in', 'Email verification codes protect your account.'],
];

const MORE = [
  [Images, 'Multi-photo posts', 'Several images become one Instagram carousel or one multi-photo Facebook post.'],
  [ClipboardList, 'Publishing audit log', 'See which page each post reached, at what time, with a link to the live post.'],
  [RefreshCw, 'Sync from platforms', 'Bring posts you published elsewhere into your Posts list.'],
  [TrendingUp, 'Trending topics', 'See what is trending, then turn a topic into a post with one click.'],
  [CalendarHeart, 'Festival and event ideas', 'Upcoming occasions with content ideas ready to use.'],
  [Languages, 'Your tone and language', 'Write in English, Hindi or Hinglish, in the tone that fits your brand.'],
  [BadgeCheck, 'Official platform sign-in', 'Accounts connect through each platform\u2019s own login. We never see your social passwords.'],
  [Trash2, 'Media clean-up', 'Choose how long uploaded files stay on the server after publishing.'],
  [Users, 'Several pages per account', 'Manage many Facebook Pages, Instagram accounts and YouTube channels side by side.'],
];

const FOR_WHO = [
  [UserRound, 'Creators', 'Keep a steady posting rhythm without living inside five apps.'],
  [Store, 'Small businesses', 'Offers, festivals and updates written by AI, approved by you, posted on time.'],
  [Building2, 'Agencies', 'Many client pages in one account, each with its own schedule and results.'],
  [Newspaper, 'Media publishers', 'Push stories to every page fast and see what your audience reads.'],
];

const MORE_FAQ = [
  ['Can I post several photos in one post?', 'Yes. Add two or more images and they go out as an Instagram carousel and a multi-photo Facebook post.'],
  ['Can I manage more than one Facebook Page or Instagram account?', 'Yes. Connect as many pages, profiles and channels as you manage, and pick which ones each post goes to.'],
  ['Do I need to keep the app open for scheduled posts?', 'No. Scheduled posts publish from our servers at the time you set, even when you are offline.'],
];

export default function Home() {
  useSeo(`${BRAND.name} — AI social media management and scheduling`, 'Create posts with AI, schedule them, reply to comments and track results for Facebook, Instagram and YouTube. Publish to Snapchat too.');
  const plans = usePlans();
  const featured = ['agent', 'scheduler', 'posts', 'inbox', 'analytics', 'accounts'].map((id) => MODULES.find((m) => m.id === id)).filter(Boolean);

  return (
    <Layout>
      {/* Hero */}
      <section className="mk-glow pt-14 md:pt-20">
        <div className="mk-wrap text-center">
          <span className="mk-tag">AI Agent · Scheduler · Inbox · Analytics</span>
          <h1 className="mk-h1 mx-auto mt-5 max-w-4xl">Your social media, <span className="sh-text-grad">planned and published</span> from one place</h1>
          <p className="mk-lead mx-auto mt-5 max-w-2xl">{BRAND.name} helps you create posts with AI, schedule them across every channel, answer comments in one inbox and see what works.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="mk-btn sh-btn-gradient">Get Started <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/book-demo" className="mk-btn mk-btn--ghost">Book a Demo</Link>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-2" aria-label="Publishes to">
            {PUBLISH_TO.map((p) => <li key={p} className="sh-chip">{p}</li>)}
          </ul>
          <Shot name="dashboard" eager alt={`${BRAND.name} dashboard with post totals, AI assistant and smart suggestions`} className="mx-auto mt-12 max-w-5xl text-left" />
          <p className="mt-3 text-xs text-slate-400">Real product screens.</p>
        </div>
      </section>

      {/* Quick facts */}
      <section className="pt-14">
        <div className="mk-wrap grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FACTS.map(([value, label, note]) => (
            <div key={label} className="mk-card text-center">
              <p className="font-heading text-4xl font-bold sh-text-grad">{value}</p>
              <p className="mt-1 font-semibold text-slate-800">{label}</p>
              <p className="mt-1 text-sm text-slate-500">{note}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="How it works" title="From idea to published in four steps" text="No design tools or copy-paste between apps. Everything happens in one place." />
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([Icon, title, text], i) => (
              <Reveal key={title}>
                <li className="mk-card h-full">
                  <div className="flex items-center justify-between">
                    <span className="sh-icon-tile"><Icon /></span>
                    <span className="font-heading text-3xl font-bold text-slate-200" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  </div>
                  <h3 className="mt-4 text-lg">{title}</h3>
                  <p className="mt-2 text-sm text-slate-500">{text}</p>
                </li>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      {/* Product tour */}
      <section className="mk-section pt-0 md:pt-0">
        <div className="mk-wrap">
          <Heading tag="Product tour" title="See it in under a minute" text="It plays on its own. Pick any chapter to jump straight to it. No sound needed." />
          <Reveal className="mx-auto max-w-5xl"><TourPlayer /></Reveal>
        </div>
      </section>

      {/* Benefits */}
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

      {/* Features with real screens */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="Features" title="Everything between an idea and its results" text="A closer look at the screens you will use every day." />
          <div className="space-y-20 md:space-y-28">
            {featured.map((m, i) => <FeatureRow key={m.id} module={m} flip={i % 2 === 1} />)}
          </div>
        </div>
      </section>

      {/* Also included */}
      <section className="mk-section bg-white">
        <div className="mk-wrap">
          <Heading tag="Also included" title="The small things that save hours" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map(([Icon, title, text]) => (
              <div key={title} className="mk-card">
                <span className="sh-icon-tile"><Icon /></span>
                <h3 className="mt-4 text-lg">{title}</h3>
                <p className="mt-2 text-sm text-slate-500">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-10 text-center"><Link to="/features" className="mk-btn mk-btn--ghost">See all features <ArrowRight className="h-4 w-4" /></Link></p>
        </div>
      </section>

      {/* Who it's for */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="Who it's for" title={`Made for everyone who posts for a living`} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FOR_WHO.map(([Icon, title, text]) => (
              <div key={title} className="mk-card">
                <span className="sh-icon-tile"><Icon /></span>
                <h3 className="mt-4 text-lg">{title}</h3>
                <p className="mt-2 text-sm text-slate-500">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="mk-section bg-white">
        <div className="mk-wrap">
          <Heading tag="Pricing" title="Monthly plans with AI credits" text="Posting, scheduling, inbox and analytics never use credits." />
          <PlanCards plans={plans} />
          <p className="mt-8 text-center"><Link to="/pricing" className="font-semibold text-indigo-600">Compare plans, top-ups and Enterprise →</Link></p>
        </div>
      </section>

      {/* FAQ */}
      <section className="mk-section">
        <div className="mk-wrap max-w-3xl">
          <Heading title="Questions people ask" />
          <div className="space-y-3">
            {[...FAQ, ...MORE_FAQ].map(([q, a]) => (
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
