import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, ShieldCheck, Building2, CalendarHeart, Check, Clapperboard, ClipboardList, Images, Languages, Link2, MessageSquare, Newspaper, PenLine, RefreshCw, Send, Sparkles, Store, Trash2, TrendingUp, UserRound, Users,
} from 'lucide-react';
import { CtaBand, FeatureRow, Heading, Layout, PlanCards, Reveal, usePlans, useSeo } from './components';
import TourPlayer from './TourPlayer';
import MakingOf from './MakingOf';
import { AIStudio, ChannelPicker, HeroShowcase, Marquee, PublishFlow, ScreenGallery, StudioCta } from './HomeShowcase';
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

const HIGHLIGHTS = [
  [TrendingUp, 'Trending topics'],
  [PenLine, 'AI captions'],
  [Images, 'AI images'],
  [Clapperboard, 'AI videos'],
  [Send, '4 platforms at once'],
];

const AI_JOBS = [
  [TrendingUp, 'Finds what to post', 'Trending topics on Google, YouTube, Instagram and Facebook, plus festivals.'],
  [PenLine, 'Writes the post', 'Title, caption and hashtags in your tone, in English, Hindi or Hinglish.'],
  [Images, 'Designs the image', 'Creates a photo in the right shape for each platform, or enhances yours.'],
  [Clapperboard, 'Makes the video', 'Short videos for Reels and Shorts, or 16:9 for YouTube.'],
  [Sparkles, 'Polishes it', 'Improves captions and suggests YouTube tags and categories.'],
  [Send, 'Prepares and schedules', 'The AI Agent turns one sentence into a ready post and books the time you ask.'],
];

const YOU_DO = [
  ['Say what you need', 'Type one sentence, or pick a trend.'],
  ['Review and approve', 'Change anything you like.'],
  ['Click once', 'It goes to every channel you ticked.'],
];

const MULTI = [
  'Facebook Pages, Instagram accounts, YouTube channels and Snapchat in one place',
  'Several images become one Instagram carousel or one Facebook multi-photo post',
  'Format per post: Facebook post, Instagram Reel 9:16, YouTube video and more',
  'Publish now, save a draft or schedule for later',
];

const MORE = [
  [Images, 'Multi-photo posts', 'Several images become one Instagram carousel or one multi-photo Facebook post.'],
  [ClipboardList, 'Publishing audit log', 'See which page each post reached, at what time, with a link to the live post.'],
  [RefreshCw, 'Sync from platforms', 'Bring posts you published elsewhere into your Posts list.'],
  [ShieldCheck, 'You stay in control', 'AI drafts the work. You review and approve before anything goes out.'],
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
  ['Do I need to keep the app open for scheduled posts?', 'No. Scheduled posts publish from our servers at the time you set, even when you are offline.'],
];

