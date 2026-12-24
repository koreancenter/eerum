import { CardData, CardFeatures, CardTheme, StoredCard } from '../types/card';
import { sanitizeHtml, escapeHtmlText } from './sanitizeHtml';
import { CARD_DATA } from '../constants/masterCardData';
import { APP_BASE_URL } from './cardSerializer';
import { getCurrentLocale } from '../hooks/useLocale';
import {
  getCardFontCssStack,
  getCardFontStylesheetLinks,
  resolveCardFont,
} from '../constants/cardFonts';
import { getSpecialSurfaceTheme } from '../constants/cardSurfaceThemes';
import { normalizeHexColor } from '../constants/templates';
import { deriveCardThemeHarmony } from './cardThemeHarmony';

export interface VCardOptions {
  includeRevision?: boolean;
  note?: string;
}

import { sanitizeExternalUrl } from './sanitizeUrl';

export type SocialChannel = 'linkedin' | 'instagram' | 'kakao';

/**
 * Normalizes a full URL or shorthand @handle / username for supported social channels
 * and validates it via sanitizeExternalUrl to block unsafe protocols.
 */
export function normalizeSocialUrl(
  raw: string | undefined,
  channel: SocialChannel
): string | null {
  const value = (raw || '').trim();
  if (!value) return null;

  if (/^https?:\/\//i.test(value)) {
    return sanitizeExternalUrl(value) || null;
  }

  const withoutAt = value.replace(/^@+/, '').trim();
  if (!withoutAt) return null;

  if (channel === 'instagram') {
    if (/^[a-zA-Z0-9._-]+$/.test(withoutAt)) {
      return sanitizeExternalUrl(`https://instagram.com/${withoutAt}`) || null;
    }
    return sanitizeExternalUrl(`https://${withoutAt}`) || null;
  }

  if (channel === 'linkedin') {
    if (withoutAt.includes('.')) {
      return sanitizeExternalUrl(`https://${withoutAt}`) || null;
    }
    return sanitizeExternalUrl(`https://www.linkedin.com/in/${withoutAt}`) || null;
  }

  if (channel === 'kakao') {
    if (withoutAt.includes('.')) {
      return sanitizeExternalUrl(`https://${withoutAt}`) || null;
    }
    return sanitizeExternalUrl(`https://open.kakao.com/o/${withoutAt}`) || null;
  }

  return null;
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const str = String(value ?? '').replace(/\0/g, '');
  // Guard against Excel formula injection on untrusted user strings
  const formulaSafe = /^[=+\-@\t\r]/.test(str) && !/^\+\d[\d\s\-().]*$/.test(str)
    ? `'${str}`
    : str;
  if (/[",\r\n]/.test(formulaSafe)) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

function escapeVCardValue(value: string): string {
  return value
    .replace(/\0/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export interface HtmlExportOptions {
  includeQr?: boolean;
  theme?: CardTheme;
  card_features?: CardFeatures;
}

export class CardExporter {
  /**
   * RFC-6350 / RFC-2426 Compliant vCard 3.0 String Generator
   */
  static toVCard(
    data: CardData = CARD_DATA,
    options: VCardOptions = { includeRevision: true }
  ): string {
    let name = (data.name || data.nameKr || '').replace(/[\r\n\0]+/g, ' ').trim();
    let nameEn = (data.nameEn || data.details?.en_name || '').replace(/[\r\n\0]+/g, ' ').trim();
    if (name.includes(',') && name.length > 2) {
      name = name.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    }
    if (nameEn.includes(',') && nameEn.length > 2) {
      nameEn = nameEn.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
    }

    const org = (data.organization || data.organizationKr || '').trim();
    const subOrg = (data.subOrg || data.details?.sub_org || '').trim();
    const title = (data.title || data.titleKr || '').trim();
    const phone = (data.phoneRaw || data.phone || '').replace(/[\r\n\0]+/g, '').trim();
    const email = (data.email || '').replace(/[\r\n\0]+/g, '').trim();
    const website = sanitizeExternalUrl(data.website) || '';
    const address = (data.addressKr || data.address_en || data.addressEn || '').trim();

    const displayName = name || nameEn || 'Digital Contact';
    const structuredName = name || nameEn || 'Contact';

    const lines: string[] = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${escapeVCardValue(displayName)}`,
      `N:${escapeVCardValue(structuredName)};;;;`,
    ];

    if (org) {
      lines.push(
        subOrg
          ? `ORG:${escapeVCardValue(org)};${escapeVCardValue(subOrg)}`
          : `ORG:${escapeVCardValue(org)}`
      );
    }
    if (title) lines.push(`TITLE:${escapeVCardValue(title)}`);
    if (phone) lines.push(`TEL;TYPE=CELL,VOICE:${escapeVCardValue(phone)}`);
    if (email) lines.push(`EMAIL;TYPE=INTERNET,PREF:${escapeVCardValue(email)}`);
    if (website) lines.push(`URL:${escapeVCardValue(website)}`);
    const linkedin = normalizeSocialUrl(data.linkedinUrl, 'linkedin');
    const instagram = normalizeSocialUrl(data.instagramUrl, 'instagram');
    const kakao = normalizeSocialUrl(data.kakaoUrl, 'kakao');
    if (linkedin) lines.push(`X-SOCIALPROFILE;TYPE=linkedin:${escapeVCardValue(linkedin)}`);
    if (instagram) lines.push(`X-SOCIALPROFILE;TYPE=instagram:${escapeVCardValue(instagram)}`);
    if (kakao) lines.push(`X-SOCIALPROFILE;TYPE=kakaotalk:${escapeVCardValue(kakao)}`);
    if (address) lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(address)};;;;`);

    const noteText = (options.note || '').trim();
    if (noteText) {
      lines.push(`NOTE:${escapeVCardValue(noteText)}`);
    }

    if (options.includeRevision) {
      lines.push(`REV:${new Date().toISOString()}`);
    }

    lines.push('END:VCARD');
    return lines.join('\r\n');
  }

  /**
   * Concatenates multiple StoredCards into a single RFC-2426 multi-contact vCard 3.0 payload,
   * preserving meeting context (`metAt`, `metLocation`, `memo`/`notes`) in the vCard NOTE field.
   */
  static toBatchVCard(cards: StoredCard[]): string {
    if (!Array.isArray(cards) || cards.length === 0) return '';
    const isEn = getCurrentLocale() === 'en';
    return cards
      .map((card) => {
        const memoText = (card.memo ?? card.notes ?? '').trim();
        const contextParts: string[] = [];
        if (card.metAt?.trim()) {
          contextParts.push(isEn ? `Met date: ${card.metAt.trim()}` : `만난 날짜: ${card.metAt.trim()}`);
        }
        if (card.metLocation?.trim()) {
          contextParts.push(isEn ? `Met at: ${card.metLocation.trim()}` : `만난 장소: ${card.metLocation.trim()}`);
        }
        if (memoText) contextParts.push(memoText);
        return this.toVCard(card.data, {
          includeRevision: true,
          note: contextParts.join('\n'),
        });
      })
      .join('\r\n');
  }

  /**
   * Triggers browser download of a single multi-contact .vcf file for all given cards
   */
  static downloadBatchVCard(cards: StoredCard[], filename?: string): number {
    if (!Array.isArray(cards) || cards.length === 0) return 0;
    const vcardContent = this.toBatchVCard(cards);
    if (!vcardContent) return 0;

    const blob = new Blob([vcardContent], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = new Date().toISOString().split('T')[0];
    link.download = filename || `eerum-contacts-${dateStamp}.vcf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return cards.length;
  }

  /**
   * Triggers browser download of RFC-compliant .vcf card file
   */
  static downloadVCard(data: CardData = CARD_DATA): void {
    const vcardContent = this.toVCard(data);
    const blob = new Blob([vcardContent], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeFilename = (data.name || data.nameKr || 'contact')
      .replace(/[^a-zA-Z0-9가-힣_-]/g, '_')
      .toLowerCase();
    link.download = `${safeFilename}.vcf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  /**
   * Builds an Excel-friendly UTF-8 BOM CSV string for vault contacts.
   */
  static toCsv(cards: StoredCard[]): string {
    if (!Array.isArray(cards) || cards.length === 0) return '';
    const isEn = getCurrentLocale() === 'en';
    const headers = isEn
      ? [
          'Name',
          'English Name',
          'Organization',
          'English Organization',
          'Title',
          'English Title',
          'Phone',
          'Email',
          'Website',
          'LinkedIn',
          'Instagram',
          'KakaoTalk',
          'Address',
          'Category',
          'Met Date',
          'Met Location',
          'Memo',
        ]
      : [
          '성명',
          '영문 성명',
          '소속',
          '영문 소속',
          '직함',
          '영문 직함',
          '연락처',
          '이메일',
          '웹사이트',
          '링크드인',
          '인스타그램',
          '카카오톡',
          '주소',
          '카테고리',
          '만난 날짜',
          '만난 장소',
          '메모',
        ];

    const rows = cards.map((card) => {
      const d = card.data;
      return [
        d.name || d.nameKr || '',
        d.nameEn || d.details?.en_name || '',
        d.organizationKr || d.organization || '',
        d.organization || '',
        d.titleKr || d.title || '',
        d.title || '',
        d.phone || d.phoneRaw || '',
        d.email || '',
        sanitizeExternalUrl(d.website) || '',
        normalizeSocialUrl(d.linkedinUrl, 'linkedin') || '',
        normalizeSocialUrl(d.instagramUrl, 'instagram') || '',
        normalizeSocialUrl(d.kakaoUrl, 'kakao') || '',
        d.addressKr || d.address_en || d.addressEn || '',
        card.category || '',
        card.metAt || '',
        card.metLocation || '',
        card.memo ?? card.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  }

  /**
   * Triggers browser download of an Excel-compatible UTF-8 BOM CSV file.
   */
  static downloadCsv(cards: StoredCard[], filename?: string): number {
    if (!Array.isArray(cards) || cards.length === 0) return 0;
    const csvContent = this.toCsv(cards);
    if (!csvContent) return 0;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateStamp = new Date().toISOString().split('T')[0];
    link.download = filename || `eerum-contacts-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return cards.length;
  }

  /**
   * Compiles portable, single-file HTML bundle with embedded dark mode styling and QR connection
   */
  static toStandaloneHtml(
    data: CardData,
    theme: CardTheme = 'pure_white',
    options: HtmlExportOptions = {}
  ): string {
    const primaryName = (data.name || data.nameKr || '').trim();
    const subName = (data.nameEn || data.details?.en_name || '').trim();

    const primaryOrg = (data.organization || data.organizationKr || '').trim();
    const rawSubOrg = (data.organization && data.organizationKr ? data.organizationKr : '').trim();
    const subOrgLabel =
      rawSubOrg && rawSubOrg.toLowerCase() !== primaryOrg.toLowerCase() ? rawSubOrg : '';

    const primaryTitle = (data.title || data.titleKr || '').trim();
    const rawSubTitle = (data.title && data.titleKr ? data.titleKr : '').trim();
    const subTitle =
      rawSubTitle && rawSubTitle.toLowerCase() !== primaryTitle.toLowerCase() ? rawSubTitle : '';

    const isEn = getCurrentLocale() === 'en';
    const vcardString = this.toVCard(data);
    const vcardEncoded = encodeURIComponent(vcardString);
    const nameTitlePart = subName
      ? `${escapeHtmlText(primaryName)} (${escapeHtmlText(subName)})`
      : escapeHtmlText(primaryName);
    const pageTitle = primaryOrg
      ? `${nameTitlePart} — ${escapeHtmlText(primaryOrg)}`
      : nameTitlePart;
    const summaryLabel = escapeHtmlText(
      [data.organizationKr || primaryOrg, data.titleKr || primaryTitle, primaryName]
        .filter(Boolean)
        .join(' ')
    );
    const pageDesc = isEn
      ? `Digital business card of ${summaryLabel}.`
      : `${summaryLabel}의 디지털 명함입니다.`;
    const resolvedSafeWebsite = sanitizeExternalUrl(data.website) || 'https://eerum.goguma.app/card/master';
    const officialUrl = escapeHtmlText(resolvedSafeWebsite);
    const safePhoneHref = escapeHtmlText((data.phoneRaw || '').replace(/[^0-9+]/g, ''));
    const cleanEmail = (data.email || '').replace(/[\r\n\0<>"'\s]/g, '').trim();
    const safeEmailHref = escapeHtmlText(cleanEmail);
    const resolvedSafeWhatsapp = sanitizeExternalUrl(data.whatsappUrl);
    const safeWhatsappUrl = resolvedSafeWhatsapp ? escapeHtmlText(resolvedSafeWhatsapp) : '';
    const safeLinkedinUrl = (() => {
      const normalized = normalizeSocialUrl(data.linkedinUrl, 'linkedin');
      return normalized ? escapeHtmlText(normalized) : '';
    })();
    const safeInstagramUrl = (() => {
      const normalized = normalizeSocialUrl(data.instagramUrl, 'instagram');
      return normalized ? escapeHtmlText(normalized) : '';
    })();
    const safeKakaoUrl = (() => {
      const normalized = normalizeSocialUrl(data.kakaoUrl, 'kakao');
      return normalized ? escapeHtmlText(normalized) : '';
    })();
    const safeDownloadName = escapeHtmlText(
      (data.name || data.nameKr || 'card').replace(/[^a-zA-Z0-9가-힣_-]/g, '_').toLowerCase()
    );

    const themeColors: Record<string, { bg: string; text: string; textSec: string; border: string; accent: string }> = {
      pure_white: { bg: '#F5F2EC', text: '#1C1B1A', textSec: '#787571', border: 'rgba(28,27,26,0.10)', accent: '#1C1B1A' },
      sumi_ink: { bg: '#0A0A0B', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#FAFAFA' },
      warm_paper: { bg: '#F5F5F4', text: '#121214', textSec: '#52525B', border: 'rgba(0,0,0,0.06)', accent: '#121214' },
      deep_forest: { bg: '#0D1914', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#E4E4E7' },
      classic_navy: { bg: '#0B101B', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#E4E4E7' },
      sand: { bg: '#F5F5F4', text: '#121214', textSec: '#52525B', border: 'rgba(0,0,0,0.06)', accent: '#121214' },
      cotton: { bg: '#F5F2EC', text: '#1C1B1A', textSec: '#787571', border: 'rgba(28,27,26,0.10)', accent: '#1C1B1A' },
      obsidian: { bg: '#121214', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#FAFAFA' },
      titanium: { bg: '#18181B', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#A1A1AA' },
      navy: { bg: '#0B101B', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#E4E4E7' },
      emerald: { bg: '#0D1914', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#E4E4E7' },
      slate: { bg: '#121214', text: '#FAFAFA', textSec: '#A1A1AA', border: 'rgba(255,255,255,0.10)', accent: '#A1A1AA' },
    };

    const targetTheme = options.theme || theme;
    const specialSurface = getSpecialSurfaceTheme(targetTheme);
    const customBgHex = normalizeHexColor(options.card_features?.custom_bg_color);
    const customAccentHex = normalizeHexColor(options.card_features?.accent_color);

    const baseTheme =
      specialSurface && !customBgHex
        ? {
            bg: specialSurface.canvasHex,
            text: specialSurface.accent,
            textSec: specialSurface.isLight ? 'rgba(28,27,26,0.68)' : 'rgba(250,250,250,0.70)',
            border: specialSurface.isLight ? 'rgba(28,27,26,0.16)' : 'rgba(255,255,255,0.16)',
            accent: specialSurface.accent,
            isLight: specialSurface.isLight,
          }
        : {
            ...(themeColors[targetTheme] || themeColors.pure_white),
            bg: customBgHex || (themeColors[targetTheme] || themeColors.pure_white).bg,
            isLight:
              targetTheme === 'pure_white' ||
              targetTheme === 'warm_paper' ||
              targetTheme === 'sand' ||
              targetTheme === 'cotton',
          };

    const harmonized =
      customBgHex || customAccentHex
        ? deriveCardThemeHarmony(
            customAccentHex || (customBgHex ? undefined : baseTheme.accent),
            baseTheme.isLight,
            baseTheme.bg
          )
        : null;

    const selectedTheme = harmonized
      ? {
          bg: baseTheme.bg,
          text: harmonized.textPrimary,
          textSec: harmonized.textSecondary,
          border: harmonized.borderColor,
          accent: customAccentHex || harmonized.accent,
        }
      : {
          bg: baseTheme.bg,
          text: baseTheme.text,
          textSec: baseTheme.textSec,
          border: baseTheme.border,
          accent: baseTheme.accent,
        };

    const cardSurfaceInlineCss = (
      specialSurface && !customBgHex
        ? specialSurface.exportCss
        : `background-color: ${selectedTheme.bg};`
    ).replace(/"/g, '&quot;');

    const flipToBackLabel = isEn ? 'Flip to Back' : '뒷면 회전';
    const flipToFrontLabel = isEn ? 'Flip to Front' : '앞면 회전';
    const copiedAlertMsg = isEn ? 'Card link copied to clipboard.' : '명함 링크가 클립보드에 복사되었습니다.';
    const shareTextMsg = isEn
      ? `Digital business card of ${[data.organizationKr || primaryOrg, data.titleKr || primaryTitle, data.name || ''].filter(Boolean).join(' ')}.`
      : `${data.organizationKr || ''} ${data.titleKr || ''} ${data.name || ''}의 디지털 명함입니다.`;

    const fontPreset = resolveCardFont(options.card_features?.font_family);
    const customFontStack = getCardFontCssStack(fontPreset.id);
    const defaultFontStack = `'Pretendard', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'`;
    const tailwindFontSans = customFontStack
      ? JSON.stringify(
          customFontStack
            .split(',')
            .map((part) => part.trim().replace(/^['"]|['"]$/g, ''))
            .filter(Boolean)
        )
      : `[${defaultFontStack}]`;
    const fontLinkUrls =
      fontPreset.id === 'default'
        ? [
            'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css',
          ]
        : Array.from(
            new Set([
              ...getCardFontStylesheetLinks(fontPreset.id),
              ...(fontPreset.group === 'en'
                ? [
                    'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
                  ]
                : []),
            ])
          );
    const fontStylesheetTags = fontLinkUrls
      .map(
        (href) =>
          `  <link rel="stylesheet" crossorigin href="${escapeHtmlText(href)}" />`
      )
      .join('\n');

    return `<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'ko'}" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <title>${pageTitle}</title>
  <meta name="description" content="${pageDesc}">
  <meta property="og:title" content="${pageTitle}">
  <meta property="og:description" content="${pageDesc}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${officialUrl}">

  <!-- Tailwind CSS CDN -->
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      darkMode: 'class',
      theme: {
        extend: {
          fontFamily: {
            sans: ${tailwindFontSans},
          }
        }
      }
    }
  </script>
${fontStylesheetTags}
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>

  <style>
    .perspective-1200 { perspective: 1200px; }
    .transform-style-3d { transform-style: preserve-3d; }
    .backface-hidden { backface-visibility: hidden; -webkit-backface-visibility: hidden; }
    .rotate-y-180 { transform: rotateY(180deg); }
  </style>
</head>
<body class="bg-[#0A0A0B] text-neutral-100 min-h-screen flex flex-col justify-between items-center selection:bg-neutral-100 selection:text-neutral-900 font-sans">

  <!-- Minimalist Brand Header -->
  <header class="w-full border-b border-white/10 bg-[#0A0A0B]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between no-print">
    <div class="flex items-center gap-2">
      <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
      <span class="text-xs font-semibold tracking-widest uppercase text-white/80">EERUM DIGITAL PASS</span>
    </div>
    <div class="text-[11px] font-mono text-zinc-400">
      <span>${escapeHtmlText(primaryOrg || 'KOREAN CENTER')}</span>
    </div>
  </header>

  <!-- Main Viewport -->
  <main class="flex-1 flex flex-col items-center justify-center p-4 max-w-xl w-full">
    
    <div class="flex items-center justify-between w-full max-w-[360px] sm:max-w-[400px] mb-3 no-print text-xs text-zinc-400">
      <span class="text-[11px] font-mono text-zinc-400 uppercase tracking-widest">DIGITAL PASS</span>
      <button id="flip-btn" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#121214] border border-white/10 hover:bg-white/10 hover:text-white transition-colors cursor-pointer text-xs">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
        <span>${flipToBackLabel}</span>
      </button>
    </div>

    <!-- 3D Card Object Canvas -->
    <div class="w-full max-w-[360px] sm:max-w-[400px] perspective-1200 cursor-pointer select-none" id="card-wrapper">
      <div id="card-inner" class="relative w-full aspect-[5/8] rounded-2xl transform-style-3d transition-transform duration-700 shadow-2xl" style="${cardSurfaceInlineCss} border: 1px solid ${selectedTheme.border}; color: ${selectedTheme.text};">
        
        <!-- CARD FRONT -->
        <div class="absolute inset-0 w-full h-full p-6 sm:p-7 flex flex-col justify-between backface-hidden rounded-2xl overflow-hidden" style="${cardSurfaceInlineCss} color: ${selectedTheme.text};">
          <div>
            ${subOrgLabel && subOrgLabel !== primaryOrg ? `<p class="text-[10px] tracking-tight font-medium" style="color: ${selectedTheme.textSec};">${escapeHtmlText(subOrgLabel)}</p>` : ''}
            ${primaryOrg ? `<h2 class="text-sm font-semibold tracking-tight">${escapeHtmlText(primaryOrg)}</h2>` : ''}
            ${data.subOrg && data.subOrg.trim() !== primaryOrg && data.subOrg.trim() !== subOrgLabel ? `<p class="text-[9px] font-semibold tracking-[0.2em] uppercase mt-0.5" style="color: ${selectedTheme.textSec};">${escapeHtmlText(data.subOrg)}</p>` : ''}
          </div>

          <div class="my-auto py-4 space-y-1">
            <h1 class="text-2xl sm:text-3xl font-bold tracking-tight">${escapeHtmlText(primaryName)}</h1>
            ${subName && subName !== primaryName ? `<p class="text-xs font-mono tracking-wider" style="color: ${selectedTheme.textSec};">${escapeHtmlText(subName)}</p>` : ''}
            ${primaryTitle ? `<p class="text-xs pt-1 font-medium">${escapeHtmlText(primaryTitle)}${subTitle && subTitle !== primaryTitle ? ` <span style="color: ${selectedTheme.textSec};">(${escapeHtmlText(subTitle)})</span>` : ''}</p>` : ''}
          </div>

          <div class="space-y-2 pt-4 text-xs" style="border-top: 1px solid ${selectedTheme.border};">
            <div class="flex items-center justify-between">
              <span class="font-mono text-[10px]" style="color: ${selectedTheme.textSec};">MOBILE</span>
              <a href="tel:${safePhoneHref}" class="hover:opacity-75 transition-opacity">${escapeHtmlText(data.phone || '')}</a>
            </div>
            <div class="flex items-center justify-between">
              <span class="font-mono text-[10px]" style="color: ${selectedTheme.textSec};">EMAIL</span>
              <a href="mailto:${safeEmailHref}" class="hover:opacity-75 transition-opacity">${escapeHtmlText(data.email || '')}</a>
            </div>
            <div class="flex items-center justify-between">
              <span class="font-mono text-[10px]" style="color: ${selectedTheme.textSec};">WEB</span>
              <a href="${officialUrl}" target="_blank" rel="noopener noreferrer" class="hover:opacity-75 transition-opacity font-medium">${escapeHtmlText(data.websiteDisplay || '')}</a>
            </div>
          </div>
        </div>

        <!-- CARD BACK -->
        <div class="absolute inset-0 w-full h-full p-6 sm:p-7 flex flex-col justify-between backface-hidden rotate-y-180 rounded-2xl overflow-hidden" style="${cardSurfaceInlineCss} color: ${selectedTheme.text};">
          <div class="my-auto text-center space-y-2">
            <h2 class="text-lg sm:text-xl font-semibold tracking-[0.14em] uppercase">${escapeHtmlText(data.backTitle || primaryOrg || 'EERUM')}</h2>
            <p class="text-[10px] font-medium uppercase tracking-[0.24em]" style="color: ${selectedTheme.textSec};">${escapeHtmlText(data.backSubtitle || data.backTagline || 'ON-DEVICE DIGITAL CARD')}</p>
          </div>

          <div class="pt-4 flex flex-col items-center text-center space-y-2" style="border-top: 1px solid ${selectedTheme.border};">
            <div id="qrcode-container" class="p-2 bg-[#FAFAFA] border border-black/5 rounded-xl shadow-md w-20 h-20 flex items-center justify-center"></div>
            <p class="font-mono text-[9px]" style="color: ${selectedTheme.textSec};">SCAN TO CONNECT</p>
            <p class="text-xs font-medium">${escapeHtmlText(data.websiteDisplay || '')}</p>
          </div>
        </div>

      </div>
    </div>

    <!-- Centered Action Dock -->
    <div class="w-full max-w-[360px] sm:max-w-[400px] mt-4 flex items-center justify-center flex-wrap gap-2 text-neutral-400 no-print">
      <a href="data:text/vcard;charset=utf-8,${vcardEncoded}" download="${safeDownloadName}.vcf" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'Save to Contacts' : '주소록에 연락처 저장'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"></path></svg>
      </a>
      <a href="tel:${safePhoneHref}" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'Call' : '전화 걸기'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"></path></svg>
      </a>
      ${safeWhatsappUrl ? `<a href="${safeWhatsappUrl}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'WhatsApp Chat' : 'WhatsApp 대화'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"></path></svg>
      </a>` : ''}
      ${safeLinkedinUrl ? `<a href="${safeLinkedinUrl}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="LinkedIn">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 8a6 6 0 016 6v7h-4v-7a2 2 0 00-2-2 2 2 0 00-2 2v7h-4v-7a6 6 0 016-6zM2 9h4v12H2z"></path><circle cx="4" cy="4" r="2" stroke-width="2"></circle></svg>
      </a>` : ''}
      ${safeInstagramUrl ? `<a href="${safeInstagramUrl}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="Instagram">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><rect width="20" height="20" x="2" y="2" rx="5" ry="5" stroke-width="2"></rect><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" stroke-width="2"></line></svg>
      </a>` : ''}
      ${safeKakaoUrl ? `<a href="${safeKakaoUrl}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'KakaoTalk' : '카카오톡'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7.9 20A9 9 0 104 16.1L2 22Z"></path></svg>
      </a>` : ''}
      <a href="mailto:${safeEmailHref}" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'Send Email' : '이메일 보내기'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>
      </a>
      <a href="${officialUrl}" target="_blank" rel="noopener noreferrer" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors" title="${isEn ? 'Official Website' : '공식 웹사이트'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9"></path></svg>
      </a>
      <button id="share-btn" class="p-2.5 rounded-xl bg-neutral-900 border border-neutral-800 hover:text-white hover:border-neutral-700 transition-colors cursor-pointer" title="${isEn ? 'Share Link' : '링크 공유'}">
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z"></path></svg>
      </button>
    </div>

  </main>

  <footer class="py-6 px-4 text-center text-[11px] text-neutral-400 no-print">
    <p>© ${new Date().getFullYear()} ${escapeHtmlText(data.organization || '')}. Distributed via Self-Hosted Digital Pass.</p>
  </footer>

  <script>
    let isFlipped = false;
    const cardInner = document.getElementById('card-inner');
    const cardWrapper = document.getElementById('card-wrapper');
    const flipBtn = document.getElementById('flip-btn');

    function toggleFlip() {
      isFlipped = !isFlipped;
      cardInner.style.transform = isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)';
      flipBtn.querySelector('span').textContent = isFlipped ? ${JSON.stringify(flipToFrontLabel)} : ${JSON.stringify(flipToBackLabel)};
    }

    cardWrapper.addEventListener('click', toggleFlip);
    flipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFlip();
    });

    document.getElementById('share-btn').addEventListener('click', async (e) => {
      e.stopPropagation();
      const shareData = {
        title: ${JSON.stringify(`${data.name || ''} — ${data.organization || ''}`).replace(/</g, '\\u003c')},
        text: ${JSON.stringify(shareTextMsg).replace(/</g, '\\u003c')},
        url: window.location.href
      };
      if (navigator.share) {
        try { await navigator.share(shareData); } catch (err) {}
      } else if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(window.location.href);
        const btn = document.getElementById('share-btn');
        if (btn) {
          btn.setAttribute('title', ${JSON.stringify(copiedAlertMsg).replace(/</g, '\\u003c')});
        }
      }
    });

    window.addEventListener('DOMContentLoaded', () => {
      if (window.QRCode) {
        new QRCode(document.getElementById("qrcode-container"), {
          text: ${JSON.stringify(resolvedSafeWebsite).replace(/</g, '\\u003c')},
          width: 72,
          height: 72,
          colorDark : "#0a0a0c",
          colorLight : "#ffffff",
          correctLevel : QRCode.CorrectLevel.M
        });
      }
    });
  </script>
</body>
</html>`;
  }
}

export const generateVCard = (data: CardData = CARD_DATA, options?: VCardOptions): string =>
  CardExporter.toVCard(data, options);
export const downloadVCard = (data: CardData = CARD_DATA): void => CardExporter.downloadVCard(data);
export const generateBatchVCard = (cards: StoredCard[]): string => CardExporter.toBatchVCard(cards);
export const downloadBatchVCard = (cards: StoredCard[], filename?: string): number =>
  CardExporter.downloadBatchVCard(cards, filename);
export const generateCsv = (cards: StoredCard[]): string => CardExporter.toCsv(cards);
export const downloadCsv = (cards: StoredCard[], filename?: string): number =>
  CardExporter.downloadCsv(cards, filename);
export const generateStandaloneHtml = (
  data: CardData,
  theme: CardTheme = 'pure_white',
  options?: HtmlExportOptions
): string => CardExporter.toStandaloneHtml(data, theme, options);
