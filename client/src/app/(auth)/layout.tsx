import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Sign In',
};

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Link href="/emergency" className="block bg-orange-700 text-center text-xs py-2 underline underline-offset-2">Find local emergency numbers</Link>
      <header className="flex items-center gap-3 p-6">
        <img src="/favicon.svg" width={32} height={32} alt=""/>
        <span className="text-slate-950 font-bold text-xl tracking-tight">DRECS</span>
      </header>

      {/* Centered auth content */}
      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">{children}</div>
      </main>

      <footer className="text-center text-slate-600 text-xs px-12 pb-6">
        Disaster Response &amp; Emergency Coordination System
      </footer>
    </div>
  );
}
