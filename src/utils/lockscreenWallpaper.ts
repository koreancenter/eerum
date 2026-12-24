import QRCode from 'qrcode';
import { CardData, CardFeatures, CardTheme } from '@/types/card';
import { generateVCard } from './cardExporter';
import { normalizeHexColor, resolveThemeStyles } from '@/constants/templates';
import { deriveCardThemeHarmony } from './cardThemeHarmony';

export type LockscreenWallpaperTheme = 'dark' | 'light' | 'navy' | 'forest' | 'match_card';
export type LockscreenWallpaperLayout = 'card_plate' | 'minimal_float';
export type LockscreenQrMode = 'url' | 'vcard';

export interface LockscreenWallpaperOptions {
  data: CardData;
  cardUrl: string;
  theme?: LockscreenWallpaperTheme;
  layout?: LockscreenWallpaperLayout;
  qrMode?: LockscreenQrMode;
  cardTheme?: CardTheme;
  card_features?: CardFeatures;
}

const WALLPAPER_WIDTH = 1170;
const WALLPAPER_HEIGHT = 2532;
const FONT_FAMILY_SANS =
  '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const FONT_FAMILY_MONO =
  'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';

interface WallpaperPalette {
  bgTop: string;
  bgBottom: string;
  glow: string;
  panelBg: string;
  panelBorder: string;
  qrPlateBg: string;
  qrPlateBorder: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  divider: string;
}

