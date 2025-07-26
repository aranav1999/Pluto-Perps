'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { 
  ChartBarIcon, 
  ArrowRightOnRectangleIcon,
  Squares2X2Icon
} from '@heroicons/react/24/outline';
import Image from 'next/image';
import { clsx } from 'clsx';

const navigation = [
  { name: 'Dashboard', href: '/', icon: ChartBarIcon },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="hidden lg:fixed lg:inset-y-0 lg:z-50 lg:flex lg:w-72 lg:flex-col">
      <div className="flex grow flex-col gap-y-5 overflow-y-auto bg-slate-950/80 backdrop-blur-xl border-r border-white/10 px-6 pb-4">
        <div className="flex h-16 shrink-0 items-center">
          <div className="flex items-center space-x-3">
            <div className="relative">
              <Image
                src="/blue.png"
                alt="Pluto Logo"
                width={40}
                height={40}
                className="rounded-2xl shadow-lg shadow-cyan-500/25"
              />
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-gradient-to-r from-emerald-400 to-green-500 rounded-full animate-pulse"></div>
            </div>
            <div>
              <h1 className="text-xl font-bold gradient-text">Pluto</h1>
              <p className="text-xs text-gray-400">Notification Dashboard</p>
            </div>
          </div>
        </div>
        <nav className="flex flex-1 flex-col">
          <ul role="list" className="flex flex-1 flex-col gap-y-7">
            <li>
              <ul role="list" className="-mx-2 space-y-1">
                {navigation.map((item) => (
                  <li key={item.name}>
                    <Link
                      href={item.href}
                      className={clsx(
                        pathname === item.href
                          ? 'glass-card bg-white/10 text-white shadow-lg'
                          : 'text-gray-400 hover:text-white hover:bg-white/5',
                        'group flex gap-x-3 rounded-xl p-3 text-sm leading-6 font-semibold transition-all duration-300'
                      )}
                    >
                      <item.icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                      {item.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
            <li className="mt-auto">
              <div className="glass-card p-4">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-purple-500 to-pink-600 flex items-center justify-center shadow-lg shadow-purple-500/25">
                      <span className="text-sm font-bold text-white">A</span>
                    </div>
                  </div>
                  <div className="ml-3">
                    <p className="text-sm font-semibold text-white">Admin</p>
                    <p className="text-xs text-gray-400">admin@plutowallet.com</p>
                  </div>
                </div>
                <button className="mt-4 flex w-full items-center justify-center glass-button-secondary text-sm">
                  <ArrowRightOnRectangleIcon className="mr-2 h-4 w-4" />
                  Sign out
                </button>
              </div>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  );
}