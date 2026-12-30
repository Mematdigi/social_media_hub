// components/scheduler/ContentCalendar.jsx — 🆕 Scheduler month calendar + day agenda
//
// • Tablet / desktop: full month grid, each day shows its posts as small cards
//   (status colour, platform icons, time, text). Hover a future day → "+" to plan a post.
// • Phones: compact month grid with coloured dots; the day agenda sits below it.
// • Day agenda: timeline of the selected day with Edit / Publish now / Delete / View live.

import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, ChevronRight, Plus, Clock, Pencil, Send, Trash2, ExternalLink, CalendarDays, Image as ImageIcon, Video, CalendarPlus,
} from 'lucide-react';
import { PlatformIcon } from '../accounts/PlatformIcon';
import { PostStatusBadge } from './PostStatusBadge';
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { getPostUrl, viewOnLabel } from '../../utils/postLinks';

// ── Small date helpers (local time) ─────────────────────────
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDayKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Monday on/before the 1st of the month → 42 days (6 weeks) */
export const gridStart = (month) => {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  return addDays(first, -((first.getDay() + 6) % 7));
};
export const gridRange = (month) => { const start = gridStart(month); return { start, end: addDays(start, 42) }; };

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

export const STATUS = {
  published: { label: 'Published', dot: '#10B981', bar: 'border-l-emerald-500', bg: 'bg-emerald-50/70 hover:bg-emerald-50', text: 'text-emerald-900' },
  scheduled: { label: 'Scheduled', dot: '#8B5CF6', bar: 'border-l-violet-500', bg: 'bg-violet-50/70 hover:bg-violet-50', text: 'text-violet-950' },
  publishing: { label: 'Publishing', dot: '#EAB308', bar: 'border-l-yellow-500', bg: 'bg-yellow-50/70 hover:bg-yellow-50', text: 'text-yellow-950' },
  draft: { label: 'Draft', dot: '#F59E0B', bar: 'border-l-amber-400', bg: 'bg-amber-50/70 hover:bg-amber-50', text: 'text-amber-950' },
  failed: { label: 'Failed', dot: '#EF4444', bar: 'border-l-red-500', bg: 'bg-red-50/70 hover:bg-red-50', text: 'text-red-950' },
};
const st = (s) => STATUS[s] || STATUS.draft;
const titleOf = (p) => p.youtubeTitle || p.content || 'Untitled post';

