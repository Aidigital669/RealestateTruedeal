import React from 'react';
import type { Metadata } from 'next';
import { Lock, FileText, ShieldCheck } from 'lucide-react';
import { LegalDocumentShell } from '@/components/public/LegalDocumentShell';

export const metadata: Metadata = {
  title: 'Privacy Policy | TrueDeal Real Estate',
  description:
    'Read the TrueDeal Real Estate Privacy Policy detailing how we collect, use, and safeguard corporate and personal client data.',
  alternates: {
    canonical: '/privacy-policy'
  }
};

const COLLECTED_INFO_ITEMS = [
  {
    label: 'Forms & Personal Details',
    text: 'information you provide by filling in forms on our website and information given in hard copy form or by any other means providing: your name; date of birth; address; interests; marketing preferences; when appropriate your credit information; and any other personal information relevant to the services we provide. This information may be provided when you are registering interest, transacting with us, subscribing to our services or for newsletters or requesting information;'
  },
  {
    label: 'Correspondence Records',
    text: 'correspondence or other contacts you may have with us;'
  },
  {
    label: 'Transactions & Communications',
    text: 'details of transactions you carry out through our website, and any communications by telephone, in person or by any other means relating to those transactions. This may include recording certain telephone conversations, for example relating to live bidding;'
  },
  {
    label: 'Website Visits & Usage Data',
    text: 'details of your visits to our website including, but not limited to, traffic data, web logs or other communication data and the resources you access.'
  }
];

const SECTION_LINKS = [
  { id: 'commitment', label: 'Our Commitment to Privacy' },
  { id: 'information-collected', label: 'Information We May Collect From You' }
];

export default function PrivacyPolicyPage() {
  return (
    <LegalDocumentShell
      title="Privacy Policy"
      subtitle="TRUEDEAL Real Estate — Standards for Data Integrity, Security & Client Confidentiality"
      badgeText="Client Data Protection & Compliance"
      badgeIcon="privacy"
      activePath="/privacy-policy"
      sectionLinks={SECTION_LINKS}
    >
      <section id="commitment" className="scroll-mt-8 space-y-4">
        <div className="flex items-center gap-2.5 text-zinc-950">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-700 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight text-zinc-950">
            Our Commitment to Client Privacy
          </h2>
        </div>

        <div className="space-y-4 text-zinc-700 leading-relaxed">
          <p>
            TRUEDEAL consider the privacy and protection of our clients&apos; data, both corporate and personal, to be of the utmost importance and we take robust measures across our business to protect the security and integrity of all such information.
          </p>
          <p>
            However, the law requires us to take particular steps in relation to the processing and protection of personal data. To ensure that you feel confident about providing us with your personal information when communicating with us and using our services, we outline below our practices in relation to the collection and use of personal data. This policy (together with our terms of use and any other documents referred to on it) sets out the basis on which we will collect, use and process personal data. Please read this Privacy Policy carefully to ensure you understand how we handle your personal data; please also check this page from time to time as the Policy may be updated.
          </p>
        </div>
      </section>

      <hr className="border-zinc-200" />

      <section id="information-collected" className="scroll-mt-8 space-y-5">
        <div className="flex items-center gap-2.5 text-zinc-950">
          <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-700 shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <h2 className="text-base sm:text-lg font-bold tracking-tight uppercase text-zinc-950">
            Information We May Collect From You
          </h2>
        </div>

        <p className="font-semibold text-zinc-800">
          We may collect and process the following information about you:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {COLLECTED_INFO_ITEMS.map((item) => (
            <div
              key={item.label}
              className="flex flex-col gap-2 bg-zinc-50 border border-zinc-200/80 rounded-xl p-4 sm:p-5"
            >
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>{item.label}</span>
              </div>
              <p className="text-zinc-700 text-sm leading-relaxed">
                {item.text}
              </p>
            </div>
          ))}
        </div>
      </section>
    </LegalDocumentShell>
  );
}
