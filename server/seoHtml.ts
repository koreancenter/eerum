import type { StoredCard } from '../src/types/card.ts';
import { isPlatformDomain, normalizeQueryToken } from '../src/types/api.ts';
import { INITIAL_CARDS } from '../src/constants/sampleCards.ts';
import {
  ABOUT_FAQS_KO,
  BUSINESS_INFO_ROWS,
  CONTACT_EMAIL,
  CORE_FEATURES_KO,
  DEVELOPED_APPS,
  LICENSE_COPYRIGHT_LINE,
  LICENSE_INTRO_KO,
  LICENSE_PERMITTED_KO,
  LICENSE_PROHIBITED_KO,
  LICENSE_WARRANTY_KO,
  OPEN_SOURCE_LICENSES,
  PRIVACY_SECTIONS_KO,
  PUBLIC_INFO_SEO_META,
  RELATED_NETWORK_SITES,
  TERMS_SECTIONS_KO,
  type PublicInfoRoute,
} from '../src/constants/publicInfoContent.ts';
import type { CardStorageAdapter } from './storageTypes.ts';

export const DEFAULT_SEO_LASTMOD = '2026-12-13';

const PUBLIC_INFO_ROUTES = new Set<string>(['about', 'privacy', 'terms', 'licenses', 'business']);

const RESERVED_SPA_ROUTES = new Set([
  'vault',
  'scan',
  'my-card',
  'settings',
]);

const RESERVED_INFRA_ROUTES = new Set([
  'api',
  'card',
  'about',
  'privacy',
  'terms',
  'licenses',
  'business',
  'index.html',
  'robots.txt',
  'sitemap.xml',
  'manifest.webmanifest',
  'sw.js',
  'assets',
  'favicon.ico',
  'icon.svg',
  'apple-touch-icon.png',
  'og-card.png',
]);

export function normalizeBaseDomain(raw?: string | null): string {
  const cleaned = normalizeQueryToken(raw, 255);
  return cleaned || 'eerum.goguma.app';
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/<\/script/gi, '<\\/script');
}

function normalizeCustomDomainHost(domain?: string | null): string | null {
  if (!domain || typeof domain !== 'string') return null;
  const cleaned = domain
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '');
  return cleaned || null;
}

export function buildRobotsTxt(baseDomain?: string | null): string {
  const cleanDomain = normalizeBaseDomain(baseDomain);
  return `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://${cleanDomain}/sitemap.xml\n`;
}

