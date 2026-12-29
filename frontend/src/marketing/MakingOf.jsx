// marketing/MakingOf.jsx — "Watch a post make itself"
// One looping story on a phone: prompt → caption → image → video → live on every platform.
// Pauses when off-screen; shows the finished post (no motion) for reduced-motion users.
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Clapperboard, Heart, Images, MessageCircle, PenLine, Send, Sparkles, Wand2 } from 'lucide-react';
import { PlatformIcon } from '../components/accounts/PlatformIcon';

const PROMPT = 'Diwali offer post for Brew & Co — warm, festive, 20% off';
const CAPTION = 'This Diwali, light up your evenings with motichoor & masala chai ✨ 20% off all weekend at Brew & Co.';
const TAGS = ['#Diwali2026', '#BrewAndCo', '#FestiveOffer', '#ChaiLovers'];

const STEPS = [
  { icon: PenLine, title: 'You type one line', text: 'Say what you want, in any words.', ms: 3200 },
  { icon: Sparkles, title: 'AI writes the post', text: 'Caption and hashtags in your brand’s tone.', ms: 3600 },
  { icon: Images, title: 'AI designs the image', text: 'A real photo in the right shape for each platform.', ms: 3200 },
  { icon: Clapperboard, title: 'AI makes the video', text: 'A 9:16 short for Reels, Shorts and Stories.', ms: 4200 },
  { icon: Send, title: 'One click — it’s live', text: 'Published to every page and channel you ticked.', ms: 5200 },
];
const LAST = STEPS.length - 1;
const PLATFORMS = [['instagram', '-left-6 top-16'], ['facebook', '-right-6 top-28'], ['youtube', '-left-8 bottom-28'], ['snapchat', '-right-7 bottom-16']];

