// marketing/HomeShowcase.jsx — animated pieces of the home page
// • HeroShowcase  — real "Create post" screen with floating, animated AI cards around it
// • Marquee       — scrolling strip of things people create
// • AIStudio      — tabs (auto-play): trending topics, AI post writer, AI images, AI videos, caption enhancer, AI agent
// • PublishFlow   — one post flowing out to every platform at once
// Every animation stops when the visitor has "Reduce motion" turned on.
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight, Bot, Check, Clapperboard, Flame, ImagePlus, Pause, PenLine, Play, RotateCcw, Sparkles, TrendingUp, Volume2, VolumeX, Wand2,
} from 'lucide-react';
import { PlatformIcon } from '../components/accounts/PlatformIcon';
import api from '../services/api';

// ── Live trends (Google Trends India, from our backend; cached on the server) ─
const FALLBACK_TRENDS = [
  { title: 'New Year 2027', traffic: '1M+', picture: '/marketing/post-newyear.webp', source: 'Festival', headline: 'Countdown parties, offers and wishes' },
  { title: 'Christmas offers', traffic: '500K+', picture: '/marketing/post-xmas.webp', source: 'Festival', headline: 'Gifts, décor and holiday menus' },
  { title: 'Winter recipes', traffic: '200K+', picture: '/marketing/post-chai.webp', source: 'Food', headline: 'Masala chai, soups and sweets' },
  { title: 'Coffee lovers', traffic: '100K+', picture: '/marketing/post-latte.webp', source: 'Lifestyle', headline: 'Latte art and winter blends' },
];
let trendsPromise = null; // one request per page view, shared by every component
const useLiveTrends = () => {
  const [state, setState] = useState({ trends: FALLBACK_TRENDS, festivals: [], live: false });
  useEffect(() => {
    let alive = true;
    trendsPromise = trendsPromise || api.get('/public/trends', { timeout: 12000 }).then((r) => r.data).catch(() => null);
    trendsPromise.then((d) => {
      if (alive && d?.trends?.length) setState({ trends: d.trends, festivals: d.festivals || [], live: true });
    });
    return () => { alive = false; };
  }, []);
  return state;
};

// A screenshot from /public/marketing at its own size
export const Pic = ({ name, alt, w, h, eager, className = '' }) => (
  <img
    src={`/marketing/${name}-1600.webp`}
    srcSet={`/marketing/${name}-800.webp 800w, /marketing/${name}-1600.webp 1600w`}
    sizes="(min-width: 1024px) 760px, 100vw"
    width={w} height={h} alt={alt}
    loading={eager ? 'eager' : 'lazy'} decoding="async"
    className={`block h-auto w-full ${className}`}
  />
);

const PLATFORMS = [
  ['facebook', 'Facebook Page'],
  ['instagram', 'Instagram'],
  ['youtube', 'YouTube'],
  ['snapchat', 'Snapchat'],
];

// Gentle up-and-down float for the hero cards
const useFloat = (delay = 0, distance = 8) => {
  const reduce = useReducedMotion();
  return reduce ? {} : { animate: { y: [0, -distance, 0] }, transition: { duration: 6, repeat: Infinity, ease: 'easeInOut', delay } };
};

const FloatCard = ({ className, delay, children }) => {
  const float = useFloat(delay);
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.92 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: 0.3 + delay / 3 }}
      className={`absolute z-10 hidden lg:block ${className}`}
    >
      <motion.div {...float} className="mk-float rounded-2xl border border-white/70 bg-white/90 p-3.5 shadow-xl backdrop-blur">{children}</motion.div>
    </motion.div>
  );
};

// ── Hero video ───────────────────────────────────────────────────────────────
// Plays by itself. Browsers only allow sound after the visitor clicks, so it tries
// with sound first and, if blocked, plays muted with a big "Turn on sound" button.
// Pauses when scrolled out of view. With "Reduce motion" on, it waits for a click.
const VIDEO = '/marketing/socialjug-intro.mp4';
const POSTER = '/marketing/socialjug-intro-poster.webp';