// ─────────────────────────────────────────────────────────────
// Month toolbar: title, prev / today / next, monthly totals
// ─────────────────────────────────────────────────────────────
export const CalendarToolbar = ({ month, onMonthChange, totals, busy }) => (
  <div className="space-y-2.5">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
          {month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
        </h2>
        {busy && <span className="w-4 h-4 shrink-0 rounded-full border-2 border-slate-200 border-t-indigo-500 animate-spin" aria-label="Loading" />}
      </div>
      <div className="shrink-0 inline-flex items-center rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <button type="button" aria-label="Previous month" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
          className="w-10 h-10 inline-flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900">
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button type="button" onClick={() => onMonthChange(new Date(new Date().getFullYear(), new Date().getMonth(), 1), true)}
          className="h-10 px-3.5 text-sm font-semibold text-slate-700 border-x border-slate-200 hover:bg-slate-50">
          Today
        </button>
        <button type="button" aria-label="Next month" onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
          className="w-10 h-10 inline-flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900">
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
    <div className="flex items-center gap-1.5 flex-wrap min-h-[1.75rem]" aria-label="This month">
      {['scheduled', 'published', 'draft', 'failed'].filter((s) => totals[s]).map((s) => (
        <span key={s} className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-600 tabular-nums">
          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st(s).dot }} />
          {totals[s]} {st(s).label.toLowerCase()}
        </span>
      ))}
      {!Object.values(totals).some(Boolean) && !busy && (
        <span className="text-xs text-slate-500">Nothing planned this month yet</span>
      )}
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────
// Month grid
// ─────────────────────────────────────────────────────────────
export const MonthGrid = ({ month, data, selected, onSelect, onCreate }) => {
  const todayKey = dayKey(new Date());
  const days = useMemo(() => {
    const start = gridStart(month);
    const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const lead = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
    const weeks = Math.ceil((lead + daysInMonth) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => addDays(start, i));
  }, [month]);

  return (
    <div role="grid" aria-label={month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}>
      {/* Weekday header */}
      <div className="grid grid-cols-7 border-b border-slate-100" role="row">
        {WEEKDAYS.map((w, i) => (
          <div key={w} role="columnheader" className={cn('py-2.5 text-center text-[11px] font-semibold uppercase tracking-wider', i > 4 ? 'text-slate-400' : 'text-slate-500')}>
            <span className="sm:hidden">{w.charAt(0)}</span><span className="hidden sm:inline">{w}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const key = dayKey(d);
          const posts = data[key] || [];
          const inMonth = d.getMonth() === month.getMonth();
          const isToday = key === todayKey;
          const isSelected = key === selected;
          const isPast = key < todayKey;
          const weekend = i % 7 > 4;
          const visible = posts.slice(0, 3);

          return (
            <div
              key={key}
              role="gridcell"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(key)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(key); } }}
              className={cn(
                'group relative min-w-0 cursor-pointer outline-none transition-colors',
                'border-b border-slate-100 [&:not(:nth-child(7n))]:border-r',
                'h-14 sm:h-16 md:h-auto md:min-h-[7.5rem] lg:min-h-[8rem] p-1 md:p-1.5',
                weekend && inMonth && 'bg-slate-50/50',
                !inMonth && 'bg-slate-50/80',
                isSelected ? 'bg-indigo-50/70 ring-2 ring-inset ring-indigo-400 z-[1]' : 'hover:bg-slate-50',
                'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500'
              )}
            >
              {/* Date number */}
              <div className="flex items-center justify-center md:justify-between gap-1">
                <span className={cn(
                  'inline-flex items-center justify-center w-7 h-7 rounded-full text-[13px] tabular-nums',
                  isToday ? 'sh-grad-logo text-white font-bold shadow-button' : inMonth ? 'text-slate-800 font-semibold' : 'text-slate-400 font-medium'
                )}>
                  {d.getDate()}
                </span>
                {!isPast && onCreate && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onCreate(key); }}
                    aria-label={`Plan a post on ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long' })}`}
                    className="hidden md:inline-flex w-6 h-6 items-center justify-center rounded-md text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-white hover:text-indigo-600 hover:shadow-sm transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Phones: dots */}
              {posts.length > 0 && (
                <div className="md:hidden mt-1 flex items-center justify-center gap-[3px]">
                  {posts.slice(0, 3).map((p) => (
                    <span key={p.id} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st(p.status).dot }} />
                  ))}
                  {posts.length > 3 && <span className="text-[9px] font-bold leading-none text-slate-500">+{posts.length - 3}</span>}
                </div>
              )}

              {/* Tablet / desktop: post cards */}
              <div className="hidden md:flex flex-col gap-1 mt-1">
                {visible.map((p) => (
                  <div
                    key={p.id}
                    title={`${timeOf(p.at)} · ${st(p.status).label} · ${titleOf(p)}`}
                    className={cn('min-w-0 rounded-md border-l-[3px] px-1.5 py-1 text-[11px] leading-tight transition-colors', st(p.status).bar, st(p.status).bg, st(p.status).text)}
                  >
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="flex -space-x-1 shrink-0">
                        {(p.platforms || []).slice(0, 2).map((pl) => (
                          <span key={pl} className="w-3.5 h-3.5 rounded-full bg-white ring-1 ring-white inline-flex items-center justify-center"><PlatformIcon platform={pl} size="sm" className="!w-2.5 !h-2.5" /></span>
                        ))}
                      </span>
                      <span className="font-semibold tabular-nums shrink-0">{timeOf(p.at)}</span>
                    </div>
                    <p className="truncate opacity-80 mt-0.5">{titleOf(p)}</p>
                  </div>
                ))}
                {posts.length > 3 && (
                  <span className="px-1.5 text-[11px] font-semibold text-indigo-600">+{posts.length - 3} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// Day agenda (selected day)
// ─────────────────────────────────────────────────────────────
export const DayAgenda = ({ dateKey, posts, onPublish, onCreate, onDelete }) => {
  const navigate = useNavigate();
  const date = parseDayKey(dateKey);
  const isPast = dateKey < dayKey(new Date());
  const isToday = dateKey === dayKey(new Date());

  return (
    <div className="sh-card overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-slate-100">
        <div className="min-w-0">
          <p className="sh-eyebrow mb-0.5">{isToday ? 'Today' : date.toLocaleDateString('en-IN', { weekday: 'long' })}</p>
          <h3 className="font-heading text-lg font-bold text-slate-900 truncate">
            {date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}
          </h3>
        </div>
        {!isPast && (
          <Button size="sm" variant="outline" className="shrink-0 h-9" onClick={() => onCreate(dateKey)}>
            <Plus className="w-4 h-4" /> New post
          </Button>
        )}
      </div>

      <div className="p-3 sm:p-4">
        {posts.length === 0 ? (
          <div className="flex flex-col items-center text-center py-8 px-4">
            <div className="w-12 h-12 rounded-2xl [background:var(--grad-soft)] ring-1 ring-inset ring-indigo-100 inline-flex items-center justify-center text-indigo-600 mb-3">
              <CalendarDays className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">Nothing planned{isToday ? ' today' : ' for this day'}</p>
            <p className="mt-1 text-xs text-slate-500 max-w-[16rem]">
              {isPast ? 'No posts were published on this day.' : 'Plan a post and it will publish automatically at the time you pick.'}
            </p>
            {!isPast && (
              <button type="button" onClick={() => onCreate(dateKey)} className="sh-btn-gradient mt-4 inline-flex items-center gap-2 h-10 px-4 rounded-xl text-sm font-semibold">
                <CalendarPlus className="w-4 h-4" /> Schedule a post
              </button>
            )}
          </div>
        ) : (
          <ol className="relative space-y-3">
            {/* timeline line */}
            <span aria-hidden="true" className="absolute left-[3.95rem] top-2 bottom-2 w-px bg-slate-200 hidden min-[400px]:block" />
            {posts.map((p) => {
              const links = (p.results || [])
                .filter((r) => r.status === 'published')
                .map((r) => ({ platform: r.platform, url: getPostUrl(r.platform, r) }))
                .filter((r) => r.url);
              return (
                <li key={p.id} className="relative flex gap-3">
                  <div className="hidden min-[400px]:flex flex-col items-end w-14 shrink-0 pt-3">
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums leading-tight text-right whitespace-nowrap">{timeOf(p.at)}</span>
                  </div>
                  <span aria-hidden="true" className="hidden min-[400px]:block absolute left-[3.7rem] top-[1.05rem] w-2.5 h-2.5 rounded-full ring-4 ring-white" style={{ backgroundColor: st(p.status).dot }} />
                  <div className={cn('flex-1 min-w-0 rounded-xl border bg-white p-3 shadow-sm min-[400px]:ml-3', p.status === 'failed' ? 'border-red-200' : 'border-slate-200/80')}>
                    <div className="flex items-start gap-3">
                      {p.thumbnail ? (
                        <img src={p.thumbnail} alt="" loading="lazy" className="w-14 h-14 rounded-lg object-cover bg-slate-100 shrink-0" />
                      ) : p.mediaCount > 0 ? (
                        <div className="w-14 h-14 rounded-lg bg-slate-100 shrink-0 inline-flex items-center justify-center text-slate-400">
                          {p.hasVideo ? <Video className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <p className="min-[400px]:hidden text-[11px] font-semibold text-slate-500 tabular-nums mb-0.5"><Clock className="inline w-3 h-3 -mt-px mr-1" />{timeOf(p.at)}</p>
                        {p.youtubeTitle && <p className="text-sm font-semibold text-slate-900 line-clamp-1">{p.youtubeTitle}</p>}
                        <p className={cn('text-sm text-slate-600 leading-snug break-words', p.youtubeTitle ? 'line-clamp-1' : 'line-clamp-2')}>{p.content || 'No caption'}</p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        {(p.platforms || []).map((pl) => <PlatformIcon key={pl} platform={pl} size="sm" />)}
                      </div>
                      <PostStatusBadge status={p.status} />
                    </div>
                    <div className="mt-2.5 pt-2.5 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                      <button type="button" onClick={() => navigate(`/posts/${p.id}/edit`)} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                        <Pencil className="w-3.5 h-3.5" /> Edit
                      </button>
                      {p.status === 'scheduled' && (
                        <button type="button" onClick={() => onPublish(p.id)} className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-emerald-700 hover:bg-emerald-50">
                          <Send className="w-3.5 h-3.5" /> Publish now
                        </button>
                      )}
                      {/* 🆕 Delete a post that isn't live yet (scheduled, draft or failed) */}
                      {onDelete && p.status !== 'published' && (
                        <button type="button" onClick={() => onDelete(p.id)} aria-label="Delete this post" className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50">
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      )}
                      {links.map((l) => (
                        <a key={l.platform} href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-semibold text-indigo-600 hover:bg-indigo-50">
                          <ExternalLink className="w-3.5 h-3.5" /> {viewOnLabel(l.platform)}
                        </a>
                      ))}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────
// "Next up" — the next scheduled posts in the loaded range
// ─────────────────────────────────────────────────────────────
export const UpNext = ({ data, onSelect }) => {
  const now = Date.now();
  const items = Object.values(data).flat()
    .filter((p) => p.status === 'scheduled' && new Date(p.at).getTime() >= now)
    .sort((a, b) => new Date(a.at) - new Date(b.at))
    .slice(0, 4);
  if (!items.length) return null;
  return (
    <div className="sh-card p-4 sm:p-5">
      <p className="sh-eyebrow mb-3">Next up</p>
      <ul className="space-y-1">
        {items.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onSelect(dayKey(new Date(p.at)))} className="w-full flex items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-slate-50">
              <span className="w-11 shrink-0 rounded-lg bg-violet-50 ring-1 ring-inset ring-violet-100 text-center py-1">
                <span className="block text-[10px] font-semibold uppercase text-violet-600 leading-tight">{new Date(p.at).toLocaleDateString('en-IN', { month: 'short' })}</span>
                <span className="block text-sm font-bold text-violet-900 leading-tight tabular-nums">{new Date(p.at).getDate()}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-slate-800 truncate">{titleOf(p)}</span>
                <span className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="tabular-nums">{timeOf(p.at)}</span>
                  <span className="flex gap-1">{(p.platforms || []).slice(0, 3).map((pl) => <PlatformIcon key={pl} platform={pl} size="sm" className="!w-3 !h-3" />)}</span>
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const CalendarLegend = () => (
  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-5 py-3 border-t border-slate-100">
    {['scheduled', 'published', 'draft', 'failed'].map((s) => (
      <span key={s} className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: st(s).dot }} />
        {st(s).label}
      </span>
    ))}
  </div>
);
