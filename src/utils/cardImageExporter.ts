import { toPng } from 'html-to-image';
import React from 'react';
import { createRoot } from 'react-dom/client';
import type { CardData, CardFeatures, CardLayoutType, CardTheme } from '../types/card';
import { isVerticalLayout, resolveThemeStyles } from '../constants/templates';
import { ensureCardFontLoaded } from '../constants/cardFonts';
import { BusinessCardFront } from '../components/BusinessCardFront';
import { BusinessCardBack } from '../components/BusinessCardBack';

export type CardExportFace = 'front' | 'back' | 'duo';

export interface CardPngExportOptions {
  data: CardData;
  theme: CardTheme;
  layout_type?: CardLayoutType;
  card_features?: CardFeatures;
  face: CardExportFace;
  photoUrl?: string;
  backPhotoUrl?: string;
  isPhotoCard?: boolean;
  html_front?: string;
  html_back?: string;
  filename?: string;
}

function buildSafeFilename(name: string | undefined, face: CardExportFace): string {
  const cleaned = (name || 'eerum-card')
    .trim()
    .replace(/[^a-zA-Z0-9가-힣_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const suffix = face === 'duo' ? 'front-back' : face;
  return `${cleaned || 'eerum-card'}-${suffix}.png`;
}

/**
 * Renders the exact React business card component(s) into an isolated offscreen stage
 * and rasterizes them to a crisp high-resolution PNG file download.
 * Supports single 'front', 'back', or combined side-by-side 'duo' sheet export.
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
  const cardWidth = isVertical ? 360 : 540;
  const cardHeight = isVertical ? 576 : 300;
  const isDuo = face === 'duo';

  const pad = isDuo ? 48 : 0;
  const gap = isDuo ? 40 : 0;
  const width = isDuo ? cardWidth * 2 + gap + pad * 2 : cardWidth;
  const height = isDuo ? cardHeight + pad * 2 : cardHeight;
  const pixelRatio = isDuo ? 2 : 3;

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
  if (!isDuo) {
    host.style.borderRadius = '16px';
  }
  document.body.appendChild(host);

  const root = createRoot(host);

  try {
    const frontEl = React.createElement(BusinessCardFront, {
      data,
      theme,
      layout_type,
      card_features,
      isPrintPreview: true,
      hideBorder: true,
      isPhotoCard,
      photoUrl,
      html_front,
    });

    const backEl = React.createElement(BusinessCardBack, {
      data,
      theme,
      layout_type,
      card_features,
      isPrintPreview: true,
      hideBorder: true,
      backPhotoUrl,
      html_back,
    });

    let element: React.ReactElement;
    if (isDuo) {
      const themeResolved = resolveThemeStyles(theme, card_features?.custom_bg_color);
      const studioBg = themeResolved.isLight ? '#ECE8E0' : '#121215';
      const frameShadow = themeResolved.isLight
        ? '0 18px 40px -12px rgba(24, 24, 27, 0.18), 0 0 0 1px rgba(24, 24, 27, 0.08)'
        : '0 22px 48px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.08)';

      element = React.createElement(
        'div',
        {
          style: {
            width: `${width}px`,
            height: `${height}px`,
            backgroundColor: studioBg,
            padding: `${pad}px`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: `${gap}px`,
            boxSizing: 'border-box',
          },
        },
        React.createElement(
          'div',
          {
            style: {
              width: `${cardWidth}px`,
              height: `${cardHeight}px`,
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: frameShadow,
              flexShrink: 0,
            },
          },
          frontEl
        ),
        React.createElement(
          'div',
          {
            style: {
              width: `${cardWidth}px`,
              height: `${cardHeight}px`,
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: frameShadow,
              flexShrink: 0,
            },
          },
          backEl
        )
      );
    } else {
      element = face === 'front' ? frontEl : backEl;
    }

    root.render(element);

    // Wait for React commit, fonts, QR SVG generation, and any embedded images
    await new Promise((resolve) => window.setTimeout(resolve, isDuo ? 320 : 260));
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
    await new Promise((resolve) =>
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
    );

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
