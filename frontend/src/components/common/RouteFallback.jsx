import React from 'react';

// Lightweight skeleton shown while a page chunk downloads (usually < 200 ms).
// Mirrors the app shell (rail on tablets, full sidebar on desktop, top bar on
// phones) so the layout doesn't jump.
export const RouteFallback = ({ withShell = true }) => (
  <div className="sh-shell min-h-screen sh-app-bg" aria-busy="true" aria-label="Loading">
    {withShell && (
      <>
        <div className="hidden md:block fixed inset-y-0 left-0 w-20 lg:w-64 bg-white/95 border-r border-slate-200/80 p-4 space-y-3">
          <div className="sh-skeleton h-9 w-9 lg:w-36" />
          <div className="pt-6 space-y-2">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <div key={i} className="sh-skeleton h-10" />)}
          </div>
        </div>
        <div className="sh-topbar">
          <div className="sh-skeleton h-8 w-32" />
          <div className="sh-skeleton h-8 w-8" />
        </div>
      </>
    )}
    <div className={withShell ? 'md:ml-20 lg:ml-64 sh-page-pad' : 'flex items-center justify-center min-h-screen'}>
      {withShell ? (
        <div className="mx-auto max-w-[1440px] space-y-5">
          <div className="sh-skeleton h-12 w-56 sm:w-72" />
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="sh-skeleton h-28 sm:h-32" />)}
          </div>
          <div className="sh-skeleton h-72" />
        </div>
      ) : (
        <div className="w-9 h-9 border-[3px] border-slate-200 border-t-indigo-600 rounded-full animate-spin" />
      )}
    </div>
  </div>
);

export default RouteFallback;
