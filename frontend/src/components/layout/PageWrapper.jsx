import React, { useState, useEffect, useCallback } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu, Sparkles } from 'lucide-react';
import { Sidebar, navItems, adminItem } from './Sidebar';
import { MobileBottomNav } from './MobileBottomNav';
import { useShellData, useViewport } from './useShellData';
import { cn } from '../../lib/utils';

const COLLAPSE_KEY = 'sh.sidebarCollapsed';

const readCollapsed = () => {
  try { return window.localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
};

const titleFor = (pathname) => {
  if (pathname === '/posts/new') return 'Create post';
  if (/^\/posts\/[^/]+\/edit$/.test(pathname)) return 'Edit post';
  const item = [...navItems, adminItem].find((i) => pathname === i.path || pathname.startsWith(`${i.path}/`));
  return item?.label || 'SocialHub';
};

/**
 * App shell used by every signed-in page.
 *
 * Props
 *  title     optional h1 rendered above the content (legacy pages)
 *  noPadding page manages its own padding
 *  fill      content fills the visible viewport height (chat / inbox
 *            style pages). Children get a flex column, so a child with
 *            `flex-1 min-h-0` takes the remaining height.
 */
export const PageWrapper = ({ children, title, noPadding = false, fill = false }) => {
  const viewport = useViewport();
  const isMobile = viewport === 'mobile';
  const isTablet = viewport === 'tablet';
  const { pathname } = useLocation();
  const { unreadCount, credits } = useShellData();

  const [desktopCollapsed, setDesktopCollapsed] = useState(readCollapsed);
  const [tabletExpanded, setTabletExpanded] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const collapsed = isMobile ? false : isTablet ? !tabletExpanded : desktopCollapsed;
  // On tablets the expanded sidebar floats over the content
  const overlayOpen = (isMobile && mobileNavOpen) || (isTablet && tabletExpanded);

  const toggleCollapse = useCallback(() => {
    if (isTablet) { setTabletExpanded((v) => !v); return; }
    setDesktopCollapsed((v) => {
      const next = !v;
      try { window.localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* private mode */ }
      return next;
    });
  }, [isTablet]);

  const closeOverlay = useCallback(() => {
    setMobileNavOpen(false);
    setTabletExpanded(false);
  }, []);

  // Close drawer / overlay on navigation and when the breakpoint changes
  useEffect(() => { closeOverlay(); }, [pathname, viewport, closeOverlay]);

  // Lock background scroll + close on Escape while the drawer is open
  useEffect(() => {
    if (!overlayOpen) return undefined;
    const { overflow } = document.body.style;
    if (isMobile) document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') closeOverlay(); };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [overlayOpen, isMobile, closeOverlay]);

  return (
    <div className="sh-shell min-h-screen min-h-[100dvh] sh-app-bg">
      <a href="#main-content" className="sh-skip-link">Skip to content</a>

      <Sidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileNavOpen}
        onNavigate={closeOverlay}
        onClose={closeOverlay}
        isMobile={isMobile}
        unreadCount={unreadCount}
        credits={credits}
      />

      {/* Backdrop for the mobile drawer / tablet overlay */}
      <div
        aria-hidden="true"
        onClick={closeOverlay}
        className={cn(
          'fixed inset-0 z-40 bg-slate-950/45 backdrop-blur-[2px] transition-opacity duration-300 lg:hidden',
          overlayOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'
        )}
      />

      <div
        className={cn(
          'sh-shell__col min-h-screen min-h-[100dvh] min-w-0 flex flex-col transition-[margin] duration-300 ease-out',
          isMobile ? 'ml-0' : isTablet ? 'ml-20' : desktopCollapsed ? 'ml-20' : 'ml-64'
        )}
      >
        {/* Mobile top bar */}
        <header className="sh-topbar">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="sh-logo-mark !w-8 !h-8 !rounded-[0.625rem]">
              <Sparkles />
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block font-heading font-semibold text-[0.9375rem] tracking-tight text-slate-900">SocialHub</span>
              <span className="block text-[11px] text-slate-500 truncate">{titleFor(pathname)}</span>
            </div>
          </div>
          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={mobileNavOpen}
            aria-controls="app-sidebar"
            onClick={() => setMobileNavOpen(true)}
            className="relative w-11 h-11 -mr-2 inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <Menu className="w-5 h-5" />
            {unreadCount > 0 && <span className="absolute top-2.5 right-2.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white" />}
          </button>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'min-w-0 w-full mx-auto max-w-[1440px] outline-none',
            !noPadding && 'sh-page-pad',
            // fill: exact viewport height (no flex-grow, or content would stretch it)
            fill ? 'sh-fill flex-none flex flex-col' : 'flex-1'
          )}
        >
          {title && (
            <h1 className="text-2xl sm:text-3xl font-heading font-bold text-slate-900 mb-6 sm:mb-8 shrink-0">
              {title}
            </h1>
          )}
          {children}
        </main>
      </div>

      {isMobile && <MobileBottomNav unreadCount={unreadCount} />}
    </div>
  );
};

export default PageWrapper;
