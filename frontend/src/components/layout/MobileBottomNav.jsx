import React from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, FileText, Plus, Bot, Inbox } from 'lucide-react';
import { cn } from '../../lib/utils';
import { preloadRoute } from '../../routes/lazyPages';

const items = [
  { path: '/dashboard', icon: LayoutDashboard, label: 'Home' },
  { path: '/posts', icon: FileText, label: 'Posts', end: true },
  { path: '/posts/new', icon: Plus, label: 'Create', primary: true },
  { path: '/agent', icon: Bot, label: 'AI Agent' },
  { path: '/inbox', icon: Inbox, label: 'Inbox', showBadge: true },
];

/**
 * Bottom tab bar — phones only (<768px).
 * The full menu (Accounts, Scheduler, Analytics, Credits…) lives in the drawer
 * opened from the top bar.
 */
export const MobileBottomNav = ({ unreadCount = 0 }) => {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Quick navigation"
      className="sh-bottom-nav md:hidden"
    >
      <ul className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {items.map((item) => {
          // "Posts" should not light up while creating / editing a post
          const isActive = item.end
            ? pathname === item.path || /^\/posts\/[^/]+\/edit$/.test(pathname)
            : pathname === item.path || (item.path !== '/posts/new' && pathname.startsWith(`${item.path}/`));
          return (
            <li key={item.path} className="flex">
              <NavLink
                to={item.path}
                onTouchStart={() => preloadRoute(item.path)}
                aria-current={isActive ? 'page' : undefined}
                className={cn('sh-bottom-nav__item', isActive && 'is-active', item.primary && 'is-primary')}
              >
                <span className="sh-bottom-nav__icon">
                  <item.icon aria-hidden="true" />
                  {item.showBadge && unreadCount > 0 && (
                    <span className="sh-bottom-nav__badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
                  )}
                </span>
                <span className="sh-bottom-nav__label">{item.label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};

export default MobileBottomNav;