export function buildSitemapXml(
  baseDomain?: string | null,
  cards: StoredCard[] = []
): string {
  const cleanDomain = normalizeBaseDomain(baseDomain);
  const entries = new Map<string, { loc: string; lastmod: string; changefreq: string; priority: string }>();

  entries.set('/', {
    loc: `https://${cleanDomain}/`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'daily',
    priority: '1.0',
  });

  entries.set('/about', {
    loc: `https://${cleanDomain}/about`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'weekly',
    priority: '0.9',
  });

  entries.set('/privacy', {
    loc: `https://${cleanDomain}/privacy`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'monthly',
    priority: '0.6',
  });

  entries.set('/terms', {
    loc: `https://${cleanDomain}/terms`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'monthly',
    priority: '0.5',
  });

  entries.set('/licenses', {
    loc: `https://${cleanDomain}/licenses`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'monthly',
    priority: '0.4',
  });

  entries.set('/business', {
    loc: `https://${cleanDomain}/business`,
    lastmod: DEFAULT_SEO_LASTMOD,
    changefreq: 'monthly',
    priority: '0.5',
  });

  for (const card of cards) {
    const slug = typeof card.slug === 'string' ? card.slug.trim().toLowerCase() : '';
    if (!slug || !/^[a-z0-9_-]{1,100}$/.test(slug)) continue;
    const key = `/card/${slug}`;
    if (entries.has(key)) continue;

    const rawDate = (card.updatedAt || card.updated_at || card.createdAt || '').slice(0, 10);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : DEFAULT_SEO_LASTMOD;
    entries.set(key, {
      loc: `https://${cleanDomain}/card/${slug}`,
      lastmod: validDate,
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  const urlsXml = Array.from(entries.values())
    .map(
      (entry) => `  <url>
    <loc>${escapeHtml(entry.loc)}</loc>
    <lastmod>${escapeHtml(entry.lastmod)}</lastmod>
    <changefreq>${escapeHtml(entry.changefreq)}</changefreq>
    <priority>${escapeHtml(entry.priority)}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

function replaceMetaContent(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): string {
  const escaped = escapeHtml(content);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${attrName}="${attrValue}"[^>]*\\scontent=")([^"]*)("[^>]*>)`,
    'i'
  );
  if (pattern.test(html)) {
    return html.replace(pattern, `$1${escaped}$3`);
  }
  return html;
}

function replaceOrRemoveCanonical(html: string, canonicalUrl: string | null): string {
  const pattern = /<link\s+[^>]*rel="canonical"[^>]*>\s*/i;
  if (!canonicalUrl) {
    return html.replace(pattern, '');
  }
  const tag = `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />\n    `;
  if (pattern.test(html)) {
    return html.replace(pattern, tag);
  }
  return html.replace('</head>', `    ${tag}</head>`);
}

function removeHreflangAlternates(html: string): string {
  return html.replace(/<link\s+[^>]*rel="alternate"\s+[^>]*hreflang="[^"]+"[^>]*>\s*/gi, '');
}

function replaceHreflangAlternates(html: string, canonicalUrl: string): string {
  const cleaned = removeHreflangAlternates(html);
  const tags =
    `<link rel="alternate" hreflang="ko" href="${escapeHtml(canonicalUrl)}" />\n` +
    `    <link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />\n    `;
  return cleaned.replace('</head>', `    ${tags}</head>`);
}

function injectHeadMetaBeforeClose(html: string, metaTag: string): string {
  return html.replace('</head>', `    ${metaTag}\n  </head>`);
}

function removeOgImageDimensions(html: string): string {
  return html
    .replace(/<meta\s+[^>]*property="og:image:width"[^>]*>\s*/gi, '')
    .replace(/<meta\s+[^>]*property="og:image:height"[^>]*>\s*/gi, '');
}

function resolvePublicCardOgImage(card: StoredCard, baseDomain: string): { url: string; isDefaultCard: boolean } {
  const candidates = [
    card.front_image_url,
    card.photo_url,
    card.scannedImage,
    card.card_features?.custom_bg_image,
  ];
  for (const candidate of candidates) {
    if (typeof candidate === 'string') {
      const trimmed = candidate.trim();
      if (/^https:\/\/[^\s"'<>]+$/i.test(trimmed)) {
        return { url: trimmed, isDefaultCard: false };
      }
    }
  }
  return { url: `https://${baseDomain}/og-card.png`, isDefaultCard: true };
}

function replaceJsonLd(html: string, jsonLdObject: unknown | null): string {
  const startMarker = '<!-- SSR_JSONLD_START -->';
  const endMarker = '<!-- SSR_JSONLD_END -->';
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return html;
  }

  const replacementBody = jsonLdObject
    ? `\n    <script type="application/ld+json">\n${serializeJsonLd(jsonLdObject)}\n    </script>\n    `
    : '\n    ';

  return (
    html.slice(0, startIdx + startMarker.length) +
    replacementBody +
    html.slice(endIdx)
  );
}

function replaceSsrContentShell(html: string, innerMarkup: string): string {
  const startMarker = '<!-- SSR_CONTENT_START -->';
  const endMarker = '<!-- SSR_CONTENT_END -->';
  const startIdx = html.indexOf(startMarker);
  const endIdx = html.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return html;
  }

  return (
    html.slice(0, startIdx + startMarker.length) +
    '\n      ' +
    innerMarkup +
    '\n      ' +
    html.slice(endIdx)
  );
}

function buildPublicCardDetails(card: StoredCard, baseDomain: string, matchedCustomHost: string | null) {
  const data = card.data || ({} as StoredCard['data']);
  const namePrimary = (data.nameKr || data.name || card.slug || '디지털 명함').trim();
  const nameEn = (data.nameEn || (data.name !== namePrimary ? data.name : '') || '').trim();
  const fullName =
    nameEn && nameEn.toLowerCase() !== namePrimary.toLowerCase()
      ? `${namePrimary} (${nameEn})`
      : namePrimary;

  const org = (data.organizationKr || data.organization || '').trim();
  const role = (data.titleKr || data.title || '').trim();
  const address = (data.addressKr || data.addressEn || data.address_en || '').trim();
  const slug = (card.slug || card.id || 'card').trim().toLowerCase();

  const cardCustomHost = normalizeCustomDomainHost(card.customDomain);
  const hasRealCustomDomain =
    cardCustomHost !== null && !isPlatformDomain(cardCustomHost, baseDomain);

  const canonicalUrl = matchedCustomHost
    ? `https://${matchedCustomHost}/`
    : hasRealCustomDomain && cardCustomHost
      ? `https://${cardCustomHost}/`
      : `https://${baseDomain}/card/${slug}`;

  const titleSegments = [namePrimary, org].filter(Boolean);
  const pageTitle = `${titleSegments.join(' · ')} — eerum 이룸`;

  const descSegments = [fullName, org, role, 'eerum 디지털 명함 · QR 공유 · 연락처 저장'].filter(Boolean);
  const pageDesc = descSegments.join(' · ').slice(0, 158);

  return {
    namePrimary,
    nameEn,
    fullName,
    org,
    role,
    address,
    slug,
    canonicalUrl,
    pageTitle,
    pageDesc,
  };
}

function buildCardSsrHtmlShell(
  card: StoredCard,
  details: ReturnType<typeof buildPublicCardDetails>
): string {
  const data = card.data || ({} as StoredCard['data']);
  const websiteRaw = (data.website || '').trim();
  const websiteSafe = /^https?:\/\//i.test(websiteRaw) ? websiteRaw : '';
  const phone = (data.phone || '').trim();
  const email = (data.email || '').trim();

  return `<div id="app-prerender-skeleton" style="min-height:100vh;min-height:100dvh;width:100%;background-color:var(--app-bg);color:var(--app-text);display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
        <header style="height:49px;border-bottom:1px solid var(--app-border);display:flex;align-items:center;justify-content:center;padding:0 16px;box-sizing:border-box;">
          <span style="font-size:12px;color:var(--app-text-muted);letter-spacing:0.12em;text-transform:uppercase;font-weight:500;">eerum</span>
        </header>
        <main style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px 16px;box-sizing:border-box;">
          <article style="width:100%;max-width:520px;border-radius:16px;background:var(--app-surface);border:1px solid var(--app-border);padding:28px 24px;box-sizing:border-box;text-align:left;">
            ${details.org ? `<p style="font-size:12px;letter-spacing:0.08em;color:var(--app-text-muted);margin:0 0 10px;">${escapeHtml(details.org)}</p>` : ''}
            <h1 style="font-size:26px;font-weight:600;color:var(--app-text);margin:0 0 6px;line-height:1.3;">${escapeHtml(details.fullName)}</h1>
            ${details.role ? `<p style="font-size:14px;color:var(--app-text-muted);margin:0 0 18px;">${escapeHtml(details.role)}</p>` : ''}
            <dl style="margin:0;padding-top:14px;border-top:1px solid var(--app-border);font-size:13px;line-height:1.8;color:var(--app-text-muted);">
              ${phone ? `<div><dt style="display:inline;font-weight:600;color:var(--app-text);">Tel. </dt><dd style="display:inline;margin:0;">${escapeHtml(phone)}</dd></div>` : ''}
              ${email ? `<div><dt style="display:inline;font-weight:600;color:var(--app-text);">Email. </dt><dd style="display:inline;margin:0;">${escapeHtml(email)}</dd></div>` : ''}
              ${details.address ? `<div><dt style="display:inline;font-weight:600;color:var(--app-text);">Address. </dt><dd style="display:inline;margin:0;">${escapeHtml(details.address)}</dd></div>` : ''}
              ${websiteSafe ? `<div><dt style="display:inline;font-weight:600;color:var(--app-text);">Web. </dt><dd style="display:inline;margin:0;"><a href="${escapeHtml(websiteSafe)}" rel="noopener noreferrer" style="color:var(--app-text);">${escapeHtml(websiteSafe)}</a></dd></div>` : ''}
            </dl>
          </article>
        </main>
        <footer style="min-height:49px;border-top:1px solid var(--app-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;padding:10px 24px;box-sizing:border-box;">
          <a href="/" style="font-size:11px;color:var(--app-text-muted);text-decoration:none;letter-spacing:0.08em;">eerum · Net to Dot Movement</a>
          <nav aria-label="안내 및 약관" style="display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--app-text-muted);">
            <a href="/about" style="color:var(--app-text-muted);text-decoration:none;">앱 소개</a>
            <a href="/privacy" style="color:var(--app-text-muted);text-decoration:none;">개인정보처리방침</a>
            <a href="/terms" style="color:var(--app-text-muted);text-decoration:none;">이용약관</a>
            <a href="/licenses" style="color:var(--app-text-muted);text-decoration:none;">라이선스 · 오픈소스</a>
            <a href="/business" style="color:var(--app-text-muted);text-decoration:none;">개발자 정보</a>
          </nav>
        </footer>
      </div>`;
}

function buildInfoPageJsonLd(route: PublicInfoRoute, cleanBaseDomain: string) {
  const meta = PUBLIC_INFO_SEO_META[route];
  const pageUrl = `https://${cleanBaseDomain}/${route}`;
  const breadcrumb = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'eerum 이룸',
        item: `https://${cleanBaseDomain}/`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: meta.breadcrumbKo,
        item: pageUrl,
      },
    ],
  };

  if (route === 'about') {
    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'AboutPage',
          '@id': `${pageUrl}#webpage`,
          url: pageUrl,
          name: meta.titleKo,
          description: meta.descriptionKo,
          inLanguage: 'ko',
          isPartOf: { '@id': `https://${cleanBaseDomain}/#website` },
          about: { '@id': `https://${cleanBaseDomain}/#webapp` },
        },
        {
          '@type': 'FAQPage',
          '@id': `${pageUrl}#faq`,
          mainEntity: ABOUT_FAQS_KO.map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
        breadcrumb,
      ],
    };
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: meta.titleKo,
        description: meta.descriptionKo,
        inLanguage: 'ko',
        isPartOf: { '@id': `https://${cleanBaseDomain}/#website` },
      },
      breadcrumb,
    ],
  };
}

