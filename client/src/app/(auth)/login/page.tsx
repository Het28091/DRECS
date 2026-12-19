'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { AlertCircle, Lock, Mail } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, isAuthLoading, router]);

  const [otp, setCode] = useState('');
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);

    if (!email.trim() || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email, password, otp: otp.trim() || undefined });
      router.push('/dashboard');
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          err.message ||
          'Failed to sign in. Please check your credentials.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-950 mb-1.5">Sign In</h1>
        <p className="text-slate-600 text-sm">
          Access the DRECS disaster response coordination platform.
        </p>
      </div>

      {error && (
        <div role="alert" className="mb-6 p-3.5 rounded-xl bg-red-100/30 border border-red-300/60 text-red-700 text-sm flex items-start gap-2.5">
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form method="post" onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
            Email Address
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
            <input
              id="email" maxLength={254} name="email" autoComplete="email" disabled={isSubmitting}
              type="email"
              required
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null);  }}
              placeholder="name@example.com"
              className="w-full pl-10 pr-4 py-2.5 bg-white/80 border border-slate-300 rounded-xl text-slate-950 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500 text-sm transition-all"
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-2">
            Password
          </label>
          <PasswordInput id="password" maxLength={72} name="password" required autoComplete="current-password" disabled={isSubmitting} value={password} onChange={e => { setPassword(e.target.value); setError(null);  }} placeholder="Enter your password" />
        </div>

        <details open={otp.length > 0 || Boolean(error)} className="text-sm text-slate-800">
          <summary className="cursor-pointer font-semibold">Authenticator code</summary>
          <label className="block mt-2">
            Enter your six-digit code if enrolled.
            <input className="mt-2 w-full border border-slate-400 rounded-lg p-3" autoComplete="one-time-code"
              inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={otp} onChange={e => setCode(e.target.value)} />
          </label>
        </details>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          loading={isSubmitting}
          className="w-full mt-2"
        >
          Sign In
        </Button>
      </form>

      <div className="mt-8 pt-6 border-t border-slate-300/60 text-center">
        <p className="text-sm text-slate-600">
          Don't have an account?{' '}
          <Link href="/register" className="text-orange-800 font-medium hover:text-orange-800 underline underline-offset-4">
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
}
