import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Menu, Sparkles, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { BRAND } from './brand';
import './marketing.scss';

const NAV = [['/', 'Home'], ['/about', 'About'], ['/features', 'Features'], ['/pricing', 'Pricing'], ['/book-demo', 'Book a Demo']];

// Per-page <title>, description, canonical and social tags
export const useSeo = (title, description) => {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = title;
    const set = (selector, create, attr, value) => {
      let el = document.head.querySelector(selector);
      if (!el) { el = document.createElement(create[0]); el.setAttribute(create[1], create[2]); document.head.appendChild(el); }
      el.setAttribute(attr, value);
    };
    const url = window.location.origin + pathname;
    set('meta[name="description"]', ['meta', 'name', 'description'], 'content', description);
    set('meta[property="og:title"]', ['meta', 'property', 'og:title'], 'content', title);
    set('meta[property="og:description"]', ['meta', 'property', 'og:description'], 'content', description);
    set('meta[property="og:url"]', ['meta', 'property', 'og:url'], 'content', url);
    set('link[rel="canonical"]', ['link', 'rel', 'canonical'], 'href', url);
  }, [title, description, pathname]);
};

const Logo = ({ light }) => (
  <Link to="/" className="inline-flex items-center gap-2.5" aria-label={`${BRAND.name} home`}>
    <span className="sh-logo-mark"><Sparkles /></span>
    <span className={`font-heading font-bold text-xl tracking-tight ${light ? 'text-white' : 'text-slate-900'}`}>{BRAND.name}</span>
  </Link>
);

const AuthButtons = () => {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) return <Link to="/dashboard" className="mk-btn mk-btn--sm sh-btn-gradient">Open dashboard</Link>;
  return (
    <>
      <Link to="/login" className="mk-btn mk-btn--sm mk-btn--ghost">Sign In</Link>
      <Link to="/register" className="mk-btn mk-btn--sm sh-btn-gradient">Get Started</Link>
    </>
  );
};