function buildInfoPageSsrShell(route: PublicInfoRoute): string {
  const commonHeader = `<header style="min-height:49px;border-bottom:1px solid var(--app-border);display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 24px;box-sizing:border-box;overflow-x:auto;">
          <a href="/" style="font-size:14px;font-weight:700;color:var(--app-text);text-decoration:none;white-space:nowrap;">eerum</a>
          <nav aria-label="공개 안내 이동" style="display:flex;align-items:center;gap:14px;font-size:12px;white-space:nowrap;">
            <a href="/about" style="color:${route === 'about' ? 'var(--app-text)' : 'var(--app-text-muted)'};font-weight:${route === 'about' ? '600' : '400'};text-decoration:none;">서비스 소개</a>
            <a href="/privacy" style="color:${route === 'privacy' ? 'var(--app-text)' : 'var(--app-text-muted)'};font-weight:${route === 'privacy' ? '600' : '400'};text-decoration:none;">개인정보처리방침</a>
            <a href="/terms" style="color:${route === 'terms' ? 'var(--app-text)' : 'var(--app-text-muted)'};font-weight:${route === 'terms' ? '600' : '400'};text-decoration:none;">이용약관</a>
            <a href="/licenses" style="color:${route === 'licenses' ? 'var(--app-text)' : 'var(--app-text-muted)'};font-weight:${route === 'licenses' ? '600' : '400'};text-decoration:none;">라이선스 · 오픈소스</a>
            <a href="/business" style="color:${route === 'business' ? 'var(--app-text)' : 'var(--app-text-muted)'};font-weight:${route === 'business' ? '600' : '400'};text-decoration:none;">개발자 정보</a>
          </nav>
        </header>`;

  const commonFooter = `<footer style="min-height:49px;border-top:1px solid var(--app-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;padding:10px 24px;box-sizing:border-box;">
          <a href="/" style="font-size:11px;color:var(--app-text-muted);text-decoration:none;letter-spacing:0.08em;">eerum · Net to Dot Movement</a>
          <nav aria-label="안내 및 약관" style="display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--app-text-muted);">
            <a href="/about" style="color:var(--app-text-muted);text-decoration:none;">앱 소개</a>
            <a href="/privacy" style="color:var(--app-text-muted);text-decoration:none;">개인정보처리방침</a>
            <a href="/terms" style="color:var(--app-text-muted);text-decoration:none;">이용약관</a>
            <a href="/licenses" style="color:var(--app-text-muted);text-decoration:none;">라이선스 · 오픈소스</a>
            <a href="/business" style="color:var(--app-text-muted);text-decoration:none;">사업자 정보</a>
          </nav>
        </footer>`;

  let mainBody = '';

  if (route === 'about') {
    mainBody = `<article style="width:100%;max-width:780px;margin:0 auto;text-align:left;line-height:1.7;">
            <p style="font-size:12px;color:var(--app-text-muted);margin:0 0 8px;">eerum 이룸 · Net to Dot Movement</p>
            <h1 style="font-size:28px;font-weight:600;color:var(--app-text);margin:0 0 12px;line-height:1.25;">서버에 남지 않는 온디바이스 디지털 명함과 보관함</h1>
            <p style="font-size:14px;color:var(--app-text-muted);margin:0 0 24px;">이룸(eerum)은 회원가입이나 중앙 서버 저장 없이 브라우저에서 바로 디지털 명함을 만들고, 오프라인 QR·NFC·인쇄용 PDF로 연결하며, PIN 및 생체인증으로 기기 내부에 안전하게 보관할 수 있는 로컬 퍼스트 명함 플랫폼입니다.</p>
            <section style="margin-top:28px;padding-top:20px;border-top:1px solid var(--app-border);">
              <h2 style="font-size:18px;font-weight:600;color:var(--app-text);margin:0 0 12px;">01. 주요 기능 안내</h2>
              <ul style="padding-left:18px;margin:0;color:var(--app-text-muted);font-size:13px;">
                ${CORE_FEATURES_KO.map((f) => `<li style="margin-bottom:8px;"><strong style="color:var(--app-text);">${escapeHtml(f.lead)}</strong> — ${escapeHtml(f.detail)}</li>`).join('')}
              </ul>
            </section>
            <section style="margin-top:28px;padding-top:20px;border-top:1px solid var(--app-border);">
              <h2 style="font-size:18px;font-weight:600;color:var(--app-text);margin:0 0 12px;">02. 철학 — Net to Dot Movement</h2>
              <p style="font-size:13px;color:var(--app-text-muted);margin:0 0 10px;">eerum은 거대 플랫폼이 장악한 중앙 네트워크(Net)의 데이터 종속과 일방향적 감시에서 벗어나, 사용자 스스로 데이터의 주권을 되찾고 디지털 기기를 능동적 도구로 다루는 Net to Dot Movement의 실천적 결과물입니다.</p>
              <p style="font-size:13px;color:var(--app-text-muted);margin:0;">문의: <a href="mailto:${escapeHtml(CONTACT_EMAIL)}" style="color:var(--app-text);">${escapeHtml(CONTACT_EMAIL)}</a></p>
            </section>
            <section style="margin-top:28px;padding-top:20px;border-top:1px solid var(--app-border);">
              <h2 style="font-size:18px;font-weight:600;color:var(--app-text);margin:0 0 12px;">03. 자주 묻는 질문</h2>
              <dl style="margin:0;font-size:13px;">
                ${ABOUT_FAQS_KO.map((item) => `<dt style="font-weight:600;color:var(--app-text);margin-top:12px;">${escapeHtml(item.question)}</dt><dd style="margin:4px 0 0;color:var(--app-text-muted);">${escapeHtml(item.answer)}</dd>`).join('')}
              </dl>
            </section>
            <section style="margin-top:28px;padding-top:20px;border-top:1px solid var(--app-border);">
              <h2 style="font-size:18px;font-weight:600;color:var(--app-text);margin:0 0 10px;">04. 관련 네트워크</h2>
              <p style="font-size:12px;color:var(--app-text-muted);margin:0;">
                ${[...DEVELOPED_APPS, ...RELATED_NETWORK_SITES].map((s) => `<a href="${escapeHtml(s.url)}" style="color:var(--app-text-muted);margin-right:10px;">${escapeHtml(s.titleKo)}</a>`).join('')}
              </p>
            </section>
          </article>`;
  } else if (route === 'privacy') {
    mainBody = `<article style="width:100%;max-width:720px;margin:0 auto;text-align:left;line-height:1.7;">
            <p style="font-size:12px;color:var(--app-text-muted);margin:0 0 6px;">최종 개정일: 2026년 10월 1일 · 로컬 퍼스트(Local-First) 원칙</p>
            <h1 style="font-size:26px;font-weight:600;color:var(--app-text);margin:0 0 16px;">개인정보처리방침</h1>
            <p style="font-size:13px;color:var(--app-text-muted);padding:14px 16px;border-radius:12px;border:1px solid var(--app-border);background:var(--app-surface);margin:0 0 22px;">
              <strong style="color:var(--app-text);">로컬 퍼스트 핵심 원칙:</strong> 본 서비스는 이용자의 이름, 전화번호, 이메일, 직함, 조직 및 보관함 명함 정보를 중앙 데이터베이스에 일체 전송하거나 수집하지 않습니다. 모든 개인 보관함 데이터는 이용자의 웹 브라우저 로컬 저장소에만 보관됩니다.
            </p>
            ${PRIVACY_SECTIONS_KO.map(
              (sec) => `<section style="margin-bottom:20px;">
                <h2 style="font-size:16px;font-weight:600;color:var(--app-text);margin:0 0 8px;">${escapeHtml(sec.heading)}</h2>
                ${sec.paragraphs.map((p) => `<p style="font-size:13px;color:var(--app-text-muted);margin:0 0 6px;">${escapeHtml(p)}</p>`).join('')}
              </section>`
            ).join('')}
          </article>`;
  } else if (route === 'terms') {
    mainBody = `<article style="width:100%;max-width:720px;margin:0 auto;text-align:left;line-height:1.7;">
            <p style="font-size:12px;color:var(--app-text-muted);margin:0 0 6px;">최종 개정일: 2026년 10월 1일</p>
            <h1 style="font-size:26px;font-weight:600;color:var(--app-text);margin:0 0 18px;">서비스 이용약관</h1>
            ${TERMS_SECTIONS_KO.map(
              (sec) => `<section style="margin-bottom:18px;">
                <h2 style="font-size:16px;font-weight:600;color:var(--app-text);margin:0 0 8px;">${escapeHtml(sec.heading)}</h2>
                ${sec.paragraphs.map((p) => `<p style="font-size:13px;color:var(--app-text-muted);margin:0 0 6px;">${escapeHtml(p)}</p>`).join('')}
              </section>`
            ).join('')}
            <p style="margin-top:24px;padding-top:18px;border-top:1px solid var(--app-border);font-size:13px;color:var(--app-text-muted);">
              운영 주체 및 전자상거래법상 고지 사항은 <a href="/business" style="color:var(--app-text);font-weight:500;">사업자 정보</a> 페이지에서 확인하실 수 있습니다.
            </p>
          </article>`;
  } else if (route === 'licenses') {
    mainBody = `<article style="width:100%;max-width:720px;margin:0 auto;text-align:left;line-height:1.7;">
            <p style="font-size:12px;color:var(--app-text-muted);margin:0 0 6px;font-family:monospace;">${escapeHtml(LICENSE_COPYRIGHT_LINE)}</p>
            <h1 style="font-size:26px;font-weight:600;color:var(--app-text);margin:0 0 10px;">라이선스 · 오픈소스 고지</h1>
            <p style="font-size:13px;color:var(--app-text-muted);margin:0 0 22px;">${escapeHtml(LICENSE_INTRO_KO)}</p>
            <section style="margin-bottom:22px;">
              <h2 style="font-size:16px;font-weight:600;color:var(--app-text);margin:0 0 8px;">허용 범위</h2>
              <ul style="padding-left:18px;margin:0 0 14px;font-size:13px;color:var(--app-text-muted);">
                ${LICENSE_PERMITTED_KO.map((item) => `<li style="margin-bottom:6px;"><strong style="color:var(--app-text);">${escapeHtml(item.lead)}:</strong> ${escapeHtml(item.detail)}</li>`).join('')}
              </ul>
              <h2 style="font-size:16px;font-weight:600;color:var(--app-text);margin:0 0 8px;">비허용 범위</h2>
              <ul style="padding-left:18px;margin:0 0 14px;font-size:13px;color:var(--app-text-muted);">
                ${LICENSE_PROHIBITED_KO.map((item) => `<li style="margin-bottom:6px;"><strong style="color:var(--app-text);">${escapeHtml(item.lead)}:</strong> ${escapeHtml(item.detail)}</li>`).join('')}
              </ul>
              <p style="font-size:12px;color:var(--app-text-muted);margin:0;">${escapeHtml(LICENSE_WARRANTY_KO)}</p>
            </section>
            <section style="padding-top:18px;border-top:1px solid var(--app-border);">
              <h2 style="font-size:16px;font-weight:600;color:var(--app-text);margin:0 0 10px;">타사 오픈소스 컴포넌트 라이선스 고지</h2>
              ${OPEN_SOURCE_LICENSES.map((pkg) => `<div style="margin-bottom:12px;font-size:12px;color:var(--app-text-muted);">
                <div><strong style="color:var(--app-text);">${escapeHtml(pkg.name)}</strong> · ${escapeHtml(pkg.license)}</div>
                <div>${escapeHtml(pkg.copyright)}</div>
                <div>${escapeHtml(pkg.description)}</div>
              </div>`).join('')}
            </section>
          </article>`;
  } else {
    mainBody = `<article style="width:100%;max-width:720px;margin:0 auto;text-align:left;line-height:1.7;">
            <p style="font-size:12px;color:var(--app-text-muted);margin:0 0 6px;">운영 주체 및 전자상거래법상 사업자 고지 사항</p>
            <h1 style="font-size:26px;font-weight:600;color:var(--app-text);margin:0 0 18px;">사업자 정보</h1>
            <dl style="margin:0;font-size:13px;color:var(--app-text-muted);line-height:1.9;">
              ${BUSINESS_INFO_ROWS.map((row) => `<div><dt style="display:inline;font-weight:600;color:var(--app-text);">${escapeHtml(row.labelKo)}: </dt><dd style="display:inline;margin:0;">${row.href ? `<a href="${escapeHtml(row.href)}" style="color:var(--app-text);">${escapeHtml(row.valueKo)}</a>` : escapeHtml(row.valueKo)}</dd></div>`).join('')}
            </dl>
          </article>`;
  }

  return `<div id="app-prerender-skeleton" style="min-height:100vh;min-height:100dvh;width:100%;background-color:var(--app-bg);color:var(--app-text);display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
        ${commonHeader}
        <main id="app-prerender-info-body" style="flex:1;padding:32px 20px;box-sizing:border-box;">
          ${mainBody}
        </main>
        ${commonFooter}
      </div>`;
}

