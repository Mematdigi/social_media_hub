import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
<<<<<<< HEAD
import { LayoutDashboard, AtSign, FileText, Calendar, Inbox, BarChart3, ChevronLeft, ChevronRight, LogOut, Sparkles, Crown, ShieldCheck, X, ArrowRight } from 'lucide-react';
import { PlatformIcon } from '../accounts/PlatformIcon';
=======
import { LayoutDashboard, Link2, FileText, Calendar, Inbox, BarChart3, ChevronLeft, ChevronRight, LogOut, Sparkles, Bot, Crown, ShieldCheck, X } from 'lucide-react';
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
import { useAuth } from '../../context/AuthContext';
import { useAccounts } from '../../context/AccountsContext';
import { getPlatformConfig } from '../../utils/platformConfig';
import { cn } from '../../lib/utils';
import { preloadRoute } from '../../routes/lazyPages';

export const navItems = [
  { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
<<<<<<< HEAD
  { path: '/accounts', icon: AtSign, label: 'Accounts' },
  { path: '/posts', icon: FileText, label: 'Posts' },
  { path: '/agent', icon: Sparkles, label: 'AI Agent' },
=======
  { path: '/accounts', icon: Link2, label: 'Accounts' },
  { path: '/posts', icon: FileText, label: 'Posts' },
  { path: '/agent', icon: Bot, label: 'AI Agent' },
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
  { path: '/scheduler', icon: Calendar, label: 'Scheduler' },
  { path: '/inbox', icon: Inbox, label: 'Inbox', showBadge: true },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/credits', icon: Crown, label: 'Credits & plans' },
];
export const adminItem = { path: '/admin', icon: ShieldCheck, label: 'Admin' }; // only for ADMIN_EMAILS

/**
 * App sidebar.
 *  • Desktop (≥1024): fixed, 256px, collapsible to an 80px rail
 *  • Tablet (768–1023): 80px rail; expands as an overlay
 *  • Mobile (<768): off-canvas drawer (opened from the top bar)
 *
 * State lives in PageWrapper; this component is presentational.
 */
export const Sidebar = ({
  collapsed = false,
  onToggleCollapse,
  mobileOpen = false,
  onNavigate,
  onClose,
  isMobile = false,
  unreadCount = 0,
  credits = null,
}) => {
  const { user, logout } = useAuth();
  const { accounts } = useAccounts();
  const navigate = useNavigate();

  const handleLogout = () => {
    onNavigate?.();
    logout();
    navigate('/login');
  };

<<<<<<< HEAD
=======
  const displayedAccounts = accounts.slice(0, 5);
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
  const items = [...navItems, ...(credits?.isAdmin ? [adminItem] : [])];

  return (
    <aside
      id="app-sidebar"
      data-testid="sidebar"
      aria-label="Main navigation"
      aria-hidden={isMobile && !mobileOpen ? true : undefined}
      // `inert` keeps keyboard focus out of the hidden mobile drawer
      {...(isMobile && !mobileOpen ? { inert: true } : {})}
      style={{ width: isMobile ? undefined : collapsed ? 80 : 256 }}
      className={cn(
        'sh-sidebar fixed left-0 top-0 z-50 flex flex-col h-screen h-[100dvh]',
        'w-[min(18rem,86vw)] bg-white text-slate-600 border-r border-slate-200/80',
        'transition-[transform,width,box-shadow] duration-300 ease-out',
        isMobile
          ? cn('shadow-pop', mobileOpen ? 'translate-x-0' : '-translate-x-full')
          : 'translate-x-0 md:bg-white/95 md:backdrop-blur-xl',
        !isMobile && !collapsed && 'max-lg:shadow-pop'
      )}
    >
      {/* Subtle top glow */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(90%_100%_at_0%_0%,rgb(var(--accent-purple)/0.10),transparent_70%)]" />

      {/* Logo */}
      <div
        className={cn(
          'relative flex items-center h-16 shrink-0 px-4 border-b border-slate-200/70 pt-[env(safe-area-inset-top)] box-content',
          collapsed ? 'justify-center' : 'justify-between'
        )}
      >
        <div className={cn('flex items-center gap-2.5 min-w-0', collapsed && 'justify-center')}>
          <div className="sh-logo-mark">
            <Sparkles />
          </div>
          {!collapsed && (
            <span className="font-heading font-bold text-lg tracking-tight text-slate-900 truncate">SocialHub</span>
          )}
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="w-10 h-10 -mr-2 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

<<<<<<< HEAD
      {/* Collapse Button (tablet / desktop) — circle on the header's right edge */}
=======
      {/* Collapse Button (tablet / desktop) */}
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
      {!isMobile && (
        <button
          type="button"
          data-testid="sidebar-toggle"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          aria-controls="app-sidebar"
<<<<<<< HEAD
          className="flex absolute -right-3.5 top-[calc(env(safe-area-inset-top)+1.125rem)] z-10 w-7 h-7 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center text-slate-500 hover:text-indigo-600 hover:border-indigo-200 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
=======
          className="flex absolute -right-3 top-[3.25rem] z-10 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm items-center justify-center text-slate-500 hover:text-slate-900 hover:border-slate-300 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
        </button>
      )}

      {/* Navigation */}
      <nav className="relative flex-1 min-h-0 px-3 py-4 space-y-1 overflow-y-auto overscroll-contain">
        {!collapsed && <p className="sh-eyebrow px-3 pb-2">Workspace</p>}
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            data-testid={`nav-${item.label.toLowerCase()}`}
            onClick={onNavigate}
            onMouseEnter={() => preloadRoute(item.path)}
            onFocus={() => preloadRoute(item.path)}
            onTouchStart={() => preloadRoute(item.path)}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn('sh-nav-item', isMobile && 'h-11', collapsed && 'justify-center px-0', isActive && 'is-active')
            }
          >
            <item.icon className="w-5 h-5 flex-shrink-0" />
            {!collapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis flex-1">{item.label}</span>}
            {item.showBadge && unreadCount > 0 && !collapsed && (
              <span className="min-w-[1.375rem] h-5 px-1.5 inline-flex items-center justify-center rounded-full bg-rose-500 text-white text-[11px] font-semibold tabular-nums">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
            {item.showBadge && unreadCount > 0 && collapsed && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />
            )}
          </NavLink>
        ))}
      </nav>

<<<<<<< HEAD
      {/* Connected platforms */}
      {!collapsed && !isMobile && accounts.length > 0 && (() => {
        const platforms = [...new Set(accounts.map((a) => a.platform))];
        const shown = platforms.slice(0, 4);
        const more = accounts.length - shown.length;
        return (
          <NavLink to="/accounts" onClick={onNavigate} className="[@media(max-height:820px)]:hidden relative mx-3 mb-2.5 px-3.5 py-3 rounded-2xl bg-slate-50/80 ring-1 ring-inset ring-slate-200/70 hover:ring-indigo-200 transition shrink-0 block">
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800">
              <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-emerald-100" /> Connected
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              {shown.map((p) => (
                <span key={p} className="w-7 h-7 rounded-full bg-white shadow-sm ring-1 ring-slate-200/70 inline-flex items-center justify-center" title={getPlatformConfig(p).name || p}>
                  <PlatformIcon platform={p} size="sm" />
                </span>
              ))}
              {more > 0 && <span className="text-[13px] font-semibold text-slate-600 tabular-nums">+{more}</span>}
            </div>
          </NavLink>
        );
      })()}

      {/* AI credits left + Upgrade */}
      {!collapsed && credits && !credits.unlimited && credits.balance && (
        <div className="relative mx-3 mb-2.5 rounded-2xl p-3.5 text-white shrink-0 overflow-hidden shadow-[0_12px_30px_-12px_rgb(124_58_237/0.55)] [background:linear-gradient(140deg,#6366F1_0%,#8B5CF6_45%,#C026D3_80%,#EC4899_100%)]">
          <span aria-hidden="true" className="pointer-events-none absolute -top-10 -right-8 w-28 h-28 rounded-full bg-white/15 blur-xl" />
          <p className="relative text-[13px] font-semibold text-white/95">AI Credits Left</p>
          <div className="relative mt-2 grid grid-cols-3 divide-x divide-white/20 text-center">
            {[['post', 'Posts'], ['image', 'Images'], ['video', 'Videos']].map(([k, label]) => (
              <div key={k} className="px-1">
                <p className="font-heading text-xl font-bold leading-tight tabular-nums">{credits.balance[k] ?? 0}</p>
                <p className="text-[11px] text-white/80">{label}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => { onNavigate?.(); navigate('/credits'); }}
            className="relative mt-3 w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-white/15 ring-1 ring-inset ring-white/60 text-[13px] font-semibold hover:bg-white/25 transition-colors"
          >
            <Crown className="w-4 h-4" /> Upgrade Plan <ArrowRight className="w-3.5 h-3.5" />
=======
      {/* Connected Accounts Mini List */}
      {!collapsed && !isMobile && displayedAccounts.length > 0 && (
        <div className="relative mx-3 mb-2 px-3 py-3 rounded-xl border border-slate-200/80 bg-white shrink-0">
          <p className="sh-eyebrow mb-2.5">Connected</p>
          <div className="flex -space-x-2">
            {displayedAccounts.map((account) => {
              const config = getPlatformConfig(account.platform);
              return (
                <div key={account.id} className="relative w-8 h-8 rounded-full ring-2 ring-white bg-slate-100" title={account.accountName}>
                  <img src={account.profilePicture} alt={account.accountName} className="w-full h-full rounded-full object-cover" loading="lazy" />
                  <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-white" style={{ backgroundColor: config.color }} />
                </div>
              );
            })}
            {accounts.length > 5 && (
              <div className="w-8 h-8 rounded-full bg-white ring-2 ring-white shadow-sm flex items-center justify-center">
                <span className="text-[10px] font-semibold text-slate-600">+{accounts.length - 5}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* AI credits left + Upgrade */}
      {!collapsed && credits && !credits.unlimited && credits.balance && (
        <div className="relative mx-3 mb-2 rounded-xl border border-indigo-100 [background:var(--grad-soft)] p-3 shrink-0">
          <p className="sh-eyebrow !text-indigo-600">AI credits left</p>
          <p className="mt-1 text-xs text-slate-700 tabular-nums">
            <b>{credits.balance.post}</b> posts · <b>{credits.balance.image}</b> images · <b>{credits.balance.video}</b> videos
          </p>
          <button
            type="button"
            onClick={() => { onNavigate?.(); navigate('/credits'); }}
            className="sh-btn-gradient mt-2.5 w-full h-9 rounded-lg text-xs font-semibold"
          >
            Upgrade
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
          </button>
        </div>
      )}

<<<<<<< HEAD
      {/* User + Logout */}
      <div className="relative px-3 pt-1 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {collapsed ? (
          <div className="flex flex-col items-center gap-1.5 pt-2 border-t border-slate-200/70">
            <div className="w-9 h-9 rounded-full sh-grad-logo ring-2 ring-white shadow-sm flex items-center justify-center" title={user?.name}>
              <span className="text-sm font-semibold text-white">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            </div>
            <button type="button" data-testid="logout-btn" onClick={handleLogout} title="Logout" aria-label="Logout"
              className="w-10 h-10 inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors">
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-2xl bg-white ring-1 ring-slate-200/80 shadow-sm p-1.5 pl-2">
            <div className="w-8 h-8 rounded-full sh-grad-logo flex items-center justify-center shrink-0">
              <span className="text-sm font-semibold text-white">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-sm text-slate-900 truncate leading-tight" title={user?.email}>{user?.name}</p>
              {isMobile && <p className="text-[11px] text-slate-500 truncate">{user?.email}</p>}
            </div>
            <span aria-hidden="true" className="w-px h-6 bg-slate-200" />
            <button type="button" data-testid="logout-btn" onClick={handleLogout}
              className="shrink-0 inline-flex items-center gap-1.5 h-9 px-2.5 rounded-xl text-sm font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-600 transition-colors">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        )}
=======
      {/* User */}
      <div className="relative p-3 border-t border-slate-200/70 shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className={cn('flex items-center gap-3 px-2 py-2', collapsed && 'justify-center px-0')}>
          <div
            className="w-9 h-9 rounded-full sh-grad-logo ring-2 ring-white shadow-sm flex items-center justify-center flex-shrink-0"
            title={collapsed ? user?.name : undefined}
          >
            <span className="text-sm font-semibold text-white">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</span>
          </div>
          {!collapsed && (
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-sm text-slate-900 truncate">{user?.name}</p>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          )}
        </div>
        <button
          type="button"
          data-testid="logout-btn"
          onClick={handleLogout}
          title={collapsed ? 'Logout' : undefined}
          aria-label={collapsed ? 'Logout' : undefined}
          className={cn(
            'flex items-center gap-3 w-full h-10 px-3 mt-1 rounded-xl text-sm text-slate-500 hover:bg-rose-50 hover:text-rose-600 transition-colors font-medium',
            collapsed && 'justify-center px-0'
          )}
        >
          <LogOut className="w-[18px] h-[18px] flex-shrink-0" />
          {!collapsed && <span>Logout</span>}
        </button>
>>>>>>> 2e44a9e5cf66c6c42424e1669917d55f811b7b29
      </div>
    </aside>
  );
};

export default Sidebar;
