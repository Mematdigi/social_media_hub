import React from 'react';
import { CalendarHeart, ImagePlus, KeyRound, Trash2, TrendingUp, Youtube } from 'lucide-react';
import { CtaBand, FeatureRow, Heading, Layout, useSeo } from './components';
import { MODULES } from './content';
import { BRAND } from './brand';

const MORE = [
  [TrendingUp, 'Trending topics', 'Browse what is trending on Google, YouTube and more, then turn a topic into a post.'],
  [CalendarHeart, 'Festival and event ideas', 'Upcoming occasions with content ideas ready to use.'],
  [ImagePlus, 'AI inside the composer', 'Suggest titles and captions, improve a draft, or generate media while writing.'],
  [Youtube, 'YouTube thumbnails', 'Free thumbnail ideas. AI thumbnail generation on paid plans.'],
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
          <h1 className="mk-h1 mt-5">Everything between an idea and its results</h1>
          <p className="mk-lead mt-5">Organised the way you work: create, plan and publish, engage, measure and manage.</p>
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
