'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/hooks/useAuth';
import { PasswordInput } from '@/components/ui/PasswordInput';
import { Button } from '@/components/ui/Button';
import { AlertCircle, Lock, Mail, User as UserIcon, Check, X, ShieldCheck } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const { register, isAuthenticated, isLoading: isAuthLoading } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAuthLoading && isAuthenticated) {
      router.push('/dashboard');
    }
  }, [isAuthenticated, isAuthLoading, router]);

  const [invitation, setCode] = useState('');
  const minPassword = invitation ? 15 : 8;
  // Password rules validation
  const rules = [
    { label: 'Up to 72 bytes', valid: new TextEncoder().encode(password).length <= 72 },
    { label: `At least ${minPassword} characters`, valid: Array.from(password).length >= minPassword },
    { label: 'One uppercase letter (A-Z)', valid: /[A-Z]/.test(password) },
    { label: 'One lowercase letter (a-z)', valid: /[a-z]/.test(password) },
    { label: 'One numeric digit (0-9)', valid: /[0-9]/.test(password) },
    { label: 'One special character (!@#$%^&*)', valid: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password) },
  ];

  const isPasswordValid = rules.every((r) => r.valid);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError(null);
    setFieldErrors({});

    if (!name.trim() || !email.trim() || !password) {
      setError('Please fill in all required fields.');
      return;
    }

    if (!isPasswordValid) {
      setError('Please meet all password security requirements before proceeding.');
      return;
    }

    setIsSubmitting(true);
    try {
      await register({ name, email, password, invitation: invitation.trim() || undefined });
      router.push('/dashboard');
    } catch (err: any) {
      if (err.response?.data?.errors) {
        setFieldErrors(err.response.data.errors);
      }
      setError(
        err.response?.data?.message ||
          err.message ||
          'Failed to create account. Please check your inputs.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-950 mb-1 flex items-center gap-2">
          <ShieldCheck className="text-orange-800" size={24} /> Create Account
        </h1>
        <p className="text-slate-600 text-sm">
          Register a secure account to coordinate disaster response and access shelter resources.
        </p>
      </div>

      {error && (
        <div role="alert" className="mb-6 p-3.5 rounded-xl bg-red-100/60 border border-red-300 text-red-700 text-xs flex items-start gap-2.5">
          <AlertCircle size={18} className="flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <form method="post" onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="name" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
            Full Name
          </label>
          <div className="relative">
            <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
            <input
              id="name" name="name" autoComplete="name" minLength={2} maxLength={100} disabled={isSubmitting}
              type="text"
              required
              value={name}
              onChange={(e) => { setName(e.target.value); setError(null); setFieldErrors(previous => ({ ...previous, name: [] })); }}
              placeholder="John Doe"
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-950 placeholder-slate-600 focus:outline-none focus:border-orange-500 text-sm transition-all"
            />
          </div>
          {fieldErrors.name && (
            <p className="text-xs text-red-700 mt-1">{fieldErrors.name[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
            Email Address
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-600" size={18} />
            <input
              id="email" maxLength={254} name="email" autoComplete="email" disabled={isSubmitting}
              type="email"
              required
              value={email}
              onChange={(e) => { setEmail(e.target.value); setError(null); setFieldErrors(previous => ({ ...previous, email: [] })); }}
              placeholder="name@example.com"
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-950 placeholder-slate-600 focus:outline-none focus:border-orange-500 text-sm transition-all"
            />
          </div>
          {fieldErrors.email && (
            <p className="text-xs text-red-700 mt-1">{fieldErrors.email[0]}</p>
          )}
        </div>

        <div>
          <label htmlFor="password" className="block text-xs font-semibold uppercase tracking-wider text-slate-700 mb-1.5">
            Strong Password
          </label>
          <PasswordInput id="password" minLength={minPassword} maxLength={72} name="password" required autoComplete="new-password" disabled={isSubmitting} value={password} onChange={e => { setPassword(e.target.value); setError(null); setFieldErrors(previous => ({ ...previous, password: [] })); }} placeholder="Enter your password" />
          {fieldErrors.password && (
            <p className="text-xs text-red-700 mt-1">{fieldErrors.password[0]}</p>
          )}

          {/* Password Security Rules Checklist */}
          {(
            <div className="mt-3 p-3 bg-white/90 rounded-xl border border-slate-200 space-y-1.5">
              <p className="text-xs font-semibold text-slate-600">Password Requirements:</p>
              {rules.map((rule, idx) => (
                <div key={idx} className="flex items-center gap-2 text-xs">
                  {rule.valid ? (
                    <Check size={14} className="text-emerald-700" />
                  ) : (
                    <X size={14} className="text-slate-600" />
                  )}
                  <span className={rule.valid ? 'text-emerald-700 font-medium' : 'text-slate-600'}>
                    <span className="sr-only">{rule.valid ? 'Met: ' : 'Not met: '}</span>{rule.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <details open={invitation.length > 0 || Boolean(error)} className="text-sm text-slate-800">
          <summary className="cursor-pointer font-semibold">Agency registration code</summary>
          <label className="block mt-2">
            For agency registrations, use the code sent to your verified email address.
            <input className="mt-2 w-full border border-slate-400 rounded-lg p-3" autoComplete="one-time-code"
              autoCapitalize="none" spellCheck={false} maxLength={32} value={invitation} onChange={e => setCode(e.target.value)} />
          </label>
        </details>
        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={!isPasswordValid || isSubmitting}
          loading={isSubmitting}
          className="w-full mt-4 bg-orange-700 hover:bg-orange-800 disabled:opacity-50"
        >
          Register Secure Account
        </Button>
      </form>

      <div className="mt-8 pt-6 border-t border-slate-300/60 text-center">
        <p className="text-sm text-slate-600">
          Already registered?{' '}
          <Link href="/login" className="text-orange-800 font-medium hover:text-orange-800 underline underline-offset-4">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
