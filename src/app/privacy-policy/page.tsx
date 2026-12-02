import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck, Lock, FileText, ArrowLeft } from 'lucide-react';
import { PublicHeader } from '@/components/public/PublicHeader';
import { PublicFooter } from '@/components/public/PublicFooter';
import { SellOrRentContactBanner } from '@/components/public/SellOrRentContactBanner';

export const metadata: Metadata = {
  title: 'Privacy Policy | TrueDeal Real Estate',
  description:
    'Read the TrueDeal Real Estate Privacy Policy detailing how we collect, use, and safeguard corporate and personal client data.',
  alternates: {
    canonical: '/privacy-policy'
  }
};

const COLLECTED_INFO_ITEMS = [
  'information you provide by filling in forms on our website and information given in hard copy form or by any other means providing: your name; date of birth; address; interests; marketing preferences; when appropriate your credit information; and any other personal information relevant to the services we provide. This information may be provided when you are registering interest, transacting with us, subscribing to our services or for newsletters or requesting information;',
  'correspondence or other contacts you may have with us;',
  'details of transactions you carry out through our website, and any communications by telephone, in person or by any other means relating to those transactions. This may include recording certain telephone conversations, for example relating to live bidding;',
  'details of your visits to our website including, but not limited to, traffic data, web logs or other communication data and the resources you access.'
];

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col text-zinc-900">
      <PublicHeader />

      <main className="flex-1 py-10 sm:py-14 lg:py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-6">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-600 hover:text-amber-700 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </Link>
          </div>

          <article className="bg-white rounded-2xl sm:rounded-3xl border border-zinc-200/90 shadow-sm overflow-hidden">
            {/* Header Banner */}
            <div className="bg-zinc-950 text-white px-6 sm:px-10 py-8 sm:py-10 border-b border-zinc-800">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-[11px] font-semibold uppercase tracking-wider mb-4">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Client Data Protection &amp; Compliance</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white">
                Privacy Policy
              </h1>
              <p className="mt-2 text-sm text-zinc-400">
                TRUEDEAL Real Estate — Standards for Data Integrity, Security &amp; Client Confidentiality
              </p>
            </div>

            {/* Policy Body */}
            <div className="p-6 sm:p-10 space-y-8 text-zinc-700 leading-relaxed text-sm sm:text-base">
              <section className="space-y-4">
                <p>
                  TRUEDEAL consider the privacy and protection of our clients&apos; data, both corporate and personal, to be of the utmost importance and we take robust measures across our business to protect the security and integrity of all such information.
                </p>
                <p>
                  However, the law requires us to take particular steps in relation to the processing and protection of personal data. To ensure that you feel confident about providing us with your personal information when communicating with us and using our services, we outline below our practices in relation to the collection and use of personal data. This policy (together with our terms of use and any other documents referred to on it) sets out the basis on which we will collect, use and process personal data. Please read this Privacy Policy carefully to ensure you understand how we handle your personal data; please also check this page from time to time as the Policy may be updated.
                </p>
              </section>

              <hr className="border-zinc-200" />

              <section className="space-y-4">
                <div className="flex items-center gap-2.5 text-zinc-950">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-700 shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase text-zinc-950">
                    Information We May Collect From You
                  </h2>
                </div>

                <p className="font-medium text-zinc-800">
                  We may collect and process the following information about you:
                </p>

                <ul className="space-y-3 pl-1">
                  {COLLECTED_INFO_ITEMS.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 bg-zinc-50 border border-zinc-200/80 rounded-xl p-4"
                    >
                      <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-1" />
                      <span className="text-zinc-700 text-sm sm:text-[15px] leading-relaxed">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </article>

          <SellOrRentContactBanner />
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
