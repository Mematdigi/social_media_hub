import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function NotFound() {
  const { isAuthenticated } = useAuth();
  return (
    <main className="min-h-screen min-h-[100dvh] sh-app-bg flex items-center justify-center p-4 sm:p-6">
      <div className="sh-card w-full max-w-md p-6 sm:p-8 text-center">
        <div className="sh-logo-mark sh-logo-mark--lg mx-auto"><Sparkles /></div>
        <h1 className="mt-5 font-heading text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-slate-600">This page does not exist, or it has moved.</p>
        <Link to={isAuthenticated ? '/dashboard' : '/'} className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-indigo-600 px-5 font-semibold text-white hover:bg-indigo-700">
          {isAuthenticated ? 'Go to dashboard' : 'Go to home page'}
        </Link>
      </div>
    </main>
  );
}
