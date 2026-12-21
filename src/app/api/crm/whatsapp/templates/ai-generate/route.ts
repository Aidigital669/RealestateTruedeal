import { NextRequest, NextResponse } from 'next/server';
import { isAuthorizedCrmRequest } from '@/lib/crm-api-auth';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    if (!isAuthorizedCrmRequest(req, body)) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const goal = String(body.prompt || body.goal || 'New residential property launch in Pune').trim();
    const category = String(body.category || 'MARKETING').toUpperCase();
    const geminiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (geminiKey) {
      try {
        const promptText = `Generate a compliant Meta WhatsApp Business ${category} template for TrueDeal Realty (Pune real estate).
Goal: ${goal}
Rules:
- Use {{1}} for Customer Name, {{2}} for Project/Property Name, {{3}} for Location, {{4}} for Price/Budget.
- Keep it concise, professional, no spammy all-caps.
- Return ONLY JSON: {"name":"snake_case_name","headerText":"short header","bodyText":"message body","footerText":"Reply STOP to opt out","buttons":["View Property","Schedule Site Visit"]}`;

        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: promptText }] }],
              generationConfig: { temperature: 0.4 }
            })
          }
        );
        const json = await res.json().catch(() => null);
        const raw = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
        const match = raw.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]);
          return NextResponse.json({ success: true, aiPowered: true, draft: parsed });
        }
      } catch {
        // Fallback below
      }
    }

    return NextResponse.json({
      success: true,
      aiPowered: false,
      draft: {
        name: `truedeal_${goal.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28)}`,
        headerText: 'Exclusive TrueDeal Property Update',
        bodyText: `Hello {{1}},\n\nWe have an exclusive opportunity for ${goal} at {{2}} in {{3}}.\n\nStarting Price: {{4}}\n\nWould you like the floor plan or to schedule a private site visit?`,
        footerText: 'TrueDeal Realty • Reply STOP to opt out',
        buttons: ['View Property', 'Schedule Site Visit']
      }
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error?.message || 'AI template generation failed' }, { status: 500 });
  }
}
