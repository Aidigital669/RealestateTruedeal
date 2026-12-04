import React from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  ShieldCheck,
  Phone,
  Mail,
  MapPin,
  FileText,
  Cookie,
  ChevronRight
} from 'lucide-react';
import { PublicHeader } from '@/components/public/PublicHeader';
import { PublicFooter } from '@/components/public/PublicFooter';
import { SellOrRentContactBanner } from '@/components/public/SellOrRentContactBanner';

export interface LegalSectionLink {
  id: string;
  label: string;
}

interface LegalDocumentShellProps {
  title: string;
  subtitle: string;
  badgeText: string;
  badgeIcon: 'privacy' | 'cookie';
  activePath: '/privacy-policy' | '/cookie-policy';
  sectionLinks: LegalSectionLink[];
  children: React.ReactNode;
}

export function LegalDocumentShell({
  title,
  subtitle,
  badgeText,
  badgeIcon,
  activePath,
  sectionLinks,
  children
}: LegalDocumentShellProps) {
  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col text-zinc-900">
      <PublicHeader />

      {/* Full-Width Executive Hero Strip */}
      <section className="w-full bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 text-white border-b border-zinc-800">
        <div className="w-full px-4 sm:px-8 lg:px-12 py-8 sm:py-11">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300 hover:text-amber-400 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>

            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[11px] font-semibold uppercase tracking-wider">
              {badgeIcon === 'cookie' ? (
                <Cookie className="w-3.5 h-3.5" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span>{badgeText}</span>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white">
                {title}
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-zinc-400 max-w-3xl leading-relaxed">
                {subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
              <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-zinc-200 font-semibold">
                TRUEDEAL Real Estate
              </span>
              <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold">
                Verified Client Governance
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Full-Width 100% Main Content Grid */}
      <main className="flex-1 w-full px-4 sm:px-8 lg:px-12 py-8 sm:py-10 lg:py-12">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary Document Body */}
          <article className="lg:col-span-9 bg-white rounded-2xl border border-zinc-200/90 shadow-sm p-6 sm:p-8 lg:p-10 space-y-8 text-zinc-700 leading-relaxed text-sm sm:text-[15px]">
            {children}
          </article>

          {/* Sticky Advisory & Navigation Sidebar */}
          <aside className="lg:col-span-3 space-y-5 lg:sticky lg:top-6">
            {sectionLinks.length > 0 && (
              <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-sm p-5 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  On This Page
                </h2>
                <nav className="space-y-1.5">
                  {sectionLinks.map((sec) => (
                    <a
                      key={sec.id}
                      href={`#${sec.id}`}
                      className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-zinc-700 hover:text-amber-800 hover:bg-amber-50/70 transition"
                    >
                      <span className="truncate">{sec.label}</span>
                      <ChevronRight className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    </a>
                  ))}
                </nav>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-zinc-200/90 shadow-sm p-5 space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Legal &amp; Governance
              </h2>
              <div className="space-y-1.5">
                <Link
                  href="/privacy-policy"
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    activePath === '/privacy-policy'
                      ? 'bg-zinc-950 text-amber-400'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span>Privacy Policy</span>
                </Link>
                <Link
                  href="/cookie-policy"
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                    activePath === '/cookie-policy'
                      ? 'bg-zinc-950 text-amber-400'
                      : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <Cookie className="w-3.5 h-3.5 shrink-0" />
                  <span>Cookie Policy</span>
                </Link>
              </div>
            </div>

            <div className="bg-zinc-950 text-zinc-200 rounded-2xl border border-zinc-800 p-5 space-y-3 shadow-sm">
              <h2 className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Advisory Compliance Desk
              </h2>
              <div className="space-y-2.5 text-xs text-zinc-300">
                <div className="flex items-start gap-2">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>East Wing, M.G. Road, Camp, Pune 411001, Maharashtra</span>
                </div>
                <a
                  href="tel:+919373020701"
                  className="flex items-center gap-2 hover:text-amber-400 transition font-semibold"
                >
                  <Phone className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>+91 93730 20701</span>
                </a>
                <a
                  href="mailto:leads@anvrealty.com"
                  className="flex items-center gap-2 hover:text-amber-400 transition font-semibold"
                >
                  <Mail className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>leads@anvrealty.com</span>
                </a>
              </div>
            </div>
          </aside>
        </div>

        <SellOrRentContactBanner />
      </main>

      <PublicFooter />
    </div>
  );
}