export const HeroVideo = () => {
  const ref = useRef(null);
  const reduce = useReducedMotion();
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [progress, setProgress] = useState(0);
  const userPaused = useRef(false);

  // First play: try with sound, fall back to muted
  useEffect(() => {
    const v = ref.current;
    if (!v || reduce) return;
    v.muted = false;
    v.play().then(() => setMuted(false)).catch(() => {
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {});
    });
  }, [reduce]);

  // Pause off-screen, resume on-screen (unless the visitor paused it)
  useEffect(() => {
    const v = ref.current;
    if (!v || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) v.pause();
      else if (!userPaused.current && !reduce && !v.ended) v.play().catch(() => {});
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, [reduce]);

  const toggleSound = () => {
    const v = ref.current;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (!v.muted && (v.paused || v.ended)) { if (v.ended) v.currentTime = 0; userPaused.current = false; v.play().catch(() => {}); }
  };
  const togglePlay = () => {
    const v = ref.current;
    if (v.ended) v.currentTime = 0;
    if (v.paused) { userPaused.current = false; v.play().catch(() => {}); } else { userPaused.current = true; v.pause(); }
  };
  const seek = (e) => {
    const v = ref.current;
    const r = e.currentTarget.getBoundingClientRect();
    if (v.duration) v.currentTime = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * v.duration;
  };

  return (
    <div className="mk-hero-video">
      <video
        ref={ref} src={VIDEO} poster={POSTER} playsInline preload="metadata" muted={muted}
        onClick={togglePlay}
        onPlay={() => { setPlaying(true); setEnded(false); }}
        onPause={() => setPlaying(false)}
        onEnded={() => { setEnded(true); setPlaying(false); }}
        onTimeUpdate={(e) => setProgress(e.currentTarget.duration ? e.currentTarget.currentTime / e.currentTarget.duration : 0)}
        aria-label="SocialJug in 2 minutes: AI posts, images, videos, scheduling and publishing to every platform"
      />

      {muted && playing && (
        <button type="button" onClick={toggleSound} className="mk-hero-video__sound">
          <Volume2 className="h-5 w-5" />Turn on sound
        </button>
      )}
      {!playing && (
        <button type="button" onClick={togglePlay} className="mk-hero-video__big" aria-label={ended ? 'Watch again' : 'Play video'}>
          {ended ? <RotateCcw className="h-7 w-7" /> : <Play className="h-8 w-8 translate-x-0.5" />}
        </button>
      )}

      <div className="mk-hero-video__bar">
        <button type="button" onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}</button>
        <div className="mk-hero-video__track" onClick={seek} role="presentation"><b style={{ transform: `scaleX(${progress})` }} /></div>
        <button type="button" onClick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'}>{muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}</button>
      </div>
    </div>
  );
};

