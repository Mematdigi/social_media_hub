// Shared layout for Sign in and Sign up: form on the left, a picture of the product on the right.
// On phones and tablets only the form is shown.
import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Home, Sparkles } from 'lucide-react';
import { PlatformIcon } from '../accounts/PlatformIcon';

export const AuthLayout = ({ headline, panel, children }) => (
  <div className="min-h-screen min-h-[100dvh] bg-white lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
    <div className="relative isolate flex min-h-screen min-h-[100dvh] flex-col overflow-hidden bg-indigo-50 px-4 sm:px-10">
      <span aria-hidden="true" className="pointer-events-none absolute -left-40 top-1/4 -z-10 h-[30rem] w-[30rem] rounded-full [background:radial-gradient(closest-side,rgb(99_102_241/0.28),transparent)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -right-32 -top-32 -z-10 h-[28rem] w-[28rem] rounded-full [background:radial-gradient(closest-side,rgb(236_72_153/0.20),transparent)]" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-0 -z-10 h-[28rem] w-[28rem] rounded-full [background:radial-gradient(closest-side,rgb(168_85_247/0.24),transparent)]" />
      <header className="flex h-16 shrink-0 items-center justify-between">
        <Link to="/" aria-label="SocialJug home page" className="inline-flex items-center gap-2.5 rounded-xl">
          <span className="sh-logo-mark"><Sparkles /></span>
          <span className="font-heading text-xl font-bold tracking-tight text-slate-900">SocialJug</span>
        </Link>
        <Link to="/" className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-white hover:text-slate-900">
          <Home className="h-4 w-4" /> Home
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[460px] flex-1 flex-col justify-center py-2">
        <div className="rounded-[1.75rem] border border-white bg-white/90 p-5 shadow-pop sm:px-8 sm:py-7">{children}</div>
      </main>

      <footer className="flex h-12 shrink-0 items-center justify-center gap-5 text-[0.8125rem] text-slate-600">
        <Link to="/privacy-policy" className="py-2 hover:text-indigo-700">Privacy Policy</Link>
        <Link to="/terms-condition" className="py-2 hover:text-indigo-700">Terms &amp; Conditions</Link>
      </footer>
    </div>

    <aside className="sticky top-0 hidden h-screen flex-col gap-8 overflow-hidden bg-indigo-600 p-10 lg:flex xl:gap-10 xl:p-14">
      <p className="max-w-[20ch] font-heading text-4xl font-semibold leading-[1.08] tracking-tight text-white xl:text-5xl">{headline}</p>
      <div className="flex min-h-0 flex-1 flex-col" aria-hidden="true">{panel}</div>
    </aside>
  </div>
);

// Switch between the two forms
const tab = ({ isActive }) => `flex h-10 items-center justify-center rounded-xl text-sm font-semibold transition-colors ${
  isActive ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`;
export const AuthTabs = () => (
  <nav aria-label="Sign in or create an account" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-indigo-50 p-1">
    <NavLink to="/login" replace className={tab}>Sign in</NavLink>
    <NavLink to="/register" replace className={tab}>Create account</NavLink>
  </nav>
);

// ── Sign in: a week of posts, planned ────────────────────────────────────────
const WEEK = [
  { day: 'Mon', time: '9:00 am', text: 'Fresh coffee, slow mornings', img: 'post-latte', on: ['instagram', 'facebook'] },
  { day: 'Wed', time: '6:30 pm', text: 'Chai and ladoo, made today', img: 'post-chai', on: ['instagram', 'snapchat'] },
  { day: 'Fri', time: '7:00 pm', text: 'Diwali sweets are here', img: 'post-diwali', on: ['facebook', 'instagram', 'youtube'] },
  { day: 'Sun', time: '10:00 am', text: 'Join us for New Year’s Eve', img: 'post-newyear', on: ['facebook', 'youtube'], pos: '0% center' },
];

export const WeekPanel = () => (
  <ul className="flex min-h-0 w-full flex-1 flex-col divide-y divide-slate-200 overflow-hidden rounded-3xl bg-white px-5 xl:px-7">
    {WEEK.map((p) => (
      <li key={p.day} className="flex min-h-0 flex-1 items-center gap-4 py-3 xl:gap-6 xl:py-4">
        <span className="w-12 shrink-0 font-heading text-xl font-semibold text-slate-900 xl:w-14 xl:text-2xl">{p.day}</span>
        <img src={`/marketing/${p.img}.webp`} alt="" className="aspect-square h-full max-h-28 shrink-0 2xl:max-h-40 rounded-xl object-cover" style={{ objectPosition: p.pos }} />
        <span className="min-w-0 flex-1">
          <span className="block font-medium leading-snug text-slate-900 xl:text-lg">{p.text}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500">
            {p.time}
            <span className="flex gap-2">{p.on.map((x) => <PlatformIcon key={x} platform={x} size="sm" />)}</span>
          </span>
        </span>
      </li>
    ))}
  </ul>
);

// ── Sign up: one photo, every channel ────────────────────────────────────────
const Shot = ({ platform, name, className, position }) => (
  <div className={`relative min-h-0 overflow-hidden rounded-3xl ${className}`}>
    <img src="/marketing/post-diwali.webp" alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: position }} />
    <span className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full bg-white py-1.5 pl-2.5 pr-3.5 text-sm font-semibold text-slate-900">
      <PlatformIcon platform={platform} size="sm" /> {name}
    </span>
  </div>
);

export const ChannelsPanel = () => (
  <div className="grid min-h-0 w-full flex-1 grid-cols-[5fr_7fr] grid-rows-[4fr_6fr] gap-4">
    <Shot platform="instagram" name="Instagram" className="row-span-2" position="62% center" />
    <Shot platform="youtube" name="YouTube" position="center 68%" />
    <Shot platform="facebook" name="Facebook" position="center" />
  </div>
);
