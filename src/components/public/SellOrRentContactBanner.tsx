'use client';

import React, { useState } from 'react';
import { Phone, ArrowRight, Building2 } from 'lucide-react';
import { SellerLeadCaptureModal } from '@/components/public/SellerLeadCaptureModal';

export function SellOrRentContactBanner() {
  const [modalOpen, setModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const handleToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  return (
    <>
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 bg-zinc-950 text-white text-xs font-medium px-4 py-3 rounded-xl shadow-2xl border border-amber-500/30">
          {toastMessage}
        </div>
      )}

      <section className="mt-10 rounded-2xl bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950 text-white p-6 sm:p-8 lg:p-10 border border-zinc-800 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              <Building2 className="w-3.5 h-3.5" />
              <span>TrueDeal Real Estate Advisory</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Looking To Sell Or Rent Your Property?
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Connect with our advisory desk for confidential property valuation, verified buyer matchmaking, and institutional leasing support.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 bg-[#b9974f] hover:bg-[#a4823d] text-zinc-950 font-bold text-sm px-6 py-3 rounded-xl shadow-md transition cursor-pointer"
            >
              <span>Contact</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <a
              href="tel:+919373020701"
              className="inline-flex items-center gap-2 bg-white/10 hover:bg-white/15 text-white border border-white/15 font-semibold text-sm px-5 py-3 rounded-xl transition"
            >
              <Phone className="w-4 h-4 text-amber-400" />
              <span>+91 93730 20701</span>
            </a>
          </div>
        </div>
      </section>

      <SellerLeadCaptureModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSuccessToast={handleToast}
      />
    </>
  );
}
