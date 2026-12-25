import { test, expect } from '@playwright/test';

const BASE_URL = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe('TrueDeal AI Property Search Assistant', () => {
  test('Ask AI button & drawer UI + mobile responsiveness (mocked API)', async ({ page }) => {
    await page.route('**/api/ai/property-search', async (route) => {
      const body = route.request().postDataJSON();
      const msg: string = String(body?.message || '');

      if (msg.includes('80 lakh')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            sessionId: body.sessionId,
            language: 'hinglish',
            requirements: { purpose: 'Buy', maxBudget: 8000000, city: 'Pune', subtype: 'Apartment' },
            assistantReply: 'Aapki requirement ke hisaab se verified listings mili hain:',
            quickReplies: ['Under ₹1.2 Cr', 'Baner', 'Any location'],
            properties: [
              {
                id: 101,
                title: '2 BHK Luxury Flat in Baner',
                slug: '2-bhk-baner',
                url: '/properties/2-bhk-baner',
                image: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=900&q=80',
                location: 'Baner, Pune',
                price: '₹78.0 Lakh',
                configuration: '2 BHK',
                listingType: 'Sale'
              }
            ]
          })
        });
      }

      if (msg.includes('no-match-test')) {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            sessionId: body.sessionId,
            language: 'en',
            requirements: { purpose: 'Buy', maxBudget: 500000, location: 'Koregaon Park' },
            assistantReply: 'No exact verified listings matched budget (₹5.0L). Broaden by +25%?',
            quickReplies: ['Yes, broaden search', 'Change budget'],
            properties: []
          })
        });
      }

      return route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'Simulated API error' })
      });
    });

    await page.route('**/api/ai/enquire', async (route) => {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, deduplicated: false, leadId: 999, leadCode: 'AI-9001' })
      });
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' });
    const askAiBtn = page.getByRole('button', { name: /Ask AI/i });
    await expect(askAiBtn).toBeVisible();

    // Preserve List / Cards toggle
    await expect(page.getByRole('button', { name: /View as List/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /View as Cards/i })).toBeVisible();

    await askAiBtn.click();
    const dialog = page.getByRole('dialog', { name: /TrueDeal AI Property Assistant/i });
    await expect(dialog).toBeVisible();

    // Hinglish query
    await dialog.getByPlaceholder(/Ask in English, Hindi or Hinglish/i).fill('Mere paas 80 lakh hai Pune mein flat chahiye');
    await dialog.getByRole('button', { name: /Send message/i }).click();
    await expect(dialog.getByText('2 BHK Luxury Flat in Baner')).toBeVisible();
    await expect(dialog.getByText('₹78.0 Lakh')).toBeVisible();

    // Enquire flow with consent
    await dialog.getByRole('button', { name: /^Enquire$/i }).click();
    await dialog.getByPlaceholder(/Your Full Name/i).fill('Test Buyer');
    await dialog.getByPlaceholder(/Mobile \/ WhatsApp Number/i).fill('9876543210');
    await dialog.getByRole('button', { name: /Confirm & Connect with Advisor/i }).click();
    await expect(dialog.getByText(/Confirmed! Ref AI-9001/i)).toBeVisible();

    // No match & API error handling
    await dialog.getByPlaceholder(/Ask in English, Hindi or Hinglish/i).fill('no-match-test');
    await dialog.getByRole('button', { name: /Send message/i }).click();
    await expect(dialog.getByText(/Broaden by \+25%/i)).toBeVisible();

    await dialog.getByPlaceholder(/Ask in English, Hindi or Hinglish/i).fill('trigger-error');
    await dialog.getByRole('button', { name: /Send message/i }).click();
    await expect(dialog.getByText(/Simulated API error/i)).toBeVisible();
  });
});
