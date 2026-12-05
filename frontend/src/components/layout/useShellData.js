import { useState, useEffect, useCallback, useSyncExternalStore } from 'react';
import { useAuth } from '../../context/AuthContext';
import { inboxAPI, creditsAPI } from '../../services/api';

// ─────────────────────────────────────────────────────────────
// Shared data for the app shell (sidebar, mobile drawer, bottom nav).
// Values are cached at module level so badges don't flicker to 0
// when navigating between pages (each page mounts its own shell).
// ─────────────────────────────────────────────────────────────
let lastUnreadCount = 0;
let lastCredits = null;

export const useShellData = () => {
  const { isAuthenticated } = useAuth();
  const [unreadCount, setUnreadCount] = useState(lastUnreadCount);
  const [credits, setCredits] = useState(lastCredits);

  const fetchUnreadCount = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const response = await inboxAPI.getUnreadCount();
      lastUnreadCount = response.data.total;
      setUnreadCount(response.data.total);
    } catch (error) {
      console.error('Failed to fetch unread count');
    }
  }, [isAuthenticated]);

  // AI credits left (and whether this user is an admin)
  const fetchCredits = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const response = await creditsAPI.get();
      lastCredits = response.data;
      setCredits(response.data);
    } catch (error) {
      // credits are optional in the shell
    }
  }, [isAuthenticated]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60000); // every 60 s
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  useEffect(() => {
    fetchCredits();
    const interval = setInterval(fetchCredits, 120000); // every 2 min
    return () => clearInterval(interval);
  }, [fetchCredits]);

  return { unreadCount, credits };
};

// ─────────────────────────────────────────────────────────────
// Viewport helper — matches the Tailwind breakpoints used by the shell.
//   mobile  : < 768px   → off-canvas drawer + top bar + bottom nav
//   tablet  : 768–1023  → icon rail (expandable as an overlay)
//   desktop : ≥ 1024    → full sidebar (user can collapse to a rail)
// ─────────────────────────────────────────────────────────────
const getViewport = () => {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
};

const subscribe = (cb) => {
  window.addEventListener('resize', cb);
  window.addEventListener('orientationchange', cb);
  return () => {
    window.removeEventListener('resize', cb);
    window.removeEventListener('orientationchange', cb);
  };
};

export const useViewport = () => useSyncExternalStore(subscribe, getViewport, () => 'desktop');
