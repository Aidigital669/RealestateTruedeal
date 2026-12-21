'use client';

import React from 'react';
import { CheckCheck, ExternalLink, Phone, Reply, FileText, ShieldCheck } from 'lucide-react';

export interface CarouselCardPreview {
  mediaType?: 'IMAGE' | 'VIDEO';
  mediaUrl?: string | null;
  bodyText: string;
  buttons?: Array<string | { type?: string; text?: string; url?: string; phone_number?: string }>;
}

export interface WhatsAppMobilePreviewProps {
  businessName?: string;
  templateKind?: 'buttons' | 'simple' | 'checkout' | 'carousel';
  headerType?: string;
  headerContent?: string | null;
  mediaType?: string | null;
  mediaUrl?: string | null;
  bodyText: string;
  footerText?: string | null;
  buttons?: Array<string | { type?: string; text?: string; url?: string; phone_number?: string }>;
  carouselCards?: CarouselCardPreview[];
  timestamp?: string;
}

export function WhatsAppMobilePreview({
  businessName = 'TrueDeal Realty',
  templateKind = 'buttons',
  headerType = 'NONE',
  headerContent,
  mediaType,
  mediaUrl,
  bodyText,
  footerText,
  buttons = [],
  carouselCards = [],
  timestamp = '17:05'
}: WhatsAppMobilePreviewProps) {
  const effectiveMediaType = (mediaType || headerType || 'NONE').toUpperCase();
  const effectiveMediaUrl = mediaUrl || (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(effectiveMediaType) ? headerContent : null);

  return (
    <div className="w-full max-w-[340px] mx-auto shrink-0 rounded-[24px] border-[4px] border-zinc-800 bg-[#EFEAE2] shadow-lg overflow-hidden select-none">
      {/* Phone Top WhatsApp Bar */}
      <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-amber-400 text-zinc-950 font-black text-xs flex items-center justify-center shrink-0">
          TD
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold flex items-center gap-1 truncate">
            <span>{businessName}</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
          </div>
          <div className="text-[10px] text-emerald-100/80">Official Business Account</div>
        </div>
      </div>

      {/* Chat Wallpaper & Bubble */}
      <div className="p-3 min-h-[180px] space-y-2 bg-[radial-gradient(#d5cfc4_1px,transparent_1px)] [background-size:12px_12px]">
        <div className="bg-white rounded-2xl rounded-tl-xs shadow-xs overflow-hidden max-w-[92%] border border-zinc-200/70">
          {/* Header Media / Text */}
          {effectiveMediaType === 'IMAGE' && (
            effectiveMediaUrl ? (
              <img src={effectiveMediaUrl} alt="WhatsApp Media Header" className="w-full max-h-40 object-cover" />
            ) : (
              <div className="h-28 bg-zinc-100 flex items-center justify-center text-[11px] text-zinc-400 font-semibold">
                Photo Header Preview
              </div>
            )
          )}
          {effectiveMediaType === 'VIDEO' && (
            effectiveMediaUrl ? (
              <video src={effectiveMediaUrl} controls className="w-full max-h-40 bg-black" />
            ) : (
              <div className="h-28 bg-zinc-900 flex items-center justify-center text-[11px] text-zinc-300 font-semibold">
                Video Header Preview
              </div>
            )
          )}
          {effectiveMediaType === 'DOCUMENT' && (
            <div className="m-2 p-2.5 rounded-xl bg-zinc-100 flex items-center gap-2 text-xs text-zinc-700 font-semibold">
              <FileText className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="truncate">{effectiveMediaUrl || 'Property_Brochure.pdf'}</span>
            </div>
          )}
          {effectiveMediaType === 'TEXT' && headerContent && (
            <div className="px-3 pt-2.5 text-xs font-black text-zinc-900">{headerContent}</div>
          )}

          {/* Body */}
          <div className="px-3 py-2 text-[12px] leading-relaxed text-zinc-900 whitespace-pre-wrap break-words">
            {bodyText || 'Select or write a template message to preview...'}
          </div>

          {/* Footer + Timestamp */}
          <div className="px-3 pb-2 flex items-end justify-between gap-2">
            <span className="text-[10px] text-zinc-400 leading-tight">{footerText || ''}</span>
            <span className="text-[10px] text-zinc-400 inline-flex items-center gap-0.5 shrink-0">
              {timestamp}
              <CheckCheck className="w-3 h-3 text-sky-500" />
            </span>
          </div>

          {/* Buttons (non-carousel) */}
          {templateKind !== 'carousel' && Array.isArray(buttons) && buttons.length > 0 && (
            <div className="border-t border-zinc-100 divide-y divide-zinc-100">
              {buttons.slice(0, 3).map((b, idx) => {
                const label = typeof b === 'string' ? b : b?.text || 'Action';
                const bType = typeof b === 'string' ? 'QUICK_REPLY' : String(b?.type || 'QUICK_REPLY').toUpperCase();
                return (
                  <div
                    key={idx}
                    className="px-3 py-2 text-center text-[11px] font-bold text-[#00A884] flex items-center justify-center gap-1.5"
                  >
                    {bType === 'URL' ? (
                      <ExternalLink className="w-3 h-3" />
                    ) : bType === 'PHONE_NUMBER' ? (
                      <Phone className="w-3 h-3" />
                    ) : (
                      <Reply className="w-3 h-3" />
                    )}
                    <span>{label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Horizontal Scrollable Carousel Cards */}
        {templateKind === 'carousel' && Array.isArray(carouselCards) && carouselCards.length > 0 && (
          <div className="flex gap-2.5 overflow-x-auto pb-1.5 snap-x">
            {carouselCards.map((card, cIdx) => {
              const cMedia = (card.mediaType || 'IMAGE').toUpperCase();
              return (
                <div
                  key={cIdx}
                  className="w-[225px] shrink-0 snap-start rounded-2xl bg-white border border-zinc-200/80 shadow-xs overflow-hidden flex flex-col"
                >
                  {cMedia === 'VIDEO' ? (
                    card.mediaUrl ? (
                      <video src={card.mediaUrl} controls className="w-full h-28 object-cover bg-black" />
                    ) : (
                      <div className="w-full h-28 bg-zinc-900 flex items-center justify-center text-[11px] text-zinc-300 font-semibold">
                        Card {cIdx + 1} Video
                      </div>
                    )
                  ) : card.mediaUrl ? (
                    <img src={card.mediaUrl} alt={`Card ${cIdx + 1}`} className="w-full h-28 object-cover" />
                  ) : (
                    <div className="w-full h-28 bg-zinc-100 flex items-center justify-center text-[11px] text-zinc-400 font-semibold">
                      Card {cIdx + 1} Image
                    </div>
                  )}
                  <div className="p-2.5 text-[11px] leading-snug text-zinc-900 whitespace-pre-wrap flex-1">
                    {card.bodyText || `Card ${cIdx + 1} description...`}
                  </div>
                  {Array.isArray(card.buttons) && card.buttons.length > 0 && (
                    <div className="border-t border-zinc-100 divide-y divide-zinc-100">
                      {card.buttons.slice(0, 2).map((b, bIdx) => {
                        const label = typeof b === 'string' ? b : b?.text || 'View';
                        const bType = typeof b === 'string' ? 'QUICK_REPLY' : String(b?.type || 'QUICK_REPLY').toUpperCase();
                        return (
                          <div
                            key={bIdx}
                            className="px-2.5 py-1.5 text-center text-[11px] font-bold text-[#00A884] flex items-center justify-center gap-1"
                          >
                            {bType === 'URL' ? <ExternalLink className="w-3 h-3" /> : bType === 'PHONE_NUMBER' ? <Phone className="w-3 h-3" /> : <Reply className="w-3 h-3" />}
                            <span className="truncate">{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