function buildNotFoundSsrShell(): string {
  return `<div id="app-prerender-skeleton" style="min-height:100vh;min-height:100dvh;width:100%;background-color:var(--app-bg);color:var(--app-text);display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
        <header style="height:49px;border-bottom:1px solid var(--app-border);display:flex;align-items:center;justify-content:center;padding:0 16px;box-sizing:border-box;">
          <a href="/" style="font-size:13px;color:var(--app-text);text-decoration:none;font-weight:600;">eerum 이룸</a>
        </header>
        <main style="flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:24px 16px;text-align:center;box-sizing:border-box;">
          <h1 style="font-size:24px;font-weight:600;color:var(--app-text);margin:0 0 10px;">페이지를 찾을 수 없습니다</h1>
          <p style="font-size:14px;color:var(--app-text-muted);max-width:400px;margin:0 0 20px;line-height:1.6;">
            요청하신 디지털 명함 또는 페이지가 존재하지 않거나 비공개로 전환되었습니다.
          </p>
          <a href="/" style="display:inline-flex;align-items:center;justify-content:center;height:40px;padding:0 20px;border-radius:12px;background:var(--app-accent);color:var(--app-accent-fg);font-size:13px;font-weight:600;text-decoration:none;">
            홈으로 이동
          </a>
        </main>
        <footer style="min-height:49px;border-top:1px solid var(--app-border);display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px 16px;padding:10px 24px;box-sizing:border-box;">
          <a href="/" style="font-size:11px;color:var(--app-text-muted);text-decoration:none;letter-spacing:0.08em;">eerum · Net to Dot Movement</a>
          <nav aria-label="안내 및 약관" style="display:flex;align-items:center;flex-wrap:wrap;gap:12px;font-size:11px;color:var(--app-text-muted);">
            <a href="/about" style="color:var(--app-text-muted);text-decoration:none;">앱 소개</a>
            <a href="/privacy" style="color:var(--app-text-muted);text-decoration:none;">개인정보처리방침</a>
            <a href="/terms" style="color:var(--app-text-muted);text-decoration:none;">이용약관</a>
            <a href="/licenses" style="color:var(--app-text-muted);text-decoration:none;">라이선스 · 오픈소스</a>
            <a href="/business" style="color:var(--app-text-muted);text-decoration:none;">사업자 정보</a>
          </nav>
        </footer>
      </div>`;
}

