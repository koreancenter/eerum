import { toPng } from 'html-to-image';
import React from 'react';
import { createRoot } from 'react-dom/client';
import type { CardData, CardFeatures, CardLayoutType, CardTheme } from '../types/card';
import { isVerticalLayout } from '../constants/templates';
import { ensureCardFontLoaded } from '../constants/cardFonts';
import { BusinessCardFront } from '../components/BusinessCardFront';
import { BusinessCardBack } from '../components/BusinessCardBack';

export interface CardPngExportOptions {
  data: CardData;
  theme: CardTheme;
  layout_type?: CardLayoutType;
  card_features?: CardFeatures;
  face: 'front' | 'back';
  photoUrl?: string;
  backPhotoUrl?: string;
  isPhotoCard?: boolean;
  html_front?: string;
  html_back?: string;
  filename?: string;
}

function buildSafeFilename(name: string | undefined, face: 'front' | 'back'): string {
  const cleaned = (name || 'eerum-card')
    .trim()
    .replace(/[^a-zA-Z0-9가-힣_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${cleaned || 'eerum-card'}-${face}.png`;
}

/**
 * Renders the exact React business card component into an isolated offscreen stage
 * and rasterizes it to a crisp 3x high-resolution PNG file download.
 */
export async function downloadCardAsPng(options: CardPngExportOptions): Promise<void> {
  if (typeof document === 'undefined') return;

  const {
    data,
    theme,
    layout_type = 'editorial_minimal',
    card_features,
    face,
    photoUrl,
    backPhotoUrl,
    isPhotoCard,
    html_front,
    html_back,
  } = options;

  const isVertical = isVerticalLayout(layout_type);
  const width = isVertical ? 360 : 540;
  const height = isVertical ? 576 : 300;
  const pixelRatio = 3; // 1620x900 landscape or 1080x1728 portrait

  if (card_features?.font_family && card_features.font_family !== 'default') {
    ensureCardFontLoaded(card_features.font_family);
  }

  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.style.position = 'fixed';
  host.style.left = '-10000px';
  host.style.top = '0';
  host.style.width = `${width}px`;
  host.style.height = `${height}px`;
  host.style.pointerEvents = 'none';
  host.style.zIndex = '-1';
  host.style.overflow = 'hidden';
  host.style.borderRadius = '16px';
  document.body.appendChild(host);

  const root = createRoot(host);

  try {
    const element =
      face === 'front'
        ? React.createElement(BusinessCardFront, {
            data,
            theme,
            layout_type,
            card_features,
            isPrintPreview: true,
            hideBorder: true,
            isPhotoCard,
            photoUrl,
            html_front,
          })
        : React.createElement(BusinessCardBack, {
            data,
            theme,
            layout_type,
            card_features,
            isPrintPreview: true,
            hideBorder: true,
            backPhotoUrl,
            html_back,
          });

    root.render(element);

    // Wait for React commit, fonts, QR SVG generation, and any embedded images
    await new Promise((resolve) => window.setTimeout(resolve, 260));
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      try {
        await Promise.race([
          document.fonts.ready,
          new Promise((resolve) => window.setTimeout(resolve, 1200)),
        ]);
      } catch {
        // Proceed with currently loaded fonts
      }
    }
    await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));

    let dataUrl: string;
    try {
      dataUrl = await toPng(host, {
        width,
        height,
        pixelRatio,
        cacheBust: false,
        skipAutoScale: true,
      });
    } catch {
      // Retry without cross-origin font embedding if a CDN stylesheet blocks CORS canvas capture
      dataUrl = await toPng(host, {
        width,
        height,
        pixelRatio,
        cacheBust: false,
        skipAutoScale: true,
        skipFonts: true,
      });
    }

    const link = document.createElement('a');
    link.download = options.filename || buildSafeFilename(data.name || data.nameKr, face);
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    root.unmount();
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}
