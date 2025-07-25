'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bars3Icon, ServerIcon } from '@heroicons/react/24/outline';

const pageNames: Record<string, string> = {
  '/': 'Dashboard',
  '/send': 'Send Notification',
  '/broadcast': 'Broadcast Notification',
  '/types': 'Notification Types',
  '/users': 'Users & Push Tokens',
  '/analytics': 'Analytics',
  '/settings': 'Settings',
};

export function Header() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const currentPageName = pageNames[pathname] || 'Dashboard';

  return (
    <div className="sticky top-0 z-40 flex h-16 shrink-0 items-center gap-x-4 border-b border-white/10 bg-slate-950/80 backdrop-blur-xl px-4 shadow-lg sm:gap-x-6 sm:px-6 lg:px-8">
      <button
        type="button"
        className="-m-2.5 p-2.5 text-gray-400 lg:hidden hover:text-white transition-colors"
        onClick={() => setMobileMenuOpen(true)}
      >
        <span className="sr-only">Open sidebar</span>
        <Bars3Icon className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* Separator */}
      <div className="h-6 w-px bg-white/10 lg:hidden" aria-hidden="true" />

      <div className="flex flex-1 gap-x-4 self-stretch lg:gap-x-6">
        <div className="flex items-center">
          <h1 className="text-xl font-bold text-white">{currentPageName}</h1>
        </div>
        <div className="flex items-center gap-x-4 lg:gap-x-6">
          {/* Quick stats */}
          <div className="hidden sm:flex sm:items-center sm:space-x-4">
            <div className="glass-card px-4 py-2 flex items-center">
              <ServerIcon className="mr-2 h-4 w-4 text-emerald-400" />
              <span className="text-sm text-gray-300">Server: </span>
              <span className="ml-1 text-emerald-400 font-semibold">Online</span>
            </div>
          </div>

          {/* Profile dropdown placeholder */}
          <div className="flex items-center">
            <div className="h-8 w-8 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
              <span className="text-sm font-bold text-white">A</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}