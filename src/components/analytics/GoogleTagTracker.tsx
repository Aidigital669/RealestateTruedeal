'use client';

import { useEffect } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { pageview, trackEvent } from '@/lib/gtag';

function cleanLabel(raw: string | null | undefined, maxLen = 80): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function resolveElementLabel(el: HTMLElement): string {
  const explicit =
    el.getAttribute('data-ga-label') ||
    el.getAttribute('aria-label') ||
    el.getAttribute('title');
  if (explicit) return cleanLabel(explicit);
  const text = cleanLabel(el.innerText || el.textContent);
  if (text) return text;
  const id = el.getAttribute('id') || el.getAttribute('name');
  if (id) return cleanLabel(id);
  return el.tagName.toLowerCase();
}

function resolveFormLabel(form: HTMLFormElement): string {
  const explicit =
    form.getAttribute('data-ga-form') ||
    form.getAttribute('aria-label') ||
    form.getAttribute('name') ||
    form.getAttribute('id');
  if (explicit) return cleanLabel(explicit);

  const container = form.closest('[role="dialog"], section, main, div');
  const heading = container?.querySelector('h1, h2, h3, h4');
  if (heading?.textContent) return cleanLabel(heading.textContent);

  const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]') as HTMLElement | null;
  if (submitBtn) {
    const btnText = resolveElementLabel(submitBtn);
    if (btnText) return btnText;
  }

  return `form_${window.location.pathname}`;
}

export function GoogleTagTracker() {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // 1. Track SPA page transitions across the entire website
  useEffect(() => {
    if (!pathname) return;
    const qs = searchParams?.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    pageview(url);
  }, [pathname, searchParams]);

  // 2. Global listener for ALL form submissions & ALL button / CTA clicks
  useEffect(() => {
    const handleDocumentClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const interactive = target.closest(
        'button, a[href], [role="button"], input[type="submit"], input[type="button"]'
      ) as HTMLElement | null;
      if (!interactive) return;

      const label = resolveElementLabel(interactive);
      const currentPath = window.location.pathname;
      const href = interactive.tagName === 'A' ? (interactive as HTMLAnchorElement).getAttribute('href') || '' : '';
      const lowerLabel = label.toLowerCase();
      const lowerHref = href.toLowerCase();

      // Classify high-intent contact & real-estate CTA clicks
      if (lowerHref.includes('wa.me') || lowerHref.includes('whatsapp.com') || lowerLabel.includes('whatsapp')) {
        trackEvent({
          action: 'whatsapp_click',
          category: 'engagement',
          label: label || 'WhatsApp',
          params: { page_path: currentPath }
        });
        return;
      }

      if (lowerHref.startsWith('tel:')) {
        trackEvent({
          action: 'phone_call_click',
          category: 'engagement',
          label: label || 'Phone Call',
          params: { page_path: currentPath }
        });
        return;
      }

      if (lowerHref.startsWith('mailto:')) {
        trackEvent({
          action: 'email_click',
          category: 'engagement',
          label: label || 'Email',
          params: { page_path: currentPath }
        });
        return;
      }

      const category =
        interactive.getAttribute('data-ga-category') ||
        (lowerLabel.includes('visit') || lowerLabel.includes('enquir') || lowerLabel.includes('consult')
          ? 'lead_cta'
          : lowerLabel.includes('save') || lowerLabel.includes('shortlist') || lowerLabel.includes('compare') || lowerLabel.includes('share')
            ? 'property_action'
            : lowerLabel.includes('search') || lowerLabel.includes('filter')
              ? 'search_filter'
              : 'ui_button');

      trackEvent({
        action: 'button_click',
        category,
        label,
        params: {
          page_path: currentPath,
          ...(href && !href.startsWith('tel:') && !href.startsWith('mailto:') ? { link_url: href.slice(0, 120) } : {})
        }
      });
    };

    const handleDocumentSubmit = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      if (!form || form.tagName !== 'FORM') return;

      const formLabel = resolveFormLabel(form);
      const currentPath = window.location.pathname;

      trackEvent({
        action: 'form_submit',
        category: 'form',
        label: formLabel,
        params: { page_path: currentPath }
      });
    };

    document.addEventListener('click', handleDocumentClick, { capture: true });
    document.addEventListener('submit', handleDocumentSubmit, { capture: true });

    return () => {
      document.removeEventListener('click', handleDocumentClick, { capture: true });
      document.removeEventListener('submit', handleDocumentSubmit, { capture: true });
    };
  }, []);

  return null;
}
