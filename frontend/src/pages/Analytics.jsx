import React, { useEffect, useState, useCallback } from 'react';
import { motion } from 'framer-motion';
<<<<<<< HEAD
import { BarChart3, Users, Eye, TrendingUp, FileText, RefreshCw, ArrowUp, ArrowDown, AlertTriangle, Link2, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
=======
import { BarChart3, Users, Eye, TrendingUp, FileText, RefreshCw, ArrowUp, ArrowDown } from 'lucide-react';
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { PageWrapper } from '../components/layout/PageWrapper';
import { PageHeader } from '../components/layout/PageHeader';
import { PlatformIcon } from '../components/accounts/PlatformIcon';
import { PageLoader } from '../components/common/Loader';
import { Button } from '../components/ui/button';
import { analyticsAPI } from '../services/api';
import { format, subDays } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '../lib/utils';

// Chart styling tokens (visual only)
const CHART = {
  grid: '#E7E4F2',
  axis: '#9E98B6',
  tooltip: {
    background: '#FFFFFF',
    border: '1px solid #E7E4F2',
    borderRadius: 12,
    boxShadow: '0 12px 40px -8px rgb(17 21 36 / 0.20)',
    fontSize: 12,
    padding: '8px 12px',
  },
  tooltipLabel: { color: '#18152B', fontWeight: 600, marginBottom: 4 },
  legend: { fontSize: 12, paddingTop: 12, color: '#524C6C' },
};

const MetricCard = ({ icon: Icon, label, value, change, changePercent, color }) => {
  const isPositive = change >= 0;
  const formatValue = (val) => {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${(val / 1000).toFixed(1)}K`;
    return val.toString();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="sh-card sh-card--hover relative overflow-hidden p-4 sm:p-5"
    >
      <div className="absolute inset-x-0 top-0 h-0.5 opacity-80" style={{ background: `linear-gradient(90deg, ${color}, transparent)` }} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.8125rem] leading-snug font-medium text-slate-500 mb-2 line-clamp-2">{label}</p>
          <p className="text-[1.375rem] sm:text-[1.875rem] leading-none font-heading font-bold text-slate-900 tabular-nums whitespace-nowrap">{formatValue(value)}</p>
          {change !== undefined && (
            <div className={cn('inline-flex items-center gap-1 mt-3 h-6 px-2 rounded-full text-xs font-semibold ring-1 ring-inset', isPositive ? 'bg-green-50 text-green-700 ring-green-200' : 'bg-red-50 text-red-600 ring-red-200')}>
              {isPositive ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
              <span>{changePercent || `${isPositive ? '+' : ''}${change}`}</span>
            </div>
          )}
        </div>
        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl max-[400px]:hidden flex items-center justify-center shrink-0" style={{ backgroundColor: `${color}14`, boxShadow: `inset 0 0 0 1px ${color}26` }}>
          <Icon className="w-5 h-5" style={{ color }} />
        </div>
      </div>
    </motion.div>
  );
};

<<<<<<< HEAD
const ago = (iso) => {
  if (!iso) return null;
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.round(h / 24)} d ago`;
};

const STATUS_CHIP = {
  ok: null,
  pending: { label: 'Waiting for first sync', cls: 'bg-slate-50 text-slate-600 ring-slate-200' },
  needs_permission: { label: 'Reconnect needed', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
  error: { label: 'Sync failed', cls: 'bg-red-50 text-red-700 ring-red-200' },
  unsupported: { label: 'Not available yet', cls: 'bg-slate-50 text-slate-500 ring-slate-200' },
};

=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
export default function Analytics() {
  const [overview, setOverview] = useState(null);
  const [followersData, setFollowersData] = useState({ dates: [], series: [] });
  const [engagementData, setEngagementData] = useState({ platforms: [], metrics: {} });
  const [topPosts, setTopPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [dateRange, setDateRange] = useState('30');

  const startDate = format(subDays(new Date(), parseInt(dateRange)), 'yyyy-MM-dd');
  const endDate = format(new Date(), 'yyyy-MM-dd');

<<<<<<< HEAD
  const fetchData = useCallback(async (silent = false) => {
=======
  const fetchData = useCallback(async () => {
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
    try {
      const [overviewRes, followersRes, engagementRes, postsRes] = await Promise.all([
        analyticsAPI.getOverview(startDate, endDate),
        analyticsAPI.getFollowers(startDate, endDate),
        analyticsAPI.getEngagement(startDate, endDate),
        analyticsAPI.getTopPosts(startDate, endDate),
      ]);
      setOverview(overviewRes.data);
      setFollowersData(followersRes.data);
      setEngagementData(engagementRes.data);
      setTopPosts(postsRes.data);
    } catch (error) {
<<<<<<< HEAD
      if (!silent) toast.error('Failed to load analytics');
=======
      toast.error('Failed to load analytics');
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate]);

<<<<<<< HEAD
  // 🆕 While the server refreshes data in the background, reload every 15 s
  useEffect(() => {
    if (!overview?.syncing) return undefined;
    const id = setTimeout(() => fetchData(true), 15000);
    return () => clearTimeout(id);
  }, [overview, fetchData]);

=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
<<<<<<< HEAD
      const { data } = await analyticsAPI.sync();
      if (data?.running) toast.info(data.message || 'Sync is still running — refresh in a minute.');
      else {
        const problems = (data?.results || []).filter((r) => r.status === 'needs_permission' || r.status === 'error');
        if (problems.length) toast.warning(`${problems.length} account(s) need attention — see the note on this page.`);
        else toast.success('Analytics updated from your accounts');
      }
      fetchData(true);
=======
      await analyticsAPI.sync();
      toast.success('Analytics synced!');
      fetchData();
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
    } catch (error) {
      toast.error('Sync failed');
    } finally {
      setSyncing(false);
    }
  };

  // Transform data for Recharts
  const lineChartData = followersData.dates.map((date, i) => {
    const point = { date: format(new Date(date), 'MMM d') };
    followersData.series.forEach((s) => {
<<<<<<< HEAD
      point[s.platform] = s.data[i] ?? null; // null = not measured that day (line skips it)
=======
      point[s.platform] = s.data[i] || 0;
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
    });
    return point;
  });

  const barChartData = engagementData.platforms.map((platform, i) => ({
    platform,
    likes: engagementData.metrics.likes?.[i] || 0,
    comments: engagementData.metrics.comments?.[i] || 0,
    shares: engagementData.metrics.shares?.[i] || 0,
  }));

  if (loading) return <PageWrapper title="Analytics"><PageLoader /></PageWrapper>;

  return (
    <PageWrapper>
      <PageHeader
        icon={BarChart3}
        title="Analytics"
        subtitle="Track your social media performance"
        actions={
          <div className="flex flex-col min-[420px]:flex-row items-stretch min-[420px]:items-center gap-2 sm:gap-3 w-full lg:w-auto">
            {/* Date Range Selector */}
            <div className="sh-segmented w-full min-[420px]:w-auto">
              {['7', '30', '90'].map((days) => (
                <button
                  key={days}
                  onClick={() => setDateRange(days)}
                  className={cn('sh-segmented__btn flex-1 min-[420px]:flex-none tabular-nums', dateRange === days && 'is-active')}
                >
                  {days}D
                </button>
              ))}
            </div>

            {/* Sync Button */}
            <Button
              onClick={handleSync}
              disabled={syncing}
              variant="outline"
            >
              <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin')} />
              Sync Data
            </Button>
          </div>
        }
      />

<<<<<<< HEAD
      {/* 🆕 Sync status + accounts that need attention */}
      {(() => {
        const attention = (overview?.platformSummary || []).filter((p) => p.status === 'needs_permission' || p.status === 'error');
        return (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 -mt-3 sm:-mt-4 mb-4 text-xs text-slate-500">
              {overview?.syncing ? (
                <span className="inline-flex items-center gap-1.5 text-indigo-600 font-medium"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Updating from your connected accounts…</span>
              ) : overview?.lastSyncedAt ? (
                <span>Last updated {ago(overview.lastSyncedAt)}</span>
              ) : null}
              <span className="hidden sm:inline">Live data from Facebook Pages, Instagram and YouTube.</span>
            </div>
            {attention.length > 0 && (
              <div role="status" className="mb-4 sm:mb-6 rounded-2xl border border-amber-200 bg-amber-50/80 p-4 flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-900">Some accounts can't share their analytics yet</p>
                  <ul className="mt-1 space-y-0.5 text-sm text-amber-800">
                    {attention.map((a) => <li key={a.accountId} className="break-words"><b className="font-semibold">{a.accountName}</b> — {a.message}</li>)}
                  </ul>
                  <Link to="/accounts" className="mt-2 inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white text-sm font-semibold text-amber-900 ring-1 ring-inset ring-amber-200 hover:bg-amber-100">
                    <Link2 className="w-4 h-4" /> Go to Accounts
                  </Link>
                </div>
              </div>
            )}
          </>
        );
      })()}

=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
      {/* Overview Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-4 sm:mb-6">
        <MetricCard icon={Users} label="Total Followers" value={overview?.totalFollowers || 0} change={overview?.followersGrowth} changePercent={overview?.followersGrowthPercent} color="#6366F1" />
        <MetricCard icon={Eye} label="Total Reach" value={overview?.totalReach || 0} color="#A855F7" />
        <MetricCard icon={TrendingUp} label="Avg Engagement" value={`${overview?.avgEngagementRate || 0}%`} color="#EC4899" />
        <MetricCard icon={FileText} label="Published Posts" value={overview?.totalPosts || 0} color="#10B981" />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6 mb-4 sm:mb-6">
        {/* Followers Chart */}
        <div className="sh-card overflow-hidden">
          <div className="sh-card-header">
            <div>
              <h3 className="sh-card-title">Followers Growth</h3>
              <p className="sh-card-subtitle">Audience size over the selected range</p>
            </div>
          </div>
          <div className="p-3 pt-5 sm:p-5">
            {lineChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={lineChartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 12, fill: CHART.axis }} stroke={CHART.grid} tickLine={false} axisLine={false} />
<<<<<<< HEAD
                  <YAxis tick={{ fontSize: 12, fill: CHART.axis }} stroke={CHART.grid} tickLine={false} axisLine={false} tickFormatter={(v) => v >= 1e6 ? `${(v/1e6).toFixed(1)}M` : v >= 1000 ? `${(v/1000).toFixed(v >= 10000 ? 0 : 1)}K` : v} />
                  <Tooltip contentStyle={CHART.tooltip} labelStyle={CHART.tooltipLabel} cursor={{ stroke: CHART.grid }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={CHART.legend} />
                  {followersData.series.map((s) => (
                    <Line key={s.platform} connectNulls type="monotone" dataKey={s.platform} stroke={s.color} strokeWidth={2.25} dot={lineChartData.length <= 3 ? { r: 3, strokeWidth: 0, fill: s.color } : false} activeDot={{ r: 4, strokeWidth: 0 }} />
=======
                  <YAxis tick={{ fontSize: 12, fill: CHART.axis }} stroke={CHART.grid} tickLine={false} axisLine={false} tickFormatter={(v) => v >= 1000 ? `${(v/1000).toFixed(0)}K` : v} />
                  <Tooltip contentStyle={CHART.tooltip} labelStyle={CHART.tooltipLabel} cursor={{ stroke: CHART.grid }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={CHART.legend} />
                  {followersData.series.map((s) => (
                    <Line key={s.platform} type="monotone" dataKey={s.platform} stroke={s.color} strokeWidth={2.25} dot={false} activeDot={{ r: 4, strokeWidth: 0 }} />
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] sh-empty">
                <div className="sh-empty__icon"><Users /></div>
                <p className="sh-empty__desc !mb-0">No data available</p>
              </div>
            )}
          </div>
        </div>

        {/* Engagement Chart */}
        <div className="sh-card overflow-hidden">
          <div className="sh-card-header">
            <div>
              <h3 className="sh-card-title">Engagement by Platform</h3>
              <p className="sh-card-subtitle">Likes, comments and shares</p>
            </div>
          </div>
          <div className="p-3 pt-5 sm:p-5">
            {barChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={barChartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} barGap={3}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="platform" tick={{ fontSize: 12, fill: CHART.axis }} stroke={CHART.grid} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 12, fill: CHART.axis }} stroke={CHART.grid} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={CHART.tooltip} labelStyle={CHART.tooltipLabel} cursor={{ fill: 'rgb(241 243 248 / 0.7)' }} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={CHART.legend} />
                  <Bar dataKey="likes" fill="#6366F1" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="comments" fill="#A855F7" radius={[6, 6, 0, 0]} maxBarSize={28} />
                  <Bar dataKey="shares" fill="#EC4899" radius={[6, 6, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-[300px] sh-empty">
                <div className="sh-empty__icon"><BarChart3 /></div>
                <p className="sh-empty__desc !mb-0">No data available</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Platform Breakdown */}
      {overview?.platformSummary?.length > 0 && (
        <div className="sh-card overflow-hidden mb-4 sm:mb-6">
          <div className="sh-card-header">
            <h3 className="sh-card-title">Platform Breakdown</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {overview.platformSummary.map((platform) => (
              <div
<<<<<<< HEAD
                key={platform.accountId || platform.platform}
=======
                key={platform.platform}
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-4 sm:px-6 hover:bg-slate-50/70 transition-colors gap-3 sm:gap-0"
              >
                {/* Left Side: Platform Icon & Name */}
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <PlatformIcon platform={platform.platform} size="md" showBackground />
                  <div className="min-w-0">
<<<<<<< HEAD
                    <p className="font-semibold text-slate-900 capitalize text-sm sm:text-[0.9375rem] flex flex-wrap items-center gap-2">
                      {platform.platform}
                      {STATUS_CHIP[platform.status] && (
                        <span className={cn('inline-flex items-center h-5 px-2 rounded-full text-[10px] font-semibold normal-case ring-1 ring-inset', STATUS_CHIP[platform.status].cls)}>
                          {STATUS_CHIP[platform.status].label}
                        </span>
                      )}
                    </p>
=======
                    <p className="font-semibold text-slate-900 capitalize text-sm sm:text-[0.9375rem]">{platform.platform}</p>
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                    <p className="text-xs sm:text-sm text-slate-500 truncate">{platform.accountName}</p>
                  </div>
                </div>

                {/* Right Side: Stats (Stacks on mobile, horizontal on desktop) */}
                <div className="flex items-center justify-between sm:justify-end gap-4 sm:gap-10 border-t border-slate-100 sm:border-none pt-3 sm:pt-0">
                  <div className="text-left sm:text-right">
<<<<<<< HEAD
                    <p className="sh-eyebrow mb-1">Reach</p>
                    <p className="font-semibold text-slate-900 text-sm sm:text-base tabular-nums">{(platform.reach || 0).toLocaleString()}</p>
                  </div>
                  <div className="text-left sm:text-right">
=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                    <p className="sh-eyebrow mb-1">Followers</p>
                    <p className="font-semibold text-slate-900 text-sm sm:text-base tabular-nums">{platform.followers.toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="sh-eyebrow mb-1">Engagement</p>
                    <p className="font-semibold text-slate-900 text-sm sm:text-base tabular-nums">{platform.engagementRate}%</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Top Posts */}
      <div className="sh-card overflow-hidden">
        <div className="sh-card-header">
          <h3 className="sh-card-title">Top Performing Posts</h3>
        </div>
        {topPosts.length > 0 ? (
          <div className="overflow-x-auto">
<<<<<<< HEAD
            <table className="sh-table min-w-[760px]">
=======
            <table className="sh-table min-w-[680px]">
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
              <thead>
                <tr>
                  <th className="text-left">Post</th>
                  <th className="text-left">Platforms</th>
                  <th className="text-right">Likes</th>
                  <th className="text-right">Comments</th>
                  <th className="text-right">Shares</th>
<<<<<<< HEAD
                  <th className="text-right">Reach / views</th>
=======
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                  <th className="text-right">Eng. Rate</th>
                </tr>
              </thead>
              <tbody>
                {topPosts.map((post) => (
                  <tr key={post.id}>
                    <td className="max-w-xs">
                      <p className="text-sm font-medium text-slate-800 truncate">{post.content}</p>
                    </td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        {post.platforms?.map((p) => <PlatformIcon key={p} platform={p} size="sm" />)}
                      </div>
                    </td>
                    <td className="text-right tabular-nums">{post.likes.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{post.comments.toLocaleString()}</td>
                    <td className="text-right tabular-nums">{post.shares.toLocaleString()}</td>
<<<<<<< HEAD
                    <td className="text-right tabular-nums">{post.reach ? post.reach.toLocaleString() : '—'}</td>
                    <td className="text-right">
                      {post.engagementRate != null ? (
                        <span className="inline-flex items-center h-6 px-2 rounded-full bg-green-50 text-green-700 ring-1 ring-inset ring-green-200 text-xs font-semibold tabular-nums">{post.engagementRate}%</span>
                      ) : (
                        <span className="text-xs text-slate-400" title={post.measured ? 'Reach not available for this post' : 'Stats not available yet'}>—</span>
                      )}
=======
                    <td className="text-right">
                      <span className="inline-flex items-center h-6 px-2 rounded-full bg-green-50 text-green-700 ring-1 ring-inset ring-green-200 text-xs font-semibold tabular-nums">{post.engagementRate}%</span>
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="sh-empty">
            <div className="sh-empty__icon"><FileText /></div>
<<<<<<< HEAD
            <p className="sh-empty__desc !mb-0">No posts published in this period</p>
=======
            <p className="sh-empty__desc !mb-0">No published posts yet</p>
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
          </div>
        )}
      </div>
    </PageWrapper>
  );
}
