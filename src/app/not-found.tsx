import Link from 'next/link';
import { PublicHeader } from '@/components/public/PublicHeader';
import { PublicFooter } from '@/components/public/PublicFooter';

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 text-zinc-900">
      <PublicHeader />
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <span className="text-xs font-bold uppercase tracking-widest text-amber-700">404 — Page Not Found</span>
        <h1 className="mt-3 text-3xl sm:text-4xl font-black text-zinc-950">
          This property or page could not be found
        </h1>
        <p className="mt-3 max-w-md text-sm text-zinc-600">
          The listing may have been sold, leased, or moved. Explore our verified residential and commercial inventory below.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/"
            className="px-5 py-2.5 rounded-xl bg-zinc-900 text-white text-sm font-bold hover:bg-zinc-800 transition"
          >
            Back to Home
          </Link>
          <Link
            href="/properties"
            className="px-5 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 text-sm font-bold hover:bg-zinc-100 transition"
          >
            Browse All Properties
          </Link>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