export const Layout = ({ children }) => {
  const [open, setOpen] = useState(false);
  const { pathname, hash } = useLocation();
  useEffect(() => {
    setOpen(false);
    const target = hash && document.getElementById(hash.slice(1));
    if (target) target.scrollIntoView();
    else window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps
  const linkClass = ({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'text-indigo-700 bg-indigo-50' : 'text-slate-600 hover:text-slate-900'}`;

  return (
    <div className="mk">
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mk-wrap flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden lg:flex items-center gap-1" aria-label="Main">
            {NAV.map(([to, label]) => <NavLink key={to} to={to} end className={linkClass}>{label}</NavLink>)}
          </nav>
          <div className="hidden lg:flex items-center gap-2"><AuthButtons /></div>
          <button type="button" className="lg:hidden grid h-11 w-11 place-items-center rounded-xl text-slate-700" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
        {open && (
          <nav className="lg:hidden border-t border-slate-100 bg-white" aria-label="Mobile">
            <div className="mk-wrap flex flex-col gap-1 py-3">
              {NAV.map(([to, label]) => <NavLink key={to} to={to} end className={linkClass} onClick={() => setOpen(false)}>{label}</NavLink>)}
              <div className="mt-2 grid grid-cols-2 gap-2"><AuthButtons /></div>
            </div>
          </nav>
        )}
      </header>

      <main>{children}</main>

      <footer className="bg-slate-900 text-slate-300">
        <div className="mk-wrap grid gap-8 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <Logo light />
            <p className="mt-3 max-w-xs text-sm text-slate-400">Create, schedule, reply and measure your social media from one place. Made by {BRAND.company}</p>
          </div>
          {[
            ['Product', [['/features', 'Features'], ['/pricing', 'Pricing'], ['/about', 'About']]],
            ['Get started', [['/register', 'Create an account'], ['/login', 'Sign In'], ['/book-demo', 'Book a Demo']]],
          ].map(([heading, links]) => (
            <div key={heading}>
              <p className="mb-3 text-sm font-semibold text-white">{heading}</p>
              <ul className="space-y-2 text-sm">{links.map(([to, label]) => <li key={to}><Link to={to} className="hover:text-white">{label}</Link></li>)}</ul>
            </div>
          ))}
        </div>
        <div className="mk-wrap flex flex-wrap justify-between gap-3 border-t border-white/10 py-5 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} {BRAND.company}</span>
          {/* plain links: the legal pages keep their existing behaviour */}
          <span className="flex gap-4"><a href="/privacy-policy" className="hover:text-white">Privacy Policy</a><a href="/terms-condition" className="hover:text-white">Terms &amp; Conditions</a></span>
        </div>
      </footer>
    </div>
  );
};

export const Reveal = ({ children, className }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.45 }}>
    {children}
  </motion.div>
);

// A product screenshot inside a browser frame. The screens show sample data.
export const Shot = ({ name, alt, eager, className = '' }) => (
  <figure className={`mk-frame ${className}`}>
    <div className="mk-frame__bar" aria-hidden="true"><i /><i /><i /></div>
    <img
      src={`/marketing/${name}-1600.webp`}
      srcSet={`/marketing/${name}-800.webp 800w, /marketing/${name}-1600.webp 1600w`}
      sizes="(min-width: 1024px) 620px, 100vw"
      width="1600" height="1000" alt={alt}
      loading={eager ? 'eager' : 'lazy'} decoding="async"
    />
  </figure>
);

export const Heading = ({ tag, title, text }) => (
  <div className="mx-auto mb-10 max-w-2xl text-center">
    {tag && <span className="mk-tag">{tag}</span>}
    <h2 className="mk-h2 mt-3">{title}</h2>
    {text && <p className="mk-lead mt-3">{text}</p>}
  </div>
);

export const FeatureRow = ({ module: m, flip }) => (
  <Reveal>
    <article id={m.id} className="grid scroll-mt-24 items-center gap-8 lg:grid-cols-12 lg:gap-12">
      <div className={`lg:col-span-5 ${flip ? 'lg:order-2' : ''}`}>
        <span className="mk-tag"><m.icon className="h-3.5 w-3.5" />{m.tag}</span>
        <h3 className="mt-4 text-2xl md:text-3xl">{m.title}</h3>
        <p className="mk-lead mt-3">{m.text}</p>
        <ul className="mt-5 space-y-2.5">
          {m.points.map((p) => <li key={p} className="flex gap-2.5 text-slate-700"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" />{p}</li>)}
        </ul>
      </div>
      <div className="min-w-0 lg:col-span-7"><Shot name={m.shot} alt={m.alt} /></div>
    </article>
  </Reveal>
);

export const CtaBand = () => (
  <section className="mk-wrap pb-20">
    <div className="rounded-3xl sh-grad-brand px-6 py-14 text-center text-white">
      <h2 className="mk-h2 text-white">Plan next week's posts today</h2>
      <p className="mx-auto mt-3 max-w-lg text-white/85">Create your account, connect a channel and publish your first post.</p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link to="/register" className="mk-btn bg-white text-indigo-700 hover:bg-indigo-50">Get Started <ArrowRight className="h-4 w-4" /></Link>
        <Link to="/book-demo" className="mk-btn border border-white/50 text-white hover:bg-white/10">Book a Demo</Link>
      </div>
    </div>
  </section>
);

// Plans come from the server, so prices edited on the Admin page show up here too
export const usePlans = () => {
  const [state, setState] = useState({ loading: true, data: null, error: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ loading: true, data: null, error: false });
    api.get('/public/plans', { timeout: 15000 })
      .then((res) => {
        if (!Array.isArray(res.data?.plans)) throw new Error('bad response');
        if (live) setState({ loading: false, data: res.data, error: false });
      })
      .catch(() => live && setState({ loading: false, data: null, error: true }));
    return () => { live = false; };
  }, [attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
};

const rupees = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

export const PlanCards = ({ plans }) => {
  const { loading, data, error, retry } = plans;
  if (loading) return <div className="grid gap-5 md:grid-cols-3" aria-busy="true">{[0, 1, 2].map((i) => <div key={i} className="h-96 animate-pulse rounded-2xl bg-slate-200/60" />)}</div>;
  if (error) {
    return (
      <div className="mk-card mx-auto max-w-md text-center" role="alert">
        <p className="text-slate-600">Prices could not be loaded.</p>
        <button type="button" onClick={retry} className="mk-btn mk-btn--sm mk-btn--ghost mt-4">Try again</button>
      </div>
    );
  }
  const gst = data.gstPercent ? `Plus ${data.gstPercent}% GST` : 'Including GST';
  return (
    <div className="grid items-stretch gap-5 md:grid-cols-3">
      {data.plans.map((p) => (
        <div key={p.id} className={`mk-card relative flex flex-col ${p.highlight ? '!border-indigo-400 ring-4 ring-indigo-100' : ''}`}>
          {p.highlight && <span className="absolute -top-3 left-6 rounded-full sh-grad-brand px-3 py-1 text-xs font-semibold text-white">Most popular</span>}
          <h3 className="text-xl">{p.name}</h3>
          <p className="mt-4"><span className="font-heading text-4xl font-bold">{rupees(p.price)}</span><span className="text-slate-500"> / month</span></p>
          <p className="text-xs text-slate-400">{gst}</p>
          <ul className="my-6 flex-1 space-y-2.5">
            {p.features.map((f) => <li key={f} className="flex gap-2.5 text-sm text-slate-700"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{f}</li>)}
          </ul>
          <Link to="/register" className={`mk-btn ${p.highlight ? 'sh-btn-gradient' : 'mk-btn--ghost'}`}>Get Started</Link>
          <Link to="/book-demo" className="mt-3 text-center text-sm font-semibold text-indigo-600 hover:text-indigo-700">Book a Demo</Link>
        </div>
      ))}
    </div>
  );
};
