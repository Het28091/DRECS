'use client';

import Link from 'next/link';
import { NotificationMenu } from './NotificationMenu';
import { useRouter } from 'next/navigation';
import { LogOut, MapPin, Menu, Phone, PlusCircle } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

/**
 * High-utility top navigation console bar.
 */
export function Navbar({ onMenuToggle, menuOpen }: { onMenuToggle: () => void; menuOpen: boolean }) {
  const router = useRouter();
  const { user, isLoading, logout } = useAuth();

  const displayName = isLoading ? '…' : user?.name ?? 'Guest';

  const handleLogout = async () => {
    try { await logout(); router.replace('/login'); }
    catch { window.alert('Sign-out could not be confirmed. Check your connection and retry.'); }
  };

  const management = user?.role === 'admin' || user?.role === 'authority';
  return (
    <header className="fixed inset-x-0 top-0 z-40 bg-white border-b border-slate-200">
      <div className="flex items-center justify-center gap-2 h-8 bg-orange-700 text-xs font-medium">
        <Phone size={14} aria-hidden="true" />
        <Link className="underline underline-offset-2" href="/preparedness">Find local emergency numbers</Link>
      </div>
      <div className="flex h-16 items-center gap-1 sm:gap-3 px-1 sm:px-5">
        <button type="button" onClick={onMenuToggle} aria-label="Open navigation" aria-expanded={menuOpen} className="lg:hidden p-2 rounded hover:bg-slate-100"><Menu size={22} /></button>
        <Link href="/dashboard" aria-label="DRECS dashboard" className="flex items-center gap-2 mr-auto text-orange-800">
          <img src="/favicon.svg" alt="" width={32} height={32} className="hidden sm:block"/>
          <span className="text-base sm:text-xl font-bold tracking-tight">DRECS</span>
          <span className="hidden xl:block border-l pl-4 ml-3 text-slate-600">Disaster response &amp; coordination</span>
        </Link>
        <Link href={management ? '/map' : '/incidents/report'} className={'inline-flex items-center gap-2 rounded-lg min-h-11 px-2 sm:px-4 text-xs sm:text-base font-semibold text-white ' + (management ? 'bg-orange-700 hover:bg-orange-800' : 'bg-red-700 hover:bg-red-800')}>
          {management ? <MapPin className="hidden sm:block" size={18}/> : <PlusCircle className="hidden sm:block" size={18}/>}
          {management ? 'Emergency map' : 'Report incident'}
        </Link>
        <NotificationMenu />
        <div className="hidden md:block border-l pl-4">
          <p className="max-w-44 truncate font-semibold text-orange-800 leading-5">{displayName}</p>
          <p className="text-xs text-slate-600 capitalize">{user?.role === 'admin' ? 'Administrator' : user?.role}</p>
        </div>
        <button id="navbar-logout" aria-label="Sign out on all devices" onClick={handleLogout}
          className="p-2 text-slate-600 hover:text-red-800 hover:bg-red-50 rounded" title="Sign out on all devices">
          <LogOut size={19} />
        </button>
      </div>
    </header>
  );
}