export default function Home() {
  useSeo(`${BRAND.name} — AI social media management and scheduling`, 'Create posts with AI, schedule them, reply to comments and track results for Facebook, Instagram and YouTube. Publish to Snapchat too.');
  const plans = usePlans();
  const featured = ['scheduler', 'posts', 'inbox', 'analytics', 'accounts'].map((id) => MODULES.find((m) => m.id === id)).filter(Boolean);

  return (
    <Layout>
      {/* Hero */}
      <section className="mk-glow overflow-hidden pt-14 md:pt-20">
        <div className="mk-wrap text-center">
          <span className="mk-tag"><Sparkles className="h-3.5 w-3.5" />AI posts · images · videos · trends</span>
          <h1 className="mk-h1 mx-auto mt-5 max-w-4xl">Create with AI. <span className="sh-text-grad">Publish everywhere</span> at once.</h1>
          <p className="mk-lead mx-auto mt-5 max-w-2xl">{BRAND.name} finds what is trending, writes the post, makes the image or video and sends it to Facebook, Instagram, YouTube and Snapchat in one click. Then it answers comments and shows what worked.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/register" className="mk-btn sh-btn-gradient">Get Started <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/book-demo" className="mk-btn mk-btn--ghost">Book a Demo</Link>
          </div>
          <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-medium text-slate-600" aria-label="Highlights">
            {HIGHLIGHTS.map(([Icon, label]) => <li key={label} className="inline-flex items-center gap-1.5"><Icon className="h-4 w-4 text-indigo-600" />{label}</li>)}
          </ul>
          <HeroShowcase />
          <p className="mt-4 text-xs text-slate-400">Real product screens.</p>
        </div>
      </section>

      <Marquee />

      {/* What SocialJug does */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="What SocialJug does" title="Your social media team, powered by AI" text={`Posting on every platform every day takes a writer, a designer, a video editor and someone to post and reply. ${BRAND.name} gives you all of them in one workspace. The AI does the busy work; you make the decisions.`} />
          <div className="grid gap-6 lg:grid-cols-12">
            <Reveal className="lg:col-span-8">
              <div className="mk-card h-full !p-6 md:!p-8">
                <p className="text-xs font-bold uppercase tracking-widest text-indigo-600">The AI does</p>
                <ul className="mt-5 grid gap-5 sm:grid-cols-2">
                  {AI_JOBS.map(([Icon, title, text]) => (
                    <li key={title} className="flex gap-3">
                      <span className="sh-icon-tile !h-10 !w-10 shrink-0"><Icon /></span>
                      <span><b className="block text-slate-900">{title}</b><span className="text-sm text-slate-500">{text}</span></span>
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
            <Reveal className="lg:col-span-4">
              <div className="h-full rounded-[var(--radius-lg)] sh-grad-brand p-6 text-white shadow-xl md:p-8">
                <p className="text-xs font-bold uppercase tracking-widest text-white/80">You do</p>
                <ol className="mt-5 space-y-4">
                  {YOU_DO.map(([title, text], i) => (
                    <li key={title} className="flex gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/20 font-bold">{i + 1}</span>
                      <span><b className="block">{title}</b><span className="text-sm text-white/85">{text}</span></span>
                    </li>
                  ))}
                </ol>
                <p className="mt-6 rounded-xl bg-white/15 p-3 text-sm">Nothing is posted without your OK. Scheduled posts go out only at the time you set.</p>
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* Making-of story */}
      <section className="mk-section overflow-hidden bg-gradient-to-b from-white via-indigo-50/40 to-white">
        <div className="mk-wrap">
          <Heading tag="Watch it happen" title="One line in. A finished post — live everywhere." text="This is what happens after you type a single sentence: the AI writes the caption, designs the image, renders the video, and one click puts it on every platform." />
          <MakingOf />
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

      {/* AI Studio */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="AI Studio" title="From a trending topic to a finished post in minutes" text="Trends, captions, images, videos and an AI agent that does it for you — all inside the post you are writing." />
          <AIStudio />
          <StudioCta />
        </div>
      </section>

      {/* Create once, publish everywhere */}
      <section className="mk-section border-y border-slate-200 bg-white">
        <div className="mk-wrap">
          <Heading tag="Multi-platform · multi-channel" title="One click. Every platform. Every channel." text="Write the post once. Tick every Facebook Page, Instagram account, YouTube channel and Snapchat profile you manage, and one click sends it to all of them — now, or at the time you pick." />
          <PublishFlow />
          <Reveal className="mt-16">
            <div className="grid items-center gap-8 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <h3 className="text-2xl">7 channels, 1 click</h3>
                <p className="mk-lead mt-3">An agency with two cafés, three Instagram accounts, a YouTube channel and Snapchat used to post the same offer seven times. With {BRAND.name} it is one post and one click — and every channel gets its own delivery status and live link.</p>
                <ul className="mt-5 space-y-2.5">
                  {MULTI.map((p) => <li key={p} className="flex gap-2.5 text-slate-700"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" />{p}</li>)}
                </ul>
              </div>
              <div className="min-w-0 lg:col-span-7">
                <ChannelPicker />
              </div>
            </div>
          </Reveal>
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

      {/* Screen gallery */}
      <section className="mk-section bg-white">
        <div className="mk-wrap">
          <Heading tag="Look inside" title="Every screen, built to save you time" text="Real screens from the app. Click a tab to see each part." />
          <ScreenGallery />
        </div>
      </section>

      {/* Product tour */}
      <section className="mk-section pt-0 md:pt-0">
        <div className="mk-wrap">
          <Heading tag="Product tour" title="See it in under a minute" text="It plays on its own. Pick any chapter to jump straight to it. No sound needed." />
          <Reveal className="mx-auto max-w-5xl"><TourPlayer /></Reveal>
        </div>
      </section>

      {/* Features with real screens */}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading tag="After you publish" title="Plan, track, reply and measure" text="A closer look at the screens you will use every day." />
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