function findFallbackBySlug(fallbackCards: StoredCard[], slug: string): StoredCard | null {
  const lower = slug.toLowerCase();
  return (
    fallbackCards.find(
      (c) => (c.slug && c.slug.toLowerCase() === lower) || c.id.toLowerCase() === lower
    ) || null
  );
}

function findFallbackByDomain(fallbackCards: StoredCard[], domain: string): StoredCard | null {
  const clean = normalizeCustomDomainHost(domain);
  if (!clean) return null;
  return (
    fallbackCards.find((c) => normalizeCustomDomainHost(c.customDomain) === clean) || null
  );
}

export interface RenderSeoHtmlOptions {
  templateHtml: string;
  requestUrl: string;
  headersHost?: string | null;
  baseDomain?: string | null;
  googleSiteVerification?: string | null;
  storage: CardStorageAdapter;
  fallbackCards?: StoredCard[];
}

export async function renderSeoHtml({
  templateHtml,
  requestUrl,
  headersHost,
  baseDomain,
  googleSiteVerification,
  storage,
  fallbackCards = INITIAL_CARDS,
}: RenderSeoHtmlOptions): Promise<{ html: string; status: number }> {
  const cleanBaseDomain = normalizeBaseDomain(baseDomain);
  let html = templateHtml;

  if (cleanBaseDomain !== 'eerum.goguma.app') {
    html = html.replace(/https:\/\/eerum\.goguma\.app/g, `https://${cleanBaseDomain}`);
  }

  const cleanVerificationToken =
    typeof googleSiteVerification === 'string'
      ? googleSiteVerification.trim().replace(/[<>"'\s]/g, '').slice(0, 128)
      : '';
  if (
    cleanVerificationToken &&
    !html.includes(
      `<meta name="google-site-verification" content="${escapeHtml(cleanVerificationToken)}"`
    )
  ) {
    html = injectHeadMetaBeforeClose(
      html,
      `<meta name="google-site-verification" content="${escapeHtml(cleanVerificationToken)}" />`
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(requestUrl);
  } catch {
    return { html, status: 200 };
  }

  const pathname = parsedUrl.pathname || '/';
  const normalizedHostHeader = normalizeCustomDomainHost(headersHost);
  const customDomainHost =
    normalizedHostHeader && !isPlatformDomain(normalizedHostHeader, cleanBaseDomain)
      ? normalizedHostHeader
      : null;

  const isRootPath = pathname === '/' || pathname === '/index.html';
  const queryCardSlug = isRootPath
    ? (parsedUrl.searchParams.get('card') || parsedUrl.searchParams.get('slug') || '').trim().toLowerCase()
    : '';

  const cardPathMatch = pathname.match(/^\/card\/([a-zA-Z0-9_-]+)\/?$/i);
  const cardPathSlug = cardPathMatch?.[1]?.toLowerCase() || '';

  const singleSegment = pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const isPublicInfoRoute = !isRootPath && PUBLIC_INFO_ROUTES.has(singleSegment);
  const isReservedSpaRoute = !isRootPath && RESERVED_SPA_ROUTES.has(singleSegment);
  const isSingleSlugCandidate =
    Boolean(singleSegment) &&
    !singleSegment.includes('/') &&
    !singleSegment.includes('.') &&
    !PUBLIC_INFO_ROUTES.has(singleSegment) &&
    !RESERVED_SPA_ROUTES.has(singleSegment) &&
    !RESERVED_INFRA_ROUTES.has(singleSegment);

  const requestedSlug =
    cardPathSlug ||
    (/^[a-z0-9_-]{1,100}$/.test(queryCardSlug) ? queryCardSlug : '') ||
    (isSingleSlugCandidate && /^[a-z0-9_-]{1,100}$/.test(singleSegment) ? singleSegment : '');

  // 0. Public Informational & Policy Routes (/about, /privacy, /terms) -> 200 crawlable SSR HTML
  if (isPublicInfoRoute && !customDomainHost) {
    const infoRoute = singleSegment as PublicInfoRoute;
    const meta = PUBLIC_INFO_SEO_META[infoRoute];
    const canonicalUrl = `https://${cleanBaseDomain}/${infoRoute}`;
    const pageOgAlt = `${meta.breadcrumbKo} — eerum 이룸`;

    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(meta.titleKo)}</title>`);
    html = replaceMetaContent(html, 'name', 'description', meta.descriptionKo);
    html = replaceMetaContent(html, 'name', 'robots', 'index, follow');
    html = replaceHreflangAlternates(html, canonicalUrl);
    html = replaceOrRemoveCanonical(html, canonicalUrl);
    html = replaceMetaContent(html, 'property', 'og:type', 'website');
    html = replaceMetaContent(html, 'property', 'og:title', meta.titleKo);
    html = replaceMetaContent(html, 'property', 'og:description', meta.descriptionKo);
    html = replaceMetaContent(html, 'property', 'og:url', canonicalUrl);
    html = replaceMetaContent(html, 'property', 'og:image:alt', pageOgAlt);
    html = replaceMetaContent(html, 'name', 'twitter:title', meta.titleKo);
    html = replaceMetaContent(html, 'name', 'twitter:description', meta.descriptionKo);
    html = replaceMetaContent(html, 'name', 'twitter:image:alt', pageOgAlt);
    html = replaceJsonLd(html, buildInfoPageJsonLd(infoRoute, cleanBaseDomain));
    html = replaceSsrContentShell(html, buildInfoPageSsrShell(infoRoute));
    return { html, status: 200 };
  }

  // 1. Resolve Public Card if target is a custom domain or public card slug
  if (customDomainHost || requestedSlug) {
    let resolvedCard: StoredCard | null = null;
    let matchedCustomHost: string | null = null;

    if (requestedSlug) {
      resolvedCard = await storage.getCardBySlug(requestedSlug);
      if (!resolvedCard) {
        resolvedCard = findFallbackBySlug(fallbackCards, requestedSlug);
      }
    }

    if (!resolvedCard && customDomainHost) {
      resolvedCard = await storage.getCardByDomain(customDomainHost);
      if (!resolvedCard) {
        resolvedCard = findFallbackByDomain(fallbackCards, customDomainHost);
      }
      if (resolvedCard) {
        matchedCustomHost = customDomainHost;
      }
    }

    if (resolvedCard) {
      const details = buildPublicCardDetails(resolvedCard, cleanBaseDomain, matchedCustomHost);
      const data = resolvedCard.data || ({} as StoredCard['data']);
      const ogImage = resolvePublicCardOgImage(resolvedCard, cleanBaseDomain);
      const ogImageAlt = `${details.fullName} — eerum 이룸 디지털 명함`;

      html = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(details.pageTitle)}</title>`);
      html = replaceMetaContent(html, 'name', 'description', details.pageDesc);
      html = replaceMetaContent(html, 'name', 'robots', 'index, follow');
      html = removeHreflangAlternates(html);
      html = replaceOrRemoveCanonical(html, details.canonicalUrl);
      html = replaceMetaContent(html, 'property', 'og:type', 'profile');
      html = replaceMetaContent(html, 'property', 'og:title', details.pageTitle);
      html = replaceMetaContent(html, 'property', 'og:description', details.pageDesc);
      html = replaceMetaContent(html, 'property', 'og:url', details.canonicalUrl);
      html = replaceMetaContent(html, 'property', 'og:image', ogImage.url);
      html = replaceMetaContent(html, 'property', 'og:image:alt', ogImageAlt);
      if (!ogImage.isDefaultCard) {
        html = removeOgImageDimensions(html);
      }
      html = injectHeadMetaBeforeClose(
        html,
        `<meta property="profile:username" content="${escapeHtml(details.slug)}" />`
      );
      html = replaceMetaContent(html, 'name', 'twitter:title', details.pageTitle);
      html = replaceMetaContent(html, 'name', 'twitter:description', details.pageDesc);
      html = replaceMetaContent(html, 'name', 'twitter:image', ogImage.url);
      html = replaceMetaContent(html, 'name', 'twitter:image:alt', ogImageAlt);

      const normalizeSameAsSocial = (
        raw: string | undefined,
        channel: 'linkedin' | 'instagram'
      ): string | undefined => {
        if (typeof raw !== 'string') return undefined;
        const trimmed = raw.trim();
        if (!trimmed) return undefined;
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        const withoutAt = trimmed.replace(/^@+/, '').trim();
        if (!withoutAt) return undefined;
        if (channel === 'instagram') {
          return /^[a-zA-Z0-9._-]+$/.test(withoutAt)
            ? `https://instagram.com/${withoutAt}`
            : `https://${withoutAt}`;
        }
        return withoutAt.includes('.')
          ? `https://${withoutAt}`
          : `https://www.linkedin.com/in/${withoutAt}`;
      };

      const sameAsSet = new Set<string>();
      for (const candidate of [
        data.website,
        normalizeSameAsSocial(data.linkedinUrl, 'linkedin'),
        normalizeSameAsSocial(data.instagramUrl, 'instagram'),
      ]) {
        if (typeof candidate === 'string') {
          const trimmed = candidate.trim();
          if (
            /^https:\/\/[^\s"'<>]+$/i.test(trimmed) &&
            trimmed !== details.canonicalUrl &&
            !trimmed.includes(`${cleanBaseDomain}/`)
          ) {
            sameAsSet.add(trimmed);
          }
        }
      }
      const sameAsLinks = Array.from(sameAsSet);

      const personId = `${details.canonicalUrl}#person`;
      const personNode: Record<string, unknown> = {
        '@type': 'Person',
        '@id': personId,
        name: details.namePrimary,
        url: details.canonicalUrl,
        ...(details.nameEn && details.nameEn !== details.namePrimary
          ? { alternateName: details.nameEn }
          : {}),
        ...(details.role ? { jobTitle: details.role } : {}),
        ...(details.org
          ? {
              worksFor: {
                '@type': 'Organization',
                name: details.org,
              },
            }
          : {}),
        ...(details.address
          ? {
              address: {
                '@type': 'PostalAddress',
                streetAddress: details.address,
              },
            }
          : {}),
        ...(data.email ? { email: data.email } : {}),
        ...(data.phone ? { telephone: data.phone } : {}),
        ...(sameAsLinks.length > 0 ? { sameAs: sameAsLinks } : {}),
      };

      const cardJsonLdGraph = {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'ProfilePage',
            '@id': details.canonicalUrl,
            url: details.canonicalUrl,
            name: details.pageTitle,
            description: details.pageDesc,
            inLanguage: 'ko',
            mainEntity: { '@id': personId },
          },
          personNode,
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'eerum 이룸',
                item: `https://${cleanBaseDomain}/`,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: details.fullName,
                item: details.canonicalUrl,
              },
            ],
          },
        ],
      };

      html = replaceJsonLd(html, cardJsonLdGraph);
      html = replaceSsrContentShell(html, buildCardSsrHtmlShell(resolvedCard, details));
      return { html, status: 200 };
    }

    // Requested card slug or custom domain did not resolve -> real 404 + noindex
    const notFoundTitle = '페이지를 찾을 수 없습니다 — eerum 이룸';
    const notFoundDesc = '요청하신 디지털 명함이 존재하지 않거나 비공개 상태입니다.';
    html = html.replace(/<title>[^<]*<\/title>/i, `<title>${notFoundTitle}</title>`);
    html = replaceMetaContent(html, 'name', 'description', notFoundDesc);
    html = replaceMetaContent(html, 'name', 'robots', 'noindex, nofollow');
    html = removeHreflangAlternates(html);
    html = replaceOrRemoveCanonical(html, null);
    html = replaceMetaContent(html, 'property', 'og:title', notFoundTitle);
    html = replaceMetaContent(html, 'property', 'og:description', notFoundDesc);
    html = replaceMetaContent(html, 'name', 'twitter:title', notFoundTitle);
    html = replaceMetaContent(html, 'name', 'twitter:description', notFoundDesc);
    html = replaceJsonLd(html, null);
    html = replaceSsrContentShell(html, buildNotFoundSsrShell());
    return { html, status: 404 };
  }

  // 2. Private internal app routes (/vault, /scan, /my-card, /settings) -> 200 SPA shell with noindex
  if (isReservedSpaRoute) {
    html = replaceMetaContent(html, 'name', 'robots', 'noindex, nofollow');
    html = removeHreflangAlternates(html);
    html = replaceOrRemoveCanonical(html, `https://${cleanBaseDomain}/`);
    return { html, status: 200 };
  }

  // 3. Root landing page (/ or /index.html)
  if (isRootPath) {
    return { html, status: 200 };
  }

  // 4. Unknown multi-segment or non-existent HTML path -> 404 + noindex (prevent Soft 404 indexing)
  const notFoundTitle = '페이지를 찾을 수 없습니다 — eerum 이룸';
  const notFoundDesc = '요청하신 페이지를 찾을 수 없습니다.';
  html = html.replace(/<title>[^<]*<\/title>/i, `<title>${notFoundTitle}</title>`);
  html = replaceMetaContent(html, 'name', 'description', notFoundDesc);
  html = replaceMetaContent(html, 'name', 'robots', 'noindex, nofollow');
  html = removeHreflangAlternates(html);
  html = replaceOrRemoveCanonical(html, null);
  html = replaceMetaContent(html, 'property', 'og:title', notFoundTitle);
  html = replaceMetaContent(html, 'property', 'og:description', notFoundDesc);
  html = replaceMetaContent(html, 'name', 'twitter:title', notFoundTitle);
  html = replaceMetaContent(html, 'name', 'twitter:description', notFoundDesc);
  html = replaceJsonLd(html, null);
  html = replaceSsrContentShell(html, buildNotFoundSsrShell());
  return { html, status: 404 };
}