function resolveWallpaperPalette(
  theme: LockscreenWallpaperTheme,
  cardTheme?: CardTheme,
  cardFeatures?: CardFeatures
): WallpaperPalette {
  if (theme === 'match_card') {
    const style = resolveThemeStyles(cardTheme, cardFeatures?.custom_bg_color);
    const accentOverride = normalizeHexColor(cardFeatures?.accent_color) || undefined;
    const harmony = deriveCardThemeHarmony(
      accentOverride || style.accent,
      style.isLight,
      style.canvasHex
    );
    const isLight = harmony.contrastMetrics.isLightCanvas;
    return {
      bgTop: style.canvasHex,
      bgBottom: style.canvasHex,
      glow: isLight ? 'rgba(28, 27, 26, 0.04)' : 'rgba(255, 255, 255, 0.05)',
      panelBg: isLight ? 'rgba(255, 255, 255, 0.42)' : 'rgba(255, 255, 255, 0.05)',
      panelBorder: harmony.borderColor,
      qrPlateBg: '#FFFFFF',
      qrPlateBorder: isLight ? 'rgba(28, 27, 26, 0.12)' : 'rgba(255, 255, 255, 0.2)',
      textPrimary: harmony.textPrimary,
      textSecondary: harmony.textSecondary,
      textMuted: harmony.textMuted,
      divider: harmony.hairlineColor,
    };
  }

  if (theme === 'light') {
    return {
      bgTop: '#F5F2EC',
      bgBottom: '#EAE4DA',
      glow: 'rgba(28, 27, 26, 0.035)',
      panelBg: '#FAF8F4',
      panelBorder: 'rgba(28, 27, 26, 0.1)',
      qrPlateBg: '#FFFFFF',
      qrPlateBorder: 'rgba(28, 27, 26, 0.12)',
      textPrimary: '#141416',
      textSecondary: '#57534E',
      textMuted: '#78716C',
      divider: 'rgba(28, 27, 26, 0.1)',
    };
  }

  if (theme === 'navy') {
    return {
      bgTop: '#0E192D',
      bgBottom: '#162642',
      glow: 'rgba(208, 217, 232, 0.07)',
      panelBg: 'rgba(255, 255, 255, 0.055)',
      panelBorder: 'rgba(208, 217, 232, 0.16)',
      qrPlateBg: '#FFFFFF',
      qrPlateBorder: 'rgba(255, 255, 255, 0.2)',
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textMuted: '#94A3B8',
      divider: 'rgba(208, 217, 232, 0.14)',
    };
  }

  if (theme === 'forest') {
    return {
      bgTop: '#0E2019',
      bgBottom: '#173227',
      glow: 'rgba(218, 230, 222, 0.06)',
      panelBg: 'rgba(255, 255, 255, 0.05)',
      panelBorder: 'rgba(218, 230, 222, 0.15)',
      qrPlateBg: '#FFFFFF',
      qrPlateBorder: 'rgba(255, 255, 255, 0.18)',
      textPrimary: '#F4F7F4',
      textSecondary: '#C5D3C9',
      textMuted: '#8DA093',
      divider: 'rgba(218, 230, 222, 0.14)',
    };
  }

  return {
    bgTop: '#0A0A0B',
    bgBottom: '#111114',
    glow: 'rgba(255, 255, 255, 0.04)',
    panelBg: '#141418',
    panelBorder: 'rgba(255, 255, 255, 0.12)',
    qrPlateBg: '#FFFFFF',
    qrPlateBorder: 'rgba(255, 255, 255, 0.18)',
    textPrimary: '#FAFAFA',
    textSecondary: '#A1A1AA',
    textMuted: '#71717A',
    divider: 'rgba(255, 255, 255, 0.1)',
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitTextWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (ctx.measureText(trimmed).width <= maxWidth) return trimmed;

  let truncated = trimmed;
  while (truncated.length > 1 && ctx.measureText(`${truncated}...`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  return `${truncated}...`;
}

/**
 * Generates an HTML5 <canvas> mobile lockscreen wallpaper (1170x2532)
 * placing the cardholder's QR code, name, and role inside the lower-middle safe zone
 * (avoiding the top lockscreen clock/widgets and bottom flashlight/camera buttons).
 */
export async function generateLockscreenWallpaperBlob({
  data,
  cardUrl,
  theme = 'dark',
  layout = 'card_plate',
  qrMode = 'url',
  cardTheme,
  card_features,
}: LockscreenWallpaperOptions): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas generation is only supported in browser environments.');
  }

  if (document.fonts?.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 300)),
      ]);
    } catch {
      // Proceed cleanly with system fallback fonts
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = WALLPAPER_WIDTH;
  canvas.height = WALLPAPER_HEIGHT;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context.');
  }

  const palette = resolveWallpaperPalette(theme, cardTheme, card_features);

  // 1. Minimalist Full-Bleed Gradient Background
  const bgGradient = ctx.createLinearGradient(0, 0, 0, WALLPAPER_HEIGHT);
  bgGradient.addColorStop(0, palette.bgTop);
  bgGradient.addColorStop(1, palette.bgBottom);
  ctx.fillStyle = bgGradient;
  ctx.fillRect(0, 0, WALLPAPER_WIDTH, WALLPAPER_HEIGHT);

  const safeZoneCenterY = 1520;
  const radialGlow = ctx.createRadialGradient(
    WALLPAPER_WIDTH / 2,
    safeZoneCenterY,
    80,
    WALLPAPER_WIDTH / 2,
    safeZoneCenterY,
    720
  );
  radialGlow.addColorStop(0, palette.glow);
  radialGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = radialGlow;
  ctx.fillRect(0, 0, WALLPAPER_WIDTH, WALLPAPER_HEIGHT);

  // 2. Lower-Middle Safe Zone Container
  const cardWidth = 900;
  const cardX = (WALLPAPER_WIDTH - cardWidth) / 2;
  const cardY = 980;
  const cardHeight = 1110;

  if (layout === 'card_plate') {
    drawRoundedRectPath(ctx, cardX, cardY, cardWidth, cardHeight, 48);
    ctx.fillStyle = palette.panelBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.panelBorder;
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = palette.textMuted;
  ctx.font = `600 22px ${FONT_FAMILY_SANS}`;
  const headerText =
    qrMode === 'vcard' ? 'SCAN TO SAVE CONTACT' : 'SCAN TO OPEN DIGITAL CARD';
  ctx.fillText(headerText, WALLPAPER_WIDTH / 2, cardY + 70);

  // 3. High-Contrast Scannable QR Plate
  const qrPayload = qrMode === 'vcard' ? generateVCard(data) : cardUrl;
  const qrCanvas = document.createElement('canvas');
  const qrRenderSize = layout === 'minimal_float' ? 460 : 512;

  await QRCode.toCanvas(qrCanvas, qrPayload, {
    width: qrRenderSize,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0A0A0B',
      light: '#FFFFFF',
    },
  });

  const plateSize = layout === 'minimal_float' ? 520 : 568;
  const plateX = (WALLPAPER_WIDTH - plateSize) / 2;
  const plateY = layout === 'minimal_float' ? cardY + 138 : cardY + 122;

  drawRoundedRectPath(ctx, plateX, plateY, plateSize, plateSize, 32);
  ctx.fillStyle = palette.qrPlateBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.qrPlateBorder;
  ctx.stroke();

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  const qrOffset = (plateSize - qrRenderSize) / 2;
  ctx.drawImage(qrCanvas, plateX + qrOffset, plateY + qrOffset, qrRenderSize, qrRenderSize);
  ctx.restore();

  // Subtle divider
  const dividerY = plateY + plateSize + 56;
  ctx.beginPath();
  ctx.moveTo(
    layout === 'minimal_float' ? WALLPAPER_WIDTH / 2 - 120 : cardX + 96,
    dividerY
  );
  ctx.lineTo(
    layout === 'minimal_float' ? WALLPAPER_WIDTH / 2 + 120 : cardX + cardWidth - 96,
    dividerY
  );
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // 4. Cardholder Identity Block
  const textMaxWidth = cardWidth - 120;
  const displayName = (data.name || data.nameKr || 'Digital Card').trim();
  const secondaryName = (data.nameEn || data.details?.en_name || '').trim();
  const titleText = (data.titleKr || data.title || '').trim();
  const orgText = (data.organizationKr || data.organization || '').trim();
  const roleCompany = [titleText, orgText].filter(Boolean).join(' · ');
  const displayHost = (data.websiteDisplay || cardUrl).replace(/^https?:\/\//i, '').trim();

  let nameFontSize = layout === 'minimal_float' ? 68 : 62;
  ctx.font = `700 ${nameFontSize}px ${FONT_FAMILY_SANS}`;
  while (nameFontSize > 42 && ctx.measureText(displayName).width > textMaxWidth) {
    nameFontSize -= 2;
    ctx.font = `700 ${nameFontSize}px ${FONT_FAMILY_SANS}`;
  }
  ctx.fillStyle = palette.textPrimary;
  const fittedName = fitTextWithEllipsis(ctx, displayName, textMaxWidth);
  ctx.fillText(fittedName, WALLPAPER_WIDTH / 2, dividerY + 86);

  const roleLine =
    roleCompany ||
    (secondaryName && secondaryName.toLowerCase() !== displayName.toLowerCase()
      ? secondaryName
      : '');
  if (roleLine) {
    ctx.fillStyle = palette.textSecondary;
    ctx.font = `500 32px ${FONT_FAMILY_SANS}`;
    const fittedRole = fitTextWithEllipsis(ctx, roleLine, textMaxWidth);
    ctx.fillText(fittedRole, WALLPAPER_WIDTH / 2, dividerY + 156);
  }

  const footerLine =
    qrMode === 'vcard'
      ? data.phone || data.email || displayHost
      : displayHost;
  if (footerLine) {
    ctx.fillStyle = palette.textMuted;
    ctx.font = `400 24px ${FONT_FAMILY_MONO}`;
    const fittedFooter = fitTextWithEllipsis(ctx, footerLine, textMaxWidth);
    ctx.fillText(fittedFooter, WALLPAPER_WIDTH / 2, cardY + cardHeight - 72);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Failed to encode lockscreen wallpaper PNG.'));
        }
      },
      'image/png',
      1.0
    );
  });
}

export async function downloadLockscreenWallpaper(
  options: LockscreenWallpaperOptions
): Promise<string> {
  const blob = await generateLockscreenWallpaperBlob(options);
  const url = URL.createObjectURL(blob);
  const safeName = (options.data.name || options.data.nameKr || 'eerum')
    .trim()
    .replace(/[^a-zA-Z0-9가-힣_-]/g, '_')
    .toLowerCase();
  const themeSuffix = options.theme || 'dark';
  const filename = `eerum-lockscreen-${safeName || 'card'}-${themeSuffix}.png`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return filename;
}
