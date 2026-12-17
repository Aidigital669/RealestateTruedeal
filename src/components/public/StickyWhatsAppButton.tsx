'use client';

import React from 'react';
import { usePathname } from 'next/navigation';

const WHATSAPP_NUMBER = '919373020701';
const DEFAULT_MESSAGE = encodeURIComponent(
  'Hello TrueDeal Realty, I am interested in your properties and would like more details.'
);

export function StickyWhatsAppButton() {
  const pathname = usePathname();

  // Hide on internal CRM and Admin dashboards
  if (pathname?.startsWith('/crm') || pathname?.startsWith('/admin')) {
    return null;
  }

  const handleClick = () => {
    try {
      if (typeof window !== 'undefined' && typeof (window as any).gtag === 'function') {
        (window as any).gtag('event', 'whatsapp_click', {
          event_category: 'engagement',
          event_label: pathname || '/'
        });
      }
    } catch {
      // ignore analytics errors
    }
  };

  return (
    <a
      href={`https://wa.me/${WHATSAPP_NUMBER}?text=${DEFAULT_MESSAGE}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      aria-label="Chat with TrueDeal on WhatsApp"
      title="Chat on WhatsApp (+91 93730 20701)"
      className="fixed left-4 bottom-5 sm:left-6 sm:bottom-6 z-40 group flex items-center justify-center w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#25D366] hover:bg-[#1ebe5d] text-white shadow-lg shadow-emerald-950/25 transition-transform duration-200 hover:scale-105 active:scale-95"
    >
      <span className="absolute inset-0 rounded-full bg-[#25D366] animate-ping opacity-20 pointer-events-none" />
      <svg
        viewBox="0 0 32 32"
        className="w-7 h-7 fill-current relative z-10"
        aria-hidden="true"
      >
        <path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16.004c0 2.349.615 4.642 1.784 6.663L2.667 29.333l6.83-1.791a13.28 13.28 0 0 0 6.507 1.693h.005c7.362 0 13.324-5.973 13.324-13.331 0-3.562-1.387-6.912-3.904-9.431a13.255 13.255 0 0 0-9.425-3.806Zm7.775 18.899c-.328.922-1.908 1.762-2.648 1.87-.675.1-1.529.142-2.467-.156-.569-.181-1.298-.423-2.231-.826-3.927-1.695-6.491-5.647-6.688-5.91-.196-.263-1.595-2.123-1.595-4.05 0-1.926 1.008-2.874 1.366-3.266.357-.392.78-.49 1.04-.49.26 0 .52.002.747.014.24.012.561-.091.878.669.325.783 1.106 2.699 1.204 2.895.098.196.163.425.033.686-.13.262-.195.425-.39.654-.195.229-.411.512-.586.687-.195.195-.399.407-.171.799.228.392 1.013 1.671 2.176 2.707 1.495 1.333 2.755 1.746 3.146 1.942.391.196.619.163.847-.098.228-.262.976-1.14 1.236-1.531.26-.392.52-.327.878-.196.358.13 2.275 1.073 2.665 1.269.391.196.651.294.749.457.097.164.097.947-.231 1.869Z" />
      </svg>
    </a>
  );
}