// stage + progress (0..1) inside the stage; runs only while visible
const useStory = (reduce, visible) => {
  const [s, setS] = useState({ stage: reduce ? LAST : 0, p: reduce ? 1 : 0 });
  const start = useRef(performance.now());
  useEffect(() => {
    if (reduce || !visible) return undefined;
    start.current = performance.now() - s.p * STEPS[s.stage].ms;
    const id = setInterval(() => {
      setS((cur) => {
        const p = (performance.now() - start.current) / STEPS[cur.stage].ms;
        if (p < 1) return { stage: cur.stage, p };
        start.current = performance.now();
        return { stage: (cur.stage + 1) % STEPS.length, p: 0 };
      });
    }, 70);
    return () => clearInterval(id);
  }, [reduce, visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const jump = (stage) => { start.current = performance.now(); setS({ stage, p: reduce ? 1 : 0 }); };
  return [s, jump];
};

const typed = (text, p, speed = 1.3) => text.slice(0, Math.max(0, Math.floor(Math.min(1, p * speed) * text.length)));

export default function MakingOf() {
  const reduce = useReducedMotion();
  const box = useRef(null);
  const video = useRef(null);
  const [visible, setVisible] = useState(false);
  const [{ stage, p }, jump] = useStory(reduce, visible);

  useEffect(() => {
    const el = box.current;
    if (!el || !('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // the short plays during the video and live stages
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (stage >= 3 && visible && !reduce) { if (stage === 3 && p < 0.05) v.currentTime = 0; v.play().catch(() => {}); } else v.pause();
  }, [stage, visible, reduce, p]);

  const caption = stage === 1 ? typed(CAPTION, p, 1.5) : stage > 1 ? CAPTION : '';
  const tagsShown = stage === 1 ? Math.floor(Math.max(0, p - 0.55) / 0.1) : stage > 1 ? TAGS.length : 0;
  const imgP = stage === 2 ? p : stage > 2 ? 1 : 0;
  const render = stage === 3 ? Math.min(100, Math.round(p * 140)) : stage > 3 ? 100 : 0;
  const likes = stage === LAST ? Math.round(Math.min(1, p * 1.4) * 1284) : 0;
  const live = stage === LAST;

  return (
    <div ref={box} className="grid items-center gap-10 lg:grid-cols-[1fr_auto] lg:gap-16">
      {/* Steps */}
      <ol className="relative space-y-2.5">
        <span aria-hidden="true" className="absolute left-[1.35rem] top-6 bottom-6 w-px bg-slate-200" />
        {STEPS.map((st, i) => {
          const Icon = st.icon;
          const on = i === stage;
          const done = i < stage;
          return (
            <li key={st.title} className="relative">
              <button type="button" onClick={() => jump(i)} aria-current={on ? 'step' : undefined}
                className={`flex w-full gap-4 rounded-2xl border p-3 text-left transition-all duration-300 ${on ? 'border-indigo-200 bg-white shadow-lg shadow-indigo-500/10' : 'border-transparent hover:bg-white/60'}`}>
                <span className={`relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors ${on ? 'sh-grad-brand text-white shadow-md' : done ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-400'}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold ${on || done ? 'text-slate-900' : 'text-slate-500'}`}>{st.title}</span>
                  <span className="block text-sm text-slate-500">{st.text}</span>
                  {on && !reduce && <span className="mt-2 block h-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full sh-grad-brand" style={{ width: `${Math.min(100, p * 100)}%` }} /></span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Stage */}
      <div className="relative mx-auto w-[18.5rem] sm:w-[20rem]">
        <span aria-hidden="true" className="mk-orb mk-orb--a" />
        <span aria-hidden="true" className="mk-orb mk-orb--b" />

        {/* Prompt bubble above the phone */}
        <AnimatePresence>
          {stage <= 1 && (
            <motion.div key="prompt" initial={{ opacity: 0, y: 12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16, scale: 0.9 }}
              className="absolute -top-14 left-1/2 z-20 w-[110%] -translate-x-1/2 rounded-2xl border border-white/70 bg-white/85 p-2.5 shadow-xl backdrop-blur-md">
              <p className="flex items-center gap-2 text-[13px] text-slate-700">
                <Wand2 className="h-4 w-4 shrink-0 text-indigo-600" />
                <span className="min-w-0 flex-1 truncate">{stage === 0 ? typed(PROMPT, p) : PROMPT}<i className="mk-caret" /></span>
                <span className={`rounded-lg px-2 py-1 text-[11px] font-bold text-white transition-transform ${stage === 1 ? 'scale-95 sh-grad-brand' : 'bg-slate-300'}`}>Create</span>
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Platform badges that pop when it goes live */}
        {PLATFORMS.map(([pl, pos], i) => (
          <motion.span key={pl} aria-hidden="true" className={`absolute z-20 ${pos}`}
            initial={false} animate={live ? { opacity: 1, scale: 1, rotate: 0 } : { opacity: 0, scale: 0.3, rotate: -20 }}
            transition={{ delay: live ? 0.25 + i * 0.18 : 0, type: 'spring', stiffness: 300, damping: 16 }}>
            <span className="relative block rounded-2xl bg-white p-1.5 shadow-xl ring-1 ring-slate-100">
              <PlatformIcon platform={pl} size="md" showBackground />
              <span className="absolute -bottom-1 -right-1 grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-[9px] font-black text-white ring-2 ring-white">✓</span>
            </span>
          </motion.span>
        ))}

        {/* Phone */}
        <div className="mk-phone">
          <div className="mk-phone__screen">
            <div className="flex items-center gap-2 px-3 pb-2 pt-7">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-amber-400 to-pink-500 text-[11px] font-bold text-white ring-2 ring-white">B</span>
              <span className="min-w-0 flex-1"><b className="block text-[12px] leading-tight text-slate-900">brewandco</b><span className="text-[10px] text-slate-500">{live ? 'Just now' : 'Draft'}</span></span>
              <AnimatePresence>{live && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="rounded-full bg-red-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">Live</motion.span>}</AnimatePresence>
            </div>

            {/* Media */}
            <div className="relative aspect-[4/5] overflow-hidden bg-slate-100">
              {imgP === 0 && <span className="mk-shimmer absolute inset-0" />}
              {imgP > 0 && stage < 3 && (
                <>
                  <img src="/marketing/post-diwali.webp" alt="AI image: Diwali sweets and diyas" className="absolute inset-0 h-full w-full object-cover"
                    style={{ filter: `blur(${Math.round((1 - imgP) * 18)}px) saturate(${0.4 + imgP * 0.6})`, transform: `scale(${1.12 - imgP * 0.12})` }} />
                  {imgP < 1 && !reduce && <span className="mk-scan" style={{ top: `${imgP * 100}%` }} />}
                </>
              )}
              <video ref={video} src="/marketing/ai-short.mp4" poster="/marketing/ai-short-poster.webp" muted loop playsInline preload="none"
                aria-label="AI short video" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${stage >= 3 ? 'opacity-100' : 'opacity-0'}`} />
              {stage === 3 && render < 100 && (
                <div className="absolute inset-0 grid place-items-center bg-slate-950/45 backdrop-blur-[2px]">
                  <svg viewBox="0 0 44 44" className="h-16 w-16 -rotate-90" aria-hidden="true">
                    <circle cx="22" cy="22" r="19" fill="none" stroke="rgb(255 255 255 / .25)" strokeWidth="4" />
                    <circle cx="22" cy="22" r="19" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeDasharray="119.4" strokeDashoffset={119.4 * (1 - render / 100)} />
                  </svg>
                  <span className="absolute text-sm font-bold text-white">{render}%</span>
                  <span className="absolute bottom-4 rounded-full bg-black/40 px-2.5 py-1 text-[10px] font-semibold text-white">Rendering 9:16 video…</span>
                </div>
              )}
              {/* floating hearts */}
              {live && !reduce && [0, 1, 2, 3, 4, 5].map((k) => (
                <motion.span key={k} aria-hidden="true" className="absolute bottom-3 text-pink-500" style={{ right: 10 + (k % 3) * 12 }}
                  initial={{ y: 0, opacity: 0, scale: 0.6 }} animate={{ y: -150 - k * 12, opacity: [0, 1, 0], scale: [0.6, 1.1, 0.9], x: [0, k % 2 ? 10 : -10, 0] }}
                  transition={{ duration: 2.2, delay: 0.4 + k * 0.45, repeat: Infinity, repeatDelay: 0.6 }}>
                  <Heart className="h-5 w-5 fill-current" />
                </motion.span>
              ))}
            </div>

            {/* Actions + caption */}
            <div className="space-y-1.5 px-3 py-2.5">
              <div className="flex items-center gap-3 text-slate-700">
                <Heart className={`h-[18px] w-[18px] transition-colors ${live ? 'fill-pink-500 text-pink-500' : ''}`} />
                <MessageCircle className="h-[18px] w-[18px]" /><Send className="h-[18px] w-[18px]" />
                <span className="ml-auto text-[11px] font-bold text-slate-900">{live ? `${likes.toLocaleString('en-IN')} likes` : ''}</span>
              </div>
              <p className="min-h-[3.2rem] text-[11.5px] leading-snug text-slate-700">
                {caption ? <><b className="text-slate-900">brewandco </b>{caption}{stage === 1 && <i className="mk-caret" />}</> : <span className="mk-shimmer mt-1 block h-2.5 w-4/5 rounded" />}
              </p>
              <div className="flex min-h-[1.25rem] flex-wrap gap-1">
                {TAGS.slice(0, tagsShown).map((t) => (
                  <motion.span key={t} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">{t}</motion.span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Toast when live */}
        <AnimatePresence>
          {live && (
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: 1.2 }}
              className="absolute -bottom-7 left-1/2 z-20 w-max -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-xl">
              ✅ Published to 4 platforms · 1 click
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
