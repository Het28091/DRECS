'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, X } from 'lucide-react';
import { useSocket } from '@/hooks/useSocket';
import { useAuth } from '@/hooks/useAuth';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { notificationHref as href, getMyNotifications, markNotificationAsRead } from '@/lib/notifications';
import { Notification } from '@/types';

export function NotificationMenu() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Notification[]>([]);
  const [error, setError] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const preference = 'drecs:mute:' + user?.id;
  const [muted, setMuted] = useState(false);
  const seen = useRef(new Set<string>());
  const initialized = useRef(false);
  const revision = useRef(0);
  const muteRef = useRef(false);

  function announce(item: Notification) {
    if (item.recipient !== user?.id || seen.current.has(item.id)) return;
    seen.current.add(item.id);
    if (seen.current.size > 250) seen.current.delete(seen.current.values().next().value!);
    if (!item.isRead && !muteRef.current)
      setToasts(current => [item, ...current].slice(0,3));
  }
  const load = async () => {
    if (!user) return;
    const version = ++revision.current;
    try {
      const data = await getMyNotifications();
      if (version !== revision.current) return;
      if (initialized.current) [...data.notifications].reverse().forEach(announce);
      else {
        data.notifications.forEach(item => seen.current.add(item.id));
        initialized.current = true;
      }
      setToasts(current => current.filter(t => data.notifications.some(item => item.id === t.id && !item.isRead)));
      setItems(data.notifications); setUnread(data.unreadCount); setError('');
    } catch { if (version === revision.current) setError('Unable to load notifications.'); }
  };
  useLiveRefresh(load, Boolean(user));
  useEffect(() => {
    seen.current.clear();
    initialized.current = false;
    try { muteRef.current = localStorage.getItem(preference) === 'yes'; } catch { muteRef.current = false; }
    setMuted(muteRef.current);
    setItems([]); setUnread(0); setToasts([]); setOpen(false);
    void load();
    return () => { revision.current++; };
  }, [user?.id]);
  useEffect(() => {
    const receive = (item: Notification) => {
      if (item.recipient !== user?.id) return;
      announce(item);
      void load();
    };
    socket?.on('notification', receive);
    return () => { socket?.off('notification', receive); };
  }, [socket, user?.id]);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!toasts.length || open) { setPaused(false); return; }
    if (paused) return;
    const timer = setTimeout(() => setToasts(current => current.slice(0,-1)), 10000);
    return () => clearTimeout(timer);
  }, [toasts.length, toasts[0]?.id, paused, open]);
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!container.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, []);
  const read = async (item: Notification) => {
    setPaused(false); setOpen(false); setToasts(current => current.filter(n => n.id !== item.id));
    if (!item.isRead) {
      try { await markNotificationAsRead(item.id); await load(); }
      catch { setError('Unable to mark notification as read.'); }
    }
  };

  return <div ref={container} className="relative">
    <button aria-label={`Notifications, ${unread} unread`} aria-expanded={open} aria-controls="notification-menu" onClick={() => setOpen(!open)} className="relative p-2 rounded hover:bg-slate-100">
      <Bell size={18} />
      {unread > 0 && <span className="absolute -top-1 -right-1 min-w-4 px-1 rounded-full bg-orange-700 text-white text-xs">{unread > 99 ? '99+' : unread}</span>}
    </button>
    {open && <section id="notification-menu" aria-label="Recent notifications" className="fixed right-3 top-20 max-h-[75dvh] overflow-y-auto mt-3 w-80 max-w-[90vw] rounded-xl border border-slate-300 bg-white shadow-xl">
      <div className="p-4 border-b border-slate-200 font-semibold">Notifications <span className="text-slate-600">({unread} unread)</span></div>
      <button className="flex w-full items-center gap-2 border-b border-slate-300 p-3 text-sm hover:bg-slate-100"
        onClick={() => {
          muteRef.current = !muted;
          setMuted(!muted);
          setToasts([]);
          try { localStorage.setItem(preference, muted ? 'no' : 'yes'); } catch { /* Session preference still applies. */ }
        }}>
        {muted ? <Bell size={16}/> : <BellOff size={16}/>}
        {muted ? 'Enable notification popups' : 'Mute notification popups'}
      </button>
      {error && <p role="alert" className="p-4 text-red-700">{error}</p>}
      <div className="max-h-80 overflow-y-auto">
        {!items.length && !error && <p className="p-6 text-slate-600">No notifications yet.</p>}
        {items.slice(0, 8).map(item => <Link key={item.id} href={href(item)} onClick={() => void read(item)} className={`block p-4 border-b border-slate-200 hover:bg-slate-100 ${!item.isRead ? 'bg-orange-500/5' : ''}`}>
          <p className="font-semibold text-slate-950">{!item.isRead && <span className="text-orange-800 mr-1">●</span>}{item.title}</p>
          <p className="mt-1 text-slate-600 leading-relaxed">{item.message}</p>
        </Link>)}
      </div>
      <Link href="/notifications" onClick={() => setOpen(false)} className="block p-3 text-center text-orange-800">View all notifications</Link>
    </section>}
    <div role="region" aria-label="New notifications" aria-live="polite" aria-atomic="false"
      hidden={open || muted || !toasts.length} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} className="fixed top-28 right-5 w-80 max-w-[90vw] space-y-3 z-[1000]">
      {toasts.map(item => <div key={item.id} className="relative rounded-xl border border-orange-500/40 bg-white p-4 pr-9 shadow-xl">
        <button aria-label="Dismiss notification" onClick={() => { setPaused(false); setToasts(current => current.filter(n => n.id !== item.id)); }} className="absolute top-3 right-3 text-slate-600"><X size={16} /></button>
        <Link className="block text-sm" href={href(item)} onClick={() => void read(item)}><Bell className="mb-2 text-orange-800" size={17}/><p className="font-semibold text-orange-800">{item.title}</p><p className="mt-1 text-slate-700 leading-relaxed line-clamp-3">{item.message}</p><span className="mt-2 block text-xs text-orange-800">View update →</span></Link>
      </div>)}
    </div>
  </div>;
}
