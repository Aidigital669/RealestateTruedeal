// Google Tag Manager & GA4 (dataLayer + gtag) utility functions

export const GTM_ID = 'GTM-KPGR7QT3';

function pushDataLayer(payload: Record<string, any>) {
  if (typeof window === 'undefined') return;
  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push(payload);
}

// Log page views (for SPA client-side transitions)
export const pageview = (url: string) => {
  pushDataLayer({
    event: 'page_view',
    page_path: url,
  });
};

// Log custom events (e.g. lead form, phone call, enquiry, button click) to GTM dataLayer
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
  const payload = {
    event: action,
    ...(category ? { event_category: category } : {}),
    ...(label ? { event_label: label } : {}),
    ...(value !== undefined ? { value } : {}),
    ...params,
  };
  pushDataLayer(payload);
};
