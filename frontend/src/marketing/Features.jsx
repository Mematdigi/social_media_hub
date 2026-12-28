import React from 'react';
import { AlertTriangle, CalendarHeart, ClipboardList, Images, KeyRound, Languages, Receipt, RefreshCw, Trash2, TrendingUp, Users, Youtube } from 'lucide-react';
import { CtaBand, FeatureRow, Heading, Layout, useSeo } from './components';
import { MODULES } from './content';
import { BRAND } from './brand';

const MORE = [
  [TrendingUp, 'Trending topics', 'What is trending on Google, YouTube, Instagram and Facebook, next to your editor. Tap one to start a post.'],
  [CalendarHeart, 'Festival and event ideas', 'Upcoming Indian festivals and occasions with post ideas ready to use.'],
  [Languages, 'Hindi, English and Hinglish', 'AI writes in the language your audience reads, in the tone of your brand.'],
  [Images, 'Carousels and multi-photo posts', 'Add several images: Instagram gets a carousel, Facebook a multi-photo post.'],
  [Youtube, 'YouTube extras', 'Title, tags, category and privacy, with AI tag suggestions and thumbnail ideas.'],
  [ClipboardList, 'Publishing audit log', 'Which page each post reached, when, who published it, and a link to the live post.'],
  [RefreshCw, 'Sync and retry', 'Bring in posts published elsewhere, and retry a single failed channel.'],
  [AlertTriangle, 'Reconnect alerts', 'If a platform signs an account out, its card says "Reconnect needed" with a one-click fix.'],
  [Users, 'Many accounts, many logins', 'Pages and accounts from different Facebook logins stay connected side by side.'],
  [Receipt, 'GST invoices', 'Every payment has an invoice with your business name, address and GSTIN.'],
  [KeyRound, 'Two-step verification', 'An emailed code confirms sign-in on new devices.'],
  [Trash2, 'Media clean-up', 'Choose how long uploaded files stay on the server after publishing.'],
];

export default function Features() {
  useSeo(`Features — ${BRAND.name}`, 'AI Agent, content calendar, multi-channel publishing, comment inbox, analytics and trend discovery.');
  const groups = [...new Set(MODULES.map((m) => m.group))];
  return (
    <Layout>
      <section className="mk-glow pt-16 md:pt-24">
        <div className="mk-wrap max-w-3xl text-center">
          <span className="mk-tag">Features</span>
          <h1 className="mk-h1 mt-5">Everything between an idea and <span className="sh-text-grad">its results</span></h1>
          <p className="mk-lead mt-5">Find a topic, let AI write and design the post, publish it to every platform and channel with one click, reply to comments and see what worked. Here is every part, in the order you use it.</p>
          <nav className="mt-8 flex flex-wrap justify-center gap-2" aria-label="Modules">
            {MODULES.map((m) => <a key={m.id} href={`#${m.id}`} className="sh-chip"><m.icon className="h-4 w-4" />{m.tag}</a>)}
          </nav>
        </div>
      </section>
      {groups.map((group) => (
        <section key={group} className="pt-16 md:pt-24">
          <div className="mk-wrap">
            <h2 className="mb-8 border-b border-slate-200 pb-3 text-sm font-semibold uppercase tracking-widest text-slate-400">{group}</h2>
            <div className="space-y-20">
              {MODULES.filter((m) => m.group === group).map((m) => <FeatureRow key={m.id} module={m} flip={MODULES.indexOf(m) % 2 === 1} />)}
            </div>
          </div>
        </section>
      ))}
      <section className="mk-section">
        <div className="mk-wrap">
          <Heading title="Also included" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map(([Icon, title, text]) => (
              <div key={title} className="mk-card"><span className="sh-icon-tile"><Icon /></span><h3 className="mt-4 text-lg">{title}</h3><p className="mt-2 text-sm text-slate-500">{text}</p></div>
            ))}
          </div>
        </div>
      </section>
      <CtaBand />
    </Layout>
  );
}
