// Google Analytics (gtag.js) utility functions

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || 'G-VXHM9WXKHR';

function callGtag(...args: any[]) {
  if (typeof window === 'undefined') return;
  const w = window as any;
  if (typeof w.gtag === 'function') {
    w.gtag(...args);
    return;
  }
  // Queue into dataLayer even if gtag.js is still downloading
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push(arguments);
}

// Log page views (for SPA client-side transitions)
export const pageview = (url: string) => {
  callGtag('config', GA_MEASUREMENT_ID, {
    page_path: url,
  });
};

// Log custom GA4 events (e.g. lead form, phone call, enquiry, button click)
export const trackEvent = ({
  action,
  category,
  label,
  value,
  params,
}: {
  action: string;
  category?: string;
  label?: string;
  value?: number;
  params?: Record<string, any>;
}) => {
  callGtag('event', action, {
    ...(category ? { event_category: category } : {}),
    ...(label ? { event_label: label } : {}),
    ...(value !== undefined ? { value } : {}),
    ...params,
  });
};
