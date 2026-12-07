'use client';

import { Suspense } from 'react';
import dynamic from 'next/dynamic';
import { GoogleTagTracker } from '@/components/analytics/GoogleTagTracker';

const FloatingCompareBar = dynamic(
  () => import('@/components/public/FloatingCompareBar').then((m) => m.FloatingCompareBar),
  { ssr: false }
);

const TimedEnquiryModal = dynamic(
  () => import('@/components/public/TimedEnquiryModal').then((m) => m.TimedEnquiryModal),
  { ssr: false }
);

const FeaturedAdsBar = dynamic(
  () => import('@/components/public/FeaturedAdsBar').then((m) => m.FeaturedAdsBar),
  { ssr: false }
);

export function ClientLayoutWidgets() {
  return (
    <>
      <Suspense fallback={null}>
        <GoogleTagTracker />
      </Suspense>
      <FloatingCompareBar />
      <TimedEnquiryModal />
      <FeaturedAdsBar />
    </>
  );
}
