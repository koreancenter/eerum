import { toPng } from 'html-to-image';
import React from 'react';
import { createRoot } from 'react-dom/client';
import type { CardData, CardFeatures, CardLayoutType, CardTheme } from '../types/card';
import { isVerticalLayout, resolveThemeStyles } from '../constants/templates';
import { ensureCardFontLoaded } from '../constants/cardFonts';
import { BusinessCardFront } from '../components/BusinessCardFront';
import { BusinessCardBack } from '../components/BusinessCardBack';

export type CardExportFace = 'front' | 'back' | 'duo' | 'sns_square' | 'sns_story';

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
  slug?: string;
  filename?: string;
}

function buildSafeFilename(name: string | undefined, face: CardExportFace): string {
  const cleaned = (name || 'eerum-card')
    .trim()
    .replace(/[^a-zA-Z0-9가-힣_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  const suffixMap: Record<CardExportFace, string> = {
    front: 'front',
    back: 'back',
    duo: 'front-back',
    sns_square: 'sns-1x1',
    sns_story: 'sns-9x16',
  };
  return `${cleaned || 'eerum-card'}-${suffixMap[face]}.png`;
}

/**
 * Renders the exact React business card component(s) into an isolated offscreen stage
 * and rasterizes them to a crisp high-resolution PNG file download.
 * Supports single 'front', 'back', side-by-side 'duo', and SNS mini-card presets
 * ('sns_square' 1080x1080, 'sns_story' 1080x1920).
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
    slug,
  } = options;

  const isVertical = isVerticalLayout(layout_type);
  const cardWidth = isVertical ? 360 : 540;
  const cardHeight = isVertical ? 576 : 300;
  const isDuo = face === 'duo';
  const isSnsSquare = face === 'sns_square';
  const isSnsStory = face === 'sns_story';
  const isSns = isSnsSquare || isSnsStory;

  const pad = isDuo ? 48 : 0;
  const gap = isDuo ? 40 : 0;
  const width = isDuo ? cardWidth * 2 + gap + pad * 2 : isSns ? 540 : cardWidth;
  const height = isDuo
    ? cardHeight + pad * 2
    : isSnsSquare
      ? 540
      : isSnsStory
        ? 960
        : cardHeight;
  const pixelRatio = isDuo || isSns ? 2 : 3;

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
  if (!isDuo && !isSns) {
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
    if (isDuo || isSns) {
      const themeResolved = resolveThemeStyles(theme, card_features?.custom_bg_color);
      const isLightStudio = themeResolved.isLight;
      const studioBg = isLightStudio ? '#ECE8E0' : '#121215';
      const studioText = isLightStudio ? '#18181B' : '#F4F4F5';
      const studioMuted = isLightStudio ? '#52525B' : '#A1A1AA';
      const studioHairline = isLightStudio ? 'rgba(24,24,27,0.12)' : 'rgba(244,244,245,0.14)';
      const frameShadow = isLightStudio
        ? '0 18px 40px -12px rgba(24, 24, 27, 0.18), 0 0 0 1px rgba(24, 24, 27, 0.08)'
        : '0 22px 48px -12px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.08)';

      if (isDuo) {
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
        // Scale front card gracefully to fit SNS 1:1 (540x540) or 9:16 (540x960) stage
        const maxStageCardW = isSnsSquare ? (isVertical ? 260 : 444) : isVertical ? 360 : 456;
        const maxStageCardH = isSnsSquare ? (isVertical ? 340 : 250) : isVertical ? 576 : 260;
        const scale = Math.min(maxStageCardW / cardWidth, maxStageCardH / cardHeight, 1);
        const scaledW = Math.round(cardWidth * scale);
        const scaledH = Math.round(cardHeight * scale);
        const displayName = (data.nameKr || data.name || '').trim();
        const displayRole = [
          (data.titleKr || data.title || '').trim(),
          (data.organizationKr || data.organization || '').trim(),
        ]
          .filter(Boolean)
          .join(' · ');
        const displayDomain = (
          data.websiteDisplay ||
          (slug ? `eerum.goguma.app/${slug}` : '') ||
          data.email ||
          ''
        ).trim();

        element = React.createElement(
          'div',
          {
            style: {
              width: `${width}px`,
              height: `${height}px`,
              backgroundColor: studioBg,
              color: studioText,
              padding: isSnsSquare ? '36px 40px' : '72px 42px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              boxSizing: 'border-box',
              fontFamily:
                "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Segoe UI', Roboto, sans-serif",
            },
          },
          React.createElement(
            'div',
            {
              style: {
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '12px',
                borderBottom: `1px solid ${studioHairline}`,
                fontSize: '10px',
                letterSpacing: '0.2em',
                textTransform: 'uppercase',
                color: studioMuted,
                fontWeight: 600,
              },
            },
            React.createElement('span', null, 'EERUM'),
            React.createElement('span', null, isSnsSquare ? 'PROFILE CARD' : 'DIGITAL CARD')
          ),
          React.createElement(
            'div',
            {
              style: {
                width: `${scaledW}px`,
                height: `${scaledH}px`,
                position: 'relative',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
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
                  transform: `scale(${scale})`,
                  transformOrigin: 'center center',
                  flexShrink: 0,
                },
              },
              frontEl
            )
          ),
          React.createElement(
            'div',
            {
              style: {
                width: '100%',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '5px',
                paddingTop: '12px',
                borderTop: `1px solid ${studioHairline}`,
              },
            },
            displayName
              ? React.createElement(
                  'div',
                  {
                    style: {
                      fontSize: isSnsSquare ? '17px' : '20px',
                      fontWeight: 700,
                      letterSpacing: '-0.02em',
                      color: studioText,
                    },
                  },
                  displayName
                )
              : null,
            displayRole
              ? React.createElement(
                  'div',
                  {
                    style: {
                      fontSize: isSnsSquare ? '11.5px' : '13px',
                      color: studioMuted,
                      fontWeight: 500,
                    },
                  },
                  displayRole
                )
              : null,
            displayDomain
              ? React.createElement(
                  'div',
                  {
                    style: {
                      fontSize: '10.5px',
                      letterSpacing: '0.04em',
                      color: studioMuted,
                      opacity: 0.85,
                      marginTop: '2px',
                    },
                  },
                  displayDomain
                )
              : null
          )
        );
      }
    } else {
      element = face === 'front' ? frontEl : backEl;
    }

    root.render(element);

    // Wait for React commit, fonts, QR SVG generation, and any embedded images
    await new Promise((resolve) => window.setTimeout(resolve, isDuo || isSns ? 320 : 260));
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
