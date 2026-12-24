import React, { useEffect, useState, useMemo } from 'react';
import QRCode from 'qrcode';
import { CardData, CardTheme, CardOrientation, CardLayoutType, CardFeatures } from '../types/card';
import {
  resolveThemeStyles,
  normalizeHexColor,
  isVerticalLayout,
  resolveBgImageReadability,
} from '../constants/templates';
import { ensureCardFontLoaded, getCardFontCssStack } from '../constants/cardFonts';
import { deriveCardThemeHarmony } from '../utils/cardThemeHarmony';
import { SandboxedCardRenderer } from './SandboxedCardRenderer';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { sanitizeExternalUrl, sanitizeSafeImageSrc } from '../utils/sanitizeUrl';
import { useLocale } from '../hooks/useLocale';

interface BusinessCardBackProps {
  data: CardData;
  theme?: CardTheme;
  layout_type?: CardLayoutType;
  card_features?: CardFeatures;
  orientation?: CardOrientation;
  isPrintPreview?: boolean;
  backPhotoUrl?: string;
  hideBorder?: boolean;
  html_back?: string;
}

export const BusinessCardBack: React.FC<BusinessCardBackProps> = ({
  data,
  theme = 'pure_white',
  layout_type = 'editorial_minimal',
  card_features,
  orientation = 'landscape',
  isPrintPreview = false,
  backPhotoUrl,
  hideBorder = false,
  html_back
}) => {
  const { isEn } = useLocale();
  const [qrSvg, setQrSvg] = useState<string>('');
  const sanitizedHtmlBack = useMemo(
    () => (html_back ? sanitizeHtml(html_back) : ''),
    [html_back]
  );

  const customBgHex = normalizeHexColor(card_features?.custom_bg_color) || undefined;
  const customAccentHex = normalizeHexColor(card_features?.accent_color) || undefined;
  const customBgImage = useMemo(
    () => sanitizeSafeImageSrc(card_features?.custom_bg_image, { allowSvgDataUri: true }),
    [card_features?.custom_bg_image]
  );
  const safeBackPhotoUrl = useMemo(
    () => sanitizeSafeImageSrc(backPhotoUrl, { allowSvgDataUri: true }),
    [backPhotoUrl]
  );
  const themeStyles = useMemo(
    () => resolveThemeStyles(theme, customBgHex),
    [theme, customBgHex]
  );
  const bgReadability = useMemo(
    () => resolveBgImageReadability(card_features, themeStyles.isLight),
    [card_features, themeStyles.isLight]
  );
  const themeHarmony = useMemo(
    () =>
      deriveCardThemeHarmony(
        customAccentHex || (customBgImage ? undefined : themeStyles.accent),
        customBgImage ? bgReadability.effectiveIsLight : themeStyles.isLight,
        customBgImage ? bgReadability.effectiveCanvasHex : themeStyles.canvasHex
      ),
    [customAccentHex, customBgImage, bgReadability, themeStyles]
  );
  const effectiveCardVars = useMemo(
    () =>
      customBgImage
        ? { ...themeHarmony.fallbackCssVars, ...themeHarmony.cssVars }
        : themeHarmony.fallbackCssVars,
    [customBgImage, themeHarmony]
  );
  const isLight = customBgImage ? bgReadability.effectiveIsLight : themeStyles.isLight;
  const hasSpecialSurface = Boolean(!customBgHex && !customBgImage && themeStyles.surfaceStyle);
  const isVerticalCard = isVerticalLayout(layout_type);
  const isPortrait = isVerticalCard || orientation === 'portrait';

  const selectedFontId = card_features?.font_family;
  const customFontStack = useMemo(() => getCardFontCssStack(selectedFontId), [selectedFontId]);
  const customFontClass = customFontStack ? 'card-custom-font' : '';
  const customFontStyle = useMemo(
    () =>
      customFontStack
        ? ({
            '--card-font-family': customFontStack,
            fontFamily: customFontStack,
          } as React.CSSProperties)
        : undefined,
    [customFontStack]
  );

  useEffect(() => {
    if (selectedFontId && selectedFontId !== 'default') {
      ensureCardFontLoaded(selectedFontId);
    }
  }, [selectedFontId]);

  const safeWebsiteUrl = useMemo(() => sanitizeExternalUrl(data.website), [data.website]);

  useEffect(() => {
    const targetUrl = safeWebsiteUrl || 'https://eerum.goguma.app/card/master';
    QRCode.toString(targetUrl, {
      type: 'svg',
      margin: 0,
      color: {
        dark: '#1C1B1A',
        light: '#00000000'
      },
      errorCorrectionLevel: 'M'
    })
      .then((svgString) => {
        setQrSvg(sanitizeHtml(svgString));
      })
      .catch((err) => {
        console.warn('Notice generating QR', err);
      });
  }, [theme, isLight, safeWebsiteUrl]);

  // Custom HTML / Tailwind Injection Back Face Rendering
  if (sanitizedHtmlBack) {
    return (
      <div
        className={`relative w-full h-full select-none overflow-hidden rounded-2xl ${
          isPrintPreview || hideBorder ? 'border-0' : 'border border-white/10 shadow-2xl'
        } bg-[#121214] transition-colors duration-200`}
        style={{
          ...themeHarmony.fallbackCssVars,
          aspectRatio: isPortrait ? '5 / 8' : '9 / 5',
        }}
      >
        <SandboxedCardRenderer
          html={sanitizedHtmlBack}
          isPortrait={isPortrait}
          isPrintPreview={isPrintPreview}
        />
      </div>
    );
  }

  // Authentic Physical Card Back Photo
  if (safeBackPhotoUrl) {
    return (
      <div
        className={`relative w-full h-full select-none overflow-hidden rounded-2xl ${
          isPrintPreview || hideBorder ? 'border-0' : `border ${themeStyles.border} shadow-2xl`
        } bg-[#121214] transition-colors duration-200`}
        style={{
          ...themeHarmony.fallbackCssVars,
          aspectRatio: isPortrait ? '5 / 8' : '9 / 5',
        }}
      >
        <img
          src={safeBackPhotoUrl}
          alt={isEn ? 'Business card back' : '명함 뒷면'}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover rounded-2xl"
        />
      </div>
    );
  }

  // Resolve clean back-face Main Title & Sub-heading (legacy cleanup runs in normalizeStoredCards)
  const mainTitle =
    (data.backTitle || '').trim() ||
    data.organization ||
    data.organizationKr ||
    'EERUM';

  const rawBackSubtitle = (data.backSubtitle || '').trim();
  const rawBackTagline = (data.backTagline || '').trim();
  const rawSubHeading =
    rawBackSubtitle && rawBackSubtitle.toLowerCase() !== mainTitle.trim().toLowerCase()
      ? rawBackSubtitle
      : rawBackTagline && rawBackTagline.toLowerCase() !== mainTitle.trim().toLowerCase()
        ? rawBackTagline
        : '';
  const subHeading =
    rawSubHeading.trim().toLowerCase() !== mainTitle.trim().toLowerCase() ? rawSubHeading : '';

  const rawAddressEn = (
    data.address_en ||
    data.details?.address_en ||
    data.addressEn ||
    (data.addressLines && data.addressLines.length > 0 ? data.addressLines.join(', ') : '')
  ).trim();
  const hqAddress =
    rawAddressEn ||
    (data.backHqAddress || '').trim() ||
    data.addressKr ||
    '152 Teheran-ro, Gangnam-gu, Seoul';

  const backLayout = card_features?.back_layout || 'editorial_split';
  const showBackTitle = card_features?.show_back_title !== false;
  const showBackSubtitle = card_features?.show_back_subtitle !== false;
  const showBackQr = card_features?.show_back_qr !== false;
  const showBackWebsite = card_features?.show_back_website !== false;
  const showBackAddress = card_features?.show_back_address !== false;

  const backTitleSizeClass =
    card_features?.name_scale === 'sm'
      ? isPortrait
        ? 'text-[11px] sm:text-xs'
        : 'text-[11px] sm:text-sm md:text-[15px]'
      : card_features?.name_scale === 'lg'
        ? isPortrait
          ? 'text-sm sm:text-base'
          : 'text-sm sm:text-lg md:text-[19px]'
        : isPortrait
          ? 'text-xs sm:text-sm'
          : 'text-xs sm:text-base md:text-[17px]';

  const backMetaSizeClass =
    card_features?.body_scale === 'sm'
      ? 'text-[7.5px] sm:text-[8.5px]'
      : card_features?.body_scale === 'lg'
        ? 'text-[9px] sm:text-[10.5px]'
        : 'text-[8px] sm:text-[9.5px]';

  const showAnyFooter =
    (showBackQr && Boolean(qrSvg)) ||
    (showBackWebsite && Boolean(data.websiteDisplay)) ||
    (showBackAddress && Boolean(hqAddress));

  const qrBoxNode = qrSvg ? (
    <div
      className={`${
        backLayout === 'centered_qr'
          ? 'w-14 h-14 sm:w-20 sm:h-20 p-1.5 sm:p-2 rounded-xl'
          : 'w-8 h-8 sm:w-10 sm:h-10 p-1 sm:p-1.5 rounded-md'
      } bg-[#FAF8F4] border border-[var(--card-hairline,var(--card-fallback-hairline))] flex items-center justify-center shrink-0 [&>svg]:w-full [&>svg]:h-full`}
      dangerouslySetInnerHTML={{ __html: qrSvg }}
    />
  ) : null;

  return (
    <div
      className={`relative w-full h-full select-none overflow-hidden flex flex-col justify-between ${
        isPortrait
          ? 'p-4 sm:p-6'
          : isPrintPreview
            ? 'p-4'
            : 'p-2.5 sm:p-5 md:p-8'
      } ${themeStyles.cardBg} ${isPrintPreview || hideBorder ? 'border-0' : `border ${themeStyles.border} shadow-2xl`} transition-colors duration-300 font-sans ${customFontClass} ${
        customBgImage
          ? bgReadability.effectiveIsLight
            ? 'card-bg-image-active card-bg-scrim-light'
            : 'card-bg-image-active card-bg-scrim-dark'
          : ''
      }`}
      style={{
        ...effectiveCardVars,
        ...customFontStyle,
        backgroundColor: customBgHex || (hasSpecialSurface ? themeStyles.canvasHex : undefined),
        aspectRatio: isPortrait ? '5 / 8' : '9 / 5',
      }}
    >
      {hasSpecialSurface && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none select-none"
            style={themeStyles.surfaceStyle}
          />
          {themeStyles.rimShadow && (
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none select-none rounded-[inherit]"
              style={{ boxShadow: themeStyles.rimShadow }}
            />
          )}
        </>
      )}

      {customBgImage && (
        <>
          <img
            src={customBgImage}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none ${bgReadability.imgClassName}`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
            style={bgReadability.scrimStyle}
          />
        </>
      )}

      {!hasSpecialSurface && (
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.028] mix-blend-overlay"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
            backgroundSize: '14px 14px'
          }}
        />
      )}

      {backLayout === 'centered_qr' ? (
        /* LAYOUT 2: CENTERED QR — Scan-first symmetrical composition */
        <div className="relative z-10 my-auto flex flex-col items-center justify-center text-center gap-2 sm:gap-3 px-2">
          {(showBackTitle || (showBackSubtitle && subHeading && subHeading !== mainTitle)) && (
            <div className="space-y-0.5 sm:space-y-1 max-w-full">
              {showBackTitle && (
                <h2 className={`${backTitleSizeClass} font-semibold tracking-[0.16em] uppercase leading-snug ${themeStyles.textPrimary} break-keep truncate max-w-full`}>
                  {mainTitle}
                </h2>
              )}
              {showBackSubtitle && subHeading && subHeading !== mainTitle && (
                <p className={`text-[8px] sm:text-[9.5px] font-normal uppercase tracking-[0.2em] leading-relaxed ${themeStyles.textSecondary} break-keep`}>
                  {subHeading}
                </p>
              )}
            </div>
          )}

          {showBackQr && qrBoxNode && (
            safeWebsiteUrl ? (
              <a
                href={safeWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="hover:opacity-85 transition-opacity cursor-pointer"
                title={data.websiteDisplay ? (isEn ? `Visit ${data.websiteDisplay}` : `${data.websiteDisplay} 바로가기`) : undefined}
              >
                {qrBoxNode}
              </a>
            ) : (
              qrBoxNode
            )
          )}

          {((showBackWebsite && data.websiteDisplay) || (showBackAddress && hqAddress)) && (
            <div className={`space-y-0.5 max-w-full ${backMetaSizeClass}`}>
              {showBackWebsite && data.websiteDisplay && (
                <p className={`font-mono tracking-tight ${themeStyles.textPrimary} truncate max-w-[240px] mx-auto`}>
                  {data.websiteDisplay}
                </p>
              )}
              {showBackAddress && hqAddress && (
                <p className={`leading-snug ${themeStyles.textMuted} truncate max-w-[260px] mx-auto`}>
                  {hqAddress}
                </p>
              )}
            </div>
          )}
        </div>
      ) : backLayout === 'minimal_statement' ? (
        /* LAYOUT 3: MINIMAL STATEMENT — Spacious quiet-luxury typographic back */
        <>
          <div className="relative z-10 flex items-center justify-end min-h-[16px]">
            {showBackQr && qrBoxNode && (
              safeWebsiteUrl ? (
                <a
                  href={safeWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="hover:opacity-85 transition-opacity cursor-pointer"
                >
                  {qrBoxNode}
                </a>
              ) : (
                qrBoxNode
              )
            )}
          </div>

          {(showBackTitle || (showBackSubtitle && subHeading && subHeading !== mainTitle)) && (
            <div className="relative z-10 my-auto text-center flex flex-col items-center justify-center space-y-1.5 sm:space-y-2.5 px-4">
              {showBackTitle && (
                <h2 className={`${backTitleSizeClass} font-medium tracking-[0.22em] uppercase leading-snug ${themeStyles.textPrimary} break-keep`}>
                  {mainTitle}
                </h2>
              )}
              {showBackTitle && showBackSubtitle && subHeading && subHeading !== mainTitle && (
                <span className={`w-8 h-px border-t ${themeStyles.accentHairline}`} aria-hidden="true" />
              )}
              {showBackSubtitle && subHeading && subHeading !== mainTitle && (
                <p className={`text-[8.5px] sm:text-[10px] font-normal uppercase tracking-[0.24em] leading-relaxed ${themeStyles.textSecondary} break-keep`}>
                  {subHeading}
                </p>
              )}
            </div>
          )}

          {((showBackWebsite && data.websiteDisplay) || (showBackAddress && hqAddress)) && (
            <div className={`relative z-10 pt-2 sm:pt-3 border-t ${themeStyles.accentHairline} text-center ${backMetaSizeClass} flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5`}>
              {showBackWebsite && data.websiteDisplay && (
                <span className={`font-mono tracking-tight ${themeStyles.textSecondary} truncate max-w-[180px]`}>
                  {data.websiteDisplay}
                </span>
              )}
              {showBackWebsite && data.websiteDisplay && showBackAddress && hqAddress && (
                <span className={`${themeStyles.textMuted} opacity-50`} aria-hidden="true">·</span>
              )}
              {showBackAddress && hqAddress && (
                <span className={`${themeStyles.textMuted} truncate max-w-[210px]`}>
                  {hqAddress}
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        /* LAYOUT 1: EDITORIAL SPLIT (Default) */
        <>
          <div className="relative z-10 my-auto py-1 sm:py-2 text-center flex flex-col items-center justify-center space-y-1 sm:space-y-2 px-2">
            {showBackTitle && (
              <h2 className={`${backTitleSizeClass} font-semibold tracking-[0.16em] uppercase leading-snug ${themeStyles.textPrimary} break-keep`}>
                {mainTitle}
              </h2>
            )}
            {showBackSubtitle && subHeading && subHeading !== mainTitle && (
              <p className={`text-[8.5px] sm:text-[10px] font-normal uppercase tracking-[0.2em] sm:tracking-[0.24em] leading-relaxed ${themeStyles.textSecondary} break-keep`}>
                {subHeading}
              </p>
            )}
          </div>

          {showAnyFooter && (
            <div className={`relative z-10 flex items-end justify-between gap-2 sm:gap-3 w-full pt-2 sm:pt-3.5 border-t ${themeStyles.accentHairline} mt-auto`}>
              {(showBackQr || showBackWebsite) ? (
                safeWebsiteUrl ? (
                  <a
                    href={safeWebsiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-end gap-2 sm:gap-2.5 group/qr hover:opacity-85 transition-opacity min-w-0 shrink-0 cursor-pointer"
                    title={
                      data.websiteDisplay
                        ? isEn
                          ? `Visit ${data.websiteDisplay}`
                          : `${data.websiteDisplay} 바로가기`
                        : isEn
                          ? 'Open digital business card'
                          : '디지털 명함 바로가기'
                    }
                    onClick={(e) => e.stopPropagation()}
                  >
                    {showBackQr && qrBoxNode}
                    {!isPortrait && showBackWebsite && data.websiteDisplay && (
                      <div className="text-left leading-tight pb-0.5 min-w-0">
                        <p className={`font-mono ${backMetaSizeClass} tracking-tight ${themeStyles.textSecondary} group-hover/qr:underline underline-offset-2 truncate max-w-[120px] sm:max-w-[195px]`}>
                          {data.websiteDisplay}
                        </p>
                      </div>
                    )}
                  </a>
                ) : (
                  <div className="flex items-end gap-2 sm:gap-2.5 min-w-0 shrink-0">
                    {showBackQr && qrBoxNode}
                    {!isPortrait && showBackWebsite && data.websiteDisplay && (
                      <p className={`font-mono ${backMetaSizeClass} tracking-tight ${themeStyles.textSecondary} truncate max-w-[120px] sm:max-w-[195px]`}>
                        {data.websiteDisplay}
                      </p>
                    )}
                  </div>
                )
              ) : (
                <div />
              )}

              <div className="text-right min-w-0 pb-0.5">
                {isPortrait && showBackWebsite && data.websiteDisplay && (
                  <p className={`font-mono text-[8.5px] tracking-tight ${themeStyles.textMuted} truncate max-w-[175px] mb-0.5`}>
                    {data.websiteDisplay}
                  </p>
                )}
                {showBackAddress && hqAddress && (
                  <p className={`${backMetaSizeClass} leading-snug ${themeStyles.textSecondary} truncate ${isPortrait ? 'max-w-[175px]' : 'max-w-[165px] sm:max-w-[260px]'}`}>
                    <span className={`font-mono text-[7.5px] sm:text-[8px] tracking-[0.16em] uppercase ${themeStyles.textMuted} mr-1.5 sm:mr-2`}>
                      HQ
                    </span>
                    <span>{hqAddress}</span>
                  </p>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