// ── Hero ─────────────────────────────────────────────────────────────────────
export const HeroShowcase = () => (
  <div className="relative isolate mx-auto mt-14 max-w-5xl">
    <div className="mk-halo" aria-hidden="true" />
    <motion.figure
      initial={{ opacity: 0, y: 40, rotateX: 8 }}
      animate={{ opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="mk-frame relative text-left"
      style={{ transformPerspective: 1200 }}
    >
      <div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /><span className="ml-3 text-[11px] text-slate-400">socialjug.com</span></div>
      <HeroVideo />
    </motion.figure>

    <FloatCard className="-left-16 top-24" delay={0}>
      <HeroTrends />
    </FloatCard>



    <FloatCard className="-right-14 -bottom-6" delay={1.6}>
      <p className="text-xs font-bold text-slate-800">Published to 4 channels</p>
      <div className="mt-2 flex items-center gap-1.5">
        {PLATFORMS.map(([p]) => <PlatformIcon key={p} platform={p} size="sm" showBackground />)}
        <span className="ml-1 grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-4 w-4" /></span>
      </div>
    </FloatCard>
  </div>
);

function HeroTrends() {
  const { trends, live } = useLiveTrends();
  return (
    <>
      <p className="flex items-center gap-1.5 text-xs font-bold text-orange-600"><Flame className="h-3.5 w-3.5" />Trending in India{live && <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-red-50 px-1.5 text-[9px] font-bold uppercase text-red-600"><i className="mk-live-dot" />Live</span>}</p>
      <div className="mt-2 flex max-w-[15rem] flex-col gap-1.5">
        {trends.slice(0, 3).map((t, i) => (
          <motion.span key={t.title} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.15 }}
            className="flex items-center justify-between gap-4 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-800">
            <span className="truncate">{t.title}</span>{t.traffic && <span className="shrink-0 text-[10px] text-orange-500">{t.traffic}</span>}
          </motion.span>
        ))}
      </div>
    </>
  );
}

// Studio "Trending topics" tab: live list with pictures, each turning into a post
const TrendsPanel = () => {
  const { trends, festivals, live } = useLiveTrends();
  const reduce = useReducedMotion();
  const [pick, setPick] = useState(0);
  useEffect(() => {
    if (reduce) return undefined;
    const t = setInterval(() => setPick((p) => (p + 1) % Math.min(4, trends.length)), 2200);
    return () => clearInterval(t);
  }, [reduce, trends.length]);
  const chosen = trends[pick] || trends[0];
  return (
    <MockShell title={live ? 'Trending in India right now' : 'Trending in India'} icon={TrendingUp}>
      <div className="grid gap-5 sm:grid-cols-[1fr_1.1fr]">
        <ul className="space-y-2">
          {trends.slice(0, 4).map((t, i) => (
            <motion.li key={t.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}>
              <button type="button" onClick={() => setPick(i)}
                className={`flex w-full items-center gap-3 rounded-xl border p-2 text-left transition-colors ${i === pick ? 'border-indigo-300 bg-indigo-50/70' : 'border-slate-200 bg-white hover:border-indigo-200'}`}>
                <span className="h-11 w-11 shrink-0 overflow-hidden rounded-lg bg-slate-100">
                  {t.picture ? <img src={t.picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <TrendingUp className="m-3 h-5 w-5 text-slate-400" />}
                </span>
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{t.title}</span><span className="block truncate text-xs text-slate-500">{t.traffic ? `${t.traffic} searches` : ''}{t.source ? ` · ${t.source}` : ''}</span></span>
              </button>
            </motion.li>
          ))}
        </ul>
        <AnimatePresence mode="wait">
          <motion.div key={chosen?.title} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}
            className="rounded-2xl border border-slate-200 bg-white p-3 shadow-lg">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-indigo-600"><Sparkles className="h-3.5 w-3.5" />AI post draft</p>
            <p className="mt-2 text-sm font-semibold text-slate-900">{chosen?.title}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600"><Typing text={chosen?.headline ? `${chosen.headline}. Here is our take — tell us yours in the comments! #${String(chosen.title).replace(/[^\p{L}\p{N}]/gu, '')}` : `Everyone is talking about ${chosen?.title}. Here is our take — tell us yours in the comments!`} /></p>
            <div className="mt-3 flex gap-1.5"><span className="mk-pill is-on">Use this</span><span className="mk-pill">Regenerate</span></div>
          </motion.div>
        </AnimatePresence>
      </div>
      {festivals.length > 0 && (
        <p className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">Coming up:
          {festivals.slice(0, 3).map((f) => <span key={f.name + f.date} className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">{f.name} · {new Date(f.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>)}
        </p>
      )}
      <p className="mt-3 text-[11px] text-slate-400">{live ? 'Live from Google Trends · India · refreshed every 30 minutes' : 'Example topics'}</p>
    </MockShell>
  );
};

// Real images made for each platform shape
const ImagesPanel = () => (
  <div className="grid gap-5 sm:grid-cols-[1fr_1.15fr] sm:items-center">
    <div className="mx-auto w-full max-w-xs"><Pic name="aigen" w={1600} h={1572} alt="Generate with AI dialog: photo or video, shape, describe the image" className="rounded-3xl shadow-2xl" /></div>
    <div className="grid grid-cols-3 items-end gap-3">
      {[['post-diwali', 'Square 1:1', 'aspect-square'], ['post-latte', 'Portrait 4:5', 'aspect-[4/5]'], ['post-chai', 'Story 9:16', 'aspect-[9/16]']].map(([n, l, ar], i) => (
        <motion.figure key={n} initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.12 }} className="text-center">
          <img src={`/marketing/${n}.webp`} alt={`AI image, ${l}`} loading="lazy" className={`w-full ${ar} rounded-xl object-cover shadow-lg ring-1 ring-slate-200`} />
          <figcaption className="mt-2 text-[11px] font-semibold text-slate-600">{l}</figcaption>
        </motion.figure>
      ))}
    </div>
  </div>
);

// ── Marquee ──────────────────────────────────────────────────────────────────
const CREATE = ['Festival posts', 'Product launches', 'Reels & Shorts', 'Instagram carousels', 'Offers & sales', 'Behind the scenes', 'News updates', 'Event invites', 'Customer stories', 'Tips & how-tos'];
export const Marquee = () => (
  <div className="mk-marquee" aria-label="Things you can create">
    <div className="mk-marquee__track">
      {[...CREATE, ...CREATE].map((t, i) => (
        <span key={i} aria-hidden={i >= CREATE.length} className="mk-marquee__item"><Sparkles className="h-3.5 w-3.5 text-indigo-500" />{t}</span>
      ))}
    </div>
  </div>
);

// ── AI Studio (auto-playing tabs) ────────────────────────────────────────────
const Typing = ({ text }) => {
  const reduce = useReducedMotion();
  const [n, setN] = useState(reduce ? text.length : 0);
  useEffect(() => {
    if (reduce) return undefined;
    setN(0);
    const t = setInterval(() => setN((v) => (v >= text.length ? v : v + 2)), 28);
    return () => clearInterval(t);
  }, [text, reduce]);
  return <>{text.slice(0, n)}{n < text.length && <span className="mk-caret" aria-hidden="true" />}</>;
};

const MockShell = ({ title, icon: Icon, children }) => (
  <div className="mk-frame">
    <div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /></div>
    <div className="p-5 sm:p-7">
      <p className="flex items-center gap-2 font-heading text-lg font-bold text-slate-900"><span className="sh-icon-tile !h-9 !w-9"><Icon /></span>{title}</p>
      <div className="mt-5">{children}</div>
    </div>
  </div>
);

const WriterMock = () => (
  <MockShell title="AI post writer" icon={PenLine}>
    <div className="flex flex-wrap gap-2"><span className="mk-pill is-on">Friendly</span><span className="mk-pill">Professional</span><span className="mk-pill is-on">Hinglish</span><span className="mk-pill">Hindi</span></div>
    <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500">Title</p>
    <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900">Winter blend is here ☕</p>
    <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">Caption</p>
    <p className="mt-1 min-h-[6.5rem] rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-700 ring-4 ring-indigo-500/10">
      <Typing text="Thand badh rahi hai, toh coffee bhi strong honi chahiye! ☕ Try our new Winter Blend — rich, smooth aur bilkul fresh. Is weekend 20% off. #BrewAndCo #WinterBlend #CoffeeLovers" />
    </p>
    <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-emerald-700"><Check className="h-4 w-4" />Hashtags added · ready to post</p>
  </MockShell>
);

const VideoMock = () => {
  const reduce = useReducedMotion();
  return (
    <MockShell title="AI video" icon={Clapperboard}>
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        <div className="mk-video mk-video--real">
          <video src="/marketing/ai-short.mp4" poster="/marketing/ai-short-poster.webp" muted loop playsInline autoPlay={!reduce} preload="metadata"
            aria-label="Sample 9:16 short video for a café" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute left-2 top-9 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-bold backdrop-blur">9:16 · Reel</span>
        </div>
        <ul className="space-y-3 text-sm text-slate-700">
          {['Reel / Short 9:16 or landscape 16:9', 'Ready in about 1–6 minutes', 'Prompt written from your post, or your own', 'Publish as a Reel, Short or video post'].map((t) => (
            <li key={t} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{t}</li>
          ))}
        </ul>
      </div>
    </MockShell>
  );
};

const EnhanceMock = () => (
  <MockShell title="Improve caption" icon={Wand2}>
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Before</p>
    <p className="mt-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 line-through decoration-slate-300">new coffee available come try</p>
    <div className="my-3 flex justify-center"><span className="grid h-9 w-9 place-items-center rounded-full sh-btn-gradient text-white shadow"><Wand2 className="h-4 w-4" /></span></div>
    <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">After</p>
    <p className="mt-1 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-sm leading-relaxed text-slate-800 ring-4 ring-indigo-500/10">
      <Typing text="Something new is brewing ☕ Our Winter Blend just landed — smooth, rich and made for chilly mornings. Drop by and taste it first! #BrewAndCo" />
    </p>
  </MockShell>
);

const STUDIO = [
  { id: 'trends', icon: TrendingUp, label: 'Trending topics', title: 'Know what people are talking about', text: 'See what is trending on Google, YouTube, Instagram and Facebook, plus upcoming festivals. Tap a topic and the post starts itself.',
    points: ['Live trends for India', 'Festival and event ideas', 'One tap turns a trend into a post'],
    visual: <TrendsPanel /> },
  { id: 'writer', icon: PenLine, label: 'AI post writer', title: 'Captions and hashtags in your tone', text: 'Type a title or pick a trend. The AI writes the caption and hashtags in your tone and language. You can edit every word.',
    points: ['Friendly, professional, witty and more', 'English, Hindi or Hinglish', 'Title, caption and hashtags'], visual: <WriterMock /> },
  { id: 'images', icon: ImagePlus, label: 'AI images', title: 'Create images from a sentence', text: 'Describe the picture or let the AI write the prompt from your post. Pick the shape for each platform.',
    points: ['Square, portrait 4:5, story 9:16, landscape 16:9', '"Write it from my post" fills the prompt', 'Lands straight in your post'],
    visual: <ImagesPanel /> },
  { id: 'videos', icon: Clapperboard, label: 'AI videos', title: 'Short videos for Reels and Shorts', text: 'Describe a video, or let the AI write the prompt from your post. It is ready in a few minutes for Reels, Shorts and YouTube.',
    points: ['9:16 for Reels and Shorts', '16:9 for YouTube', 'Publish or schedule like any post'], visual: <VideoMock /> },
  { id: 'enhance', icon: Wand2, label: 'Improve caption', title: 'Make any caption better in one click', text: 'Already wrote something? Improve caption rewrites it to be clearer and more engaging, without losing your message.',
    points: ['Keeps your meaning', 'Fixes grammar and flow', 'Adds the right hashtags'], visual: <EnhanceMock /> },
  { id: 'agent', icon: Bot, label: 'AI Agent', title: 'Ask for it, and it gets done', text: 'Chat with the AI Agent: "Make a Christmas post for my café and schedule it for 7 PM." It writes, designs and schedules — you approve.',
    points: ['Checks trends and your channels', 'Writes, designs and schedules', 'Nothing goes out without you'],
    visual: <div className="mk-frame"><div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /></div><Pic name="agent" w={1600} h={921} alt="AI Agent chat creating a Christmas post with a generated image" /></div> },
];

export const AIStudio = () => {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (reduce || paused) return undefined;
    const t = setTimeout(() => setActive((a) => (a + 1) % STUDIO.length), 7000);
    return () => clearTimeout(t);
  }, [active, paused, reduce]);
  const s = STUDIO[active];

  return (
    <div className="grid items-start gap-10 lg:grid-cols-12" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="lg:col-span-5">
        <div role="tablist" aria-label="AI tools" className="flex flex-wrap gap-2 lg:flex-col lg:gap-1.5">
          {STUDIO.map((t, i) => (
            <button key={t.id} type="button" role="tab" aria-selected={i === active} onClick={() => { setActive(i); setPaused(true); }}
              className={`mk-studio-tab ${i === active ? 'is-active' : ''}`}>
              <span className="mk-studio-tab__icon"><t.icon /></span>
              <span className="text-left">
                <span className="block font-semibold">{t.label}</span>
                {i === active && <span className="mt-0.5 hidden text-sm font-normal text-slate-500 lg:block">{t.title}</span>}
              </span>
              {i === active && !reduce && !paused && <span className="mk-studio-tab__timer" key={active} aria-hidden="true" />}
            </button>
          ))}
        </div>
      </div>
      <div className="min-w-0 lg:col-span-7" role="tabpanel" aria-label={s.label}>
        <AnimatePresence mode="wait">
          <motion.div key={s.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.35 }}>
            <h3 className="text-2xl md:text-3xl">{s.title}</h3>
            <p className="mk-lead mt-2">{s.text}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {s.points.map((p) => <li key={p} className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-800"><Check className="h-4 w-4" />{p}</li>)}
            </ul>
            <div className="mt-6">{s.visual}</div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};

// ── Create once, publish everywhere ──────────────────────────────────────────
export const PublishFlow = () => {
  const reduce = useReducedMotion();
  return (
    <div className="grid items-center gap-8 lg:grid-cols-[1fr_auto_1fr] lg:gap-6">
      {/* The one post */}
      <motion.div initial={{ opacity: 0, x: -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.5 }}
        className="mx-auto w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-violet-500 text-sm font-bold text-white">B</span>
          <div><p className="text-sm font-semibold text-slate-900">Brew &amp; Co Café</p><p className="text-xs text-slate-500">One post · 4 channels</p></div>
        </div>
        <img src="/marketing/post-latte.webp" alt="Winter Blend latte post photo" loading="lazy" width="680" height="680" className="mt-3 aspect-square w-full rounded-xl object-cover" />
        <p className="mt-3 text-sm text-slate-700">Winter Blend is here ☕ 20% off this weekend. #BrewAndCo</p>
        <div className="mt-3 flex flex-wrap gap-1.5"><span className="mk-pill is-on">Publish now</span><span className="mk-pill">or schedule</span></div>
      </motion.div>

      {/* Moving lines */}
      <svg className="mx-auto hidden h-56 w-40 lg:block" viewBox="0 0 160 224" fill="none" aria-hidden="true">
        {[28, 84, 140, 196].map((y) => (
          <path key={y} d={`M0 112 C 70 112, 90 ${y}, 160 ${y}`} className={reduce ? 'mk-flow mk-flow--still' : 'mk-flow'} />
        ))}
      </svg>

      {/* Platforms light up one by one */}
      <ul className="mx-auto grid w-full max-w-sm gap-3">
        {PLATFORMS.map(([p, label], i) => (
          <motion.li key={p} initial={{ opacity: 0, x: 24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ duration: 0.45, delay: 0.3 + i * 0.25 }}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <PlatformIcon platform={p} size="md" showBackground />
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold text-slate-900">{label}</p><p className="text-xs text-slate-500">{p === 'youtube' ? 'Video with title and tags' : p === 'instagram' ? 'Post, carousel or Reel' : p === 'snapchat' ? 'Story or Spotlight' : 'Post or multi-photo post'}</p></div>
            <motion.span initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: 0.8 + i * 0.25, type: 'spring', stiffness: 300 }}
              className="grid h-7 w-7 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-4 w-4" /></motion.span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
};

export const StudioCta = () => (
  <p className="mt-10 text-center"><Link to="/register" className="mk-btn sh-btn-gradient">Try the AI tools free <ArrowRight className="h-4 w-4" /></Link></p>
);



// ── One click → many channels (animated demo) ────────────────────────────────
const CHANNELS = [
  ['facebook', 'Brew & Co Café', 'Facebook Page'],
  ['facebook', 'Urban Threads', 'Facebook Page'],
  ['instagram', '@brewandco', 'Instagram'],
  ['instagram', '@urbanthreads', 'Instagram'],
  ['instagram', '@pixeltechnews', 'Instagram'],
  ['youtube', 'Brew & Co TV', 'YouTube channel'],
  ['snapchat', 'brewandco', 'Snapchat'],
];

export const ChannelPicker = () => {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const [step, setStep] = useState(reduce ? CHANNELS.length + 2 : 0); // 0..7 ticks, 8 = clicked, 9 = done
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) { setInView(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (reduce || !inView) return undefined;
    const wait = step < CHANNELS.length ? 450 : step === CHANNELS.length ? 900 : step === CHANNELS.length + 1 ? 1100 : 3200;
    const t = setTimeout(() => setStep((s) => (s >= CHANNELS.length + 2 ? 0 : s + 1)), wait);
    return () => clearTimeout(t);
  }, [step, inView, reduce]);

  const ticked = Math.min(step, CHANNELS.length);
  const clicked = step >= CHANNELS.length + 1;
  const done = step >= CHANNELS.length + 2;

  return (
    <div ref={ref} className="mk-frame">
      <div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /><span className="ml-3 text-[11px] text-slate-400">Destinations</span></div>
      <div className="p-4 sm:p-5">
        <ul className="space-y-2">
          {CHANNELS.map(([p, name, kind], i) => {
            const on = i < ticked;
            return (
              <li key={name} className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors duration-300 ${on ? 'border-indigo-300 bg-indigo-50/60' : 'border-slate-200 bg-white'}`}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-colors ${on ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300'}`} aria-hidden="true">{on && <Check className="h-3.5 w-3.5" />}</span>
                <PlatformIcon platform={p} size="sm" showBackground />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-900">{name}</span><span className="text-xs text-slate-500">{kind}</span></span>
                {done && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.08, type: 'spring', stiffness: 320 }} className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">Published</motion.span>}
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-semibold text-slate-700" aria-live="polite">{ticked} channel{ticked === 1 ? '' : 's'} selected</p>
          <span className={`inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-bold text-white sh-btn-gradient transition-transform ${clicked && !done ? 'scale-95' : ''} ${ticked === CHANNELS.length && !clicked ? 'mk-pulse-btn' : ''}`}>
            {done ? <><Check className="h-4 w-4" />{CHANNELS.length} posts out · 1 click</> : 'Publish now'}
          </span>
        </div>
      </div>
    </div>
  );
};

// ── Screen gallery ───────────────────────────────────────────────────────────
const SCREENS = [
  ['create', 'Create post', 'Trending topics and AI suggestions for title, caption and hashtags.'],
  ['media', 'AI media', 'Upload, or generate a photo or video with AI in the right shape.'],
  ['publish', 'Destinations', 'Tick every page and channel, then publish now or schedule.'],
  ['agent', 'AI Agent', 'Ask in one sentence; get a ready post to approve.'],
  ['scheduler', 'Scheduler', 'The whole month on one calendar, publishing on its own.'],
  ['posts', 'Posts', 'Every post with its audit log and live links.'],
  ['inbox', 'Inbox', 'Comments from Facebook, Instagram and YouTube in one place.'],
  ['analytics', 'Analytics', 'Followers, reach and engagement over 7, 30 or 90 days.'],
  ['accounts', 'Accounts', 'All your pages, profiles and channels together.'],
  ['dashboard', 'Dashboard', 'Your posts, AI assistant and suggestions at a glance.'],
];

export const ScreenGallery = () => {
  const [i, setI] = useState(0);
  const [name, label, text] = SCREENS[i];
  return (
    <div>
      <div role="tablist" aria-label="Product screens" className="mb-6 flex flex-wrap justify-center gap-2">
        {SCREENS.map(([n, l], k) => (
          <button key={n} type="button" role="tab" aria-selected={k === i} onClick={() => setI(k)}
            className={`h-10 rounded-full px-4 text-sm font-semibold transition-colors ${k === i ? 'sh-btn-gradient text-white shadow' : 'border border-slate-200 bg-white text-slate-600 hover:border-indigo-300 hover:text-indigo-700'}`}>
            {l}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.figure key={name} role="tabpanel" aria-label={label} initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="mx-auto max-w-5xl">
          <div className="mk-frame">
            <div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /><span className="ml-3 text-[11px] text-slate-400">socialjug.com</span></div>
            <img src={`/marketing/${name}-1600.webp`} srcSet={`/marketing/${name}-800.webp 800w, /marketing/${name}-1600.webp 1600w`} sizes="(min-width: 1024px) 1024px, 100vw" alt={`${label}: ${text}`} loading="lazy" decoding="async" />
          </div>
          <figcaption className="mt-4 text-center text-slate-600"><b className="text-slate-900">{label}.</b> {text}</figcaption>
        </motion.figure>
      </AnimatePresence>
    </div>
  );
};
