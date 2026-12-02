'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const validEmails = ['admin@anvrealty.com', 'rajesh.sharma@anvrealty.com', 'admin'];
    const validPasswords = ['admin123', 'admin', 'anvrealty2026'];

    // Sales Executive accounts
    const salesExecs = [
      {
        email: 'jennifer@anvrealty.com',
        aliasEmail: 'jennifer',
        name: 'Jennifer',
        initials: 'J',
        title: 'Senior Sales Executive'
      },
      {
        email: 'muskan@anvrealty.com',
        aliasEmail: 'muskan',
        name: 'Muskan',
        initials: 'M',
        title: 'Luxury Sales Executive'
      }
    ];

    setTimeout(() => {
      const cleanEmail = email.trim().toLowerCase();
      const cleanPass = password.trim();

      const matchedSales = salesExecs.find(
        (s) =>
          s.email === cleanEmail ||
          s.aliasEmail === cleanEmail ||
          (cleanEmail === 'jennifer.desai@anvrealty.com' && s.email === 'jennifer@anvrealty.com') ||
          (cleanEmail === 'rohit.sharma@anvrealty.com' && s.email === 'jennifer@anvrealty.com') ||
          (cleanEmail === 'muskan.kapoor@anvrealty.com' && s.email === 'muskan@anvrealty.com') ||
          (cleanEmail === 'priya.patil@anvrealty.com' && s.email === 'muskan@anvrealty.com')
      );
      if (matchedSales && (cleanPass === 'sales123' || cleanPass === 'crm123' || validPasswords.includes(cleanPass))) {
        localStorage.setItem('anv_crm_auth', 'true');
        localStorage.setItem('anv_crm_user', matchedSales.name);
        localStorage.setItem('anv_crm_email', matchedSales.email);
        localStorage.setItem('anv_crm_initials', matchedSales.initials);
        localStorage.setItem('anv_crm_title', matchedSales.title);
        localStorage.setItem('anv_crm_role', 'Sales Executive');
        router.push('/crm');
        return;
      }

      if (
        validEmails.includes(cleanEmail) &&
        validPasswords.includes(cleanPass)
      ) {
        // Set admin session in localStorage and cookie
        localStorage.setItem('anv_admin_logged_in', 'true');
        document.cookie = 'anv_admin_auth=true; path=/; max-age=86400';
        router.push('/admin');
      } else {
        setLoading(false);
        setError('Invalid credentials. Please enter authorized admin email or sales executive credentials.');
      }
    }, 400);
  };

  return (
    <div className="min-h-screen bg-[#fafafb] flex flex-col justify-center items-center p-4 antialiased">
      {/* Container */}
      <div className="w-full max-w-md">
        {/* Brand Card Header */}
        <div className="text-center mb-6">
          {/* ANV Real Logo */}
          <Link href="/" className="inline-block group mb-3">
            <div className="bg-white rounded-2xl inline-flex items-center justify-center px-3 py-1.5 mx-auto shadow-md border border-zinc-200 group-hover:scale-105 transition-transform">
              <Image
                src="/Logoo.png"
                alt="TrueDeal Real Estate"
                width={130}
                height={41}
                className="h-7 sm:h-8 w-auto object-contain"
                unoptimized
                priority
              />
            </div>
          </Link>
          <div className="flex items-center justify-center gap-1.5 mb-1">
            <h1 className="font-bold text-xl text-zinc-900 tracking-tight">
              Anv Reealty
            </h1>
            <div className="w-4 h-4 rounded-full bg-amber-700/80 text-white flex items-center justify-center text-[10px]">
              ✓
            </div>
          </div>
          <p className="text-xs text-zinc-500 font-medium">
            Website Admin Panel & CMS Portal
          </p>
        </div>

        {/* Login Box */}
        <div className="bg-white border border-zinc-200/90 rounded-2xl p-6 sm:p-8 shadow-sm">

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                Admin Email Address
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@anvrealty.com"
                  className="w-full pl-9 pr-3 py-2.5 bg-zinc-50/50 border border-zinc-200 rounded-xl text-xs text-zinc-900 focus:outline-hidden focus:ring-1 focus:ring-zinc-400 focus:bg-white transition"
                />
                <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-medium text-zinc-700">
                  Password
                </label>
                <span className="text-[11px] text-zinc-400">
                  Rajesh Sharma (Super Admin)
                </span>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-10 py-2.5 bg-zinc-50/50 border border-zinc-200 rounded-xl text-xs text-zinc-900 focus:outline-hidden focus:ring-1 focus:ring-zinc-400 focus:bg-white transition"
                />
                <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 p-0.5"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-black hover:bg-zinc-800 text-white text-xs font-semibold rounded-xl shadow-xs transition flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {loading ? (
                <span>Signing in...</span>
              ) : (
                <>
                  <span>Sign In to Admin Panel</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>
        </div>

        {/* Navigation Footnotes */}
        <div className="flex items-center justify-between mt-5 px-1 text-xs text-zinc-500">
          <Link
            href="/"
            className="hover:text-zinc-800 transition"
          >
            ← Public Website
          </Link>
          <Link
            href="/crm"
            className="text-amber-800 font-semibold hover:underline"
          >
            Sales Executive CRM →
          </Link>
        </div>
      </div>
    </div>
  );
}
