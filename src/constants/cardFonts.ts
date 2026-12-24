export type CardFontId =
  | 'default'
  | 'pretendard'
  | 'noto_sans_kr'
  | 'ibm_plex_sans_kr'
  | 'gowun_dodum'
  | 'noto_serif_kr'
  | 'gowun_batang'
  | 'inter'
  | 'plus_jakarta_sans'
  | 'dm_sans'
  | 'lora'
  | 'playfair_display';

export type CardFontGroup = 'kr_sans' | 'kr_serif' | 'en';

export interface CardFontPreset {
  id: CardFontId;
  group: 'default' | CardFontGroup;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  sampleText: string;
  sampleTextEn: string;
  cssFamily: string;
  stylesheetUrl?: string;
}

const PRETENDARD_CSS_URL =
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';

const GOOGLE_FONTS_KR_URL =
  'https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;600;700&family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=Gowun+Dodum&family=Noto+Serif+KR:wght@400;500;600;700&family=Gowun+Batang:wght@400;700&display=swap';

const GOOGLE_FONTS_EN_URL =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=DM+Sans:wght@400;500;600;700&family=Lora:wght@400;500;600;700&family=Playfair+Display:wght@500;600;700&display=swap';

export const CARD_FONT_PRESETS: CardFontPreset[] = [
  {
    id: 'default',
    group: 'default',
    name: '레이아웃 기본',
    nameEn: 'Layout Default',
    description: '레이아웃에 맞춘 기본 서체 조합',
    descriptionEn: 'Default pairing tuned for the selected layout',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: '',
  },
  // Korean & Bilingual Sans-Serif (High Readability)
  {
    id: 'pretendard',
    group: 'kr_sans',
    name: 'Pretendard',
    nameEn: 'Pretendard',
    description: '균형감과 가독성이 뛰어난 표준 고딕',
    descriptionEn: 'Crisp, balanced modern Korean & Latin sans',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'Pretendard Variable', 'Pretendard', -apple-system, BlinkMacSystemFont, sans-serif",
    stylesheetUrl: PRETENDARD_CSS_URL,
  },
  {
    id: 'noto_sans_kr',
    group: 'kr_sans',
    name: 'Noto Sans KR',
    nameEn: 'Noto Sans KR',
    description: '인쇄와 화면 모두 단정한 정통 본문 고딕',
    descriptionEn: 'Clean neutral sans reliable on screen and print',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'Noto Sans KR', 'Pretendard Variable', sans-serif",
    stylesheetUrl: GOOGLE_FONTS_KR_URL,
  },
  {
    id: 'ibm_plex_sans_kr',
    group: 'kr_sans',
    name: 'IBM Plex Sans KR',
    nameEn: 'IBM Plex Sans KR',
    description: '또렷하고 지적인 비즈니스·테크 고딕',
    descriptionEn: 'Sharp, structured corporate & technical grotesque',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'IBM Plex Sans KR', 'Pretendard Variable', sans-serif",
    stylesheetUrl: GOOGLE_FONTS_KR_URL,
  },
  {
    id: 'gowun_dodum',
    group: 'kr_sans',
    name: '고운 돋움',
    nameEn: 'Gowun Dodum',
    description: '부드럽고 따뜻한 인상의 휴머니스트 고딕',
    descriptionEn: 'Warm, approachable humanist Korean sans',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'Gowun Dodum', 'Pretendard Variable', sans-serif",
    stylesheetUrl: GOOGLE_FONTS_KR_URL,
  },
  // Korean & Bilingual Serif
  {
    id: 'noto_serif_kr',
    group: 'kr_serif',
    name: 'Noto Serif KR',
    nameEn: 'Noto Serif KR',
    description: '격조 있고 신뢰감을 주는 정통 명조',
    descriptionEn: 'Authoritative classic serif for executive cards',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'Noto Serif KR', Georgia, serif",
    stylesheetUrl: GOOGLE_FONTS_KR_URL,
  },
  {
    id: 'gowun_batang',
    group: 'kr_serif',
    name: '고운 바탕',
    nameEn: 'Gowun Batang',
    description: '담백하고 서정적인 결의 에디토리얼 바탕',
    descriptionEn: 'Poised, editorial Korean serif with soft stroke contrast',
    sampleText: '가나다 Abc',
    sampleTextEn: 'Abc 123',
    cssFamily: "'Gowun Batang', 'Noto Serif KR', Georgia, serif",
    stylesheetUrl: GOOGLE_FONTS_KR_URL,
  },
  // English-focused Pairings (with crisp Korean fallback)
  {
    id: 'inter',
    group: 'en',
    name: 'Inter',
    nameEn: 'Inter',
    description: '작은 글자도 선명한 영문 표준 산세리프',
    descriptionEn: 'High x-height English sans built for sharp legibility',
    sampleText: 'Abc · 가나다',
    sampleTextEn: 'Editorial Type',
    cssFamily: "'Inter', 'Pretendard Variable', 'Noto Sans KR', sans-serif",
    stylesheetUrl: GOOGLE_FONTS_EN_URL,
  },
  {
    id: 'plus_jakarta_sans',
    group: 'en',
    name: 'Plus Jakarta Sans',
    nameEn: 'Plus Jakarta Sans',
    description: '세련되고 현대적인 영문 디스플레이·본문',
    descriptionEn: 'Refined contemporary geometric English sans',
    sampleText: 'Abc · 가나다',
    sampleTextEn: 'Editorial Type',
    cssFamily: "'Plus Jakarta Sans', 'Pretendard Variable', 'Noto Sans KR', sans-serif",
  },
  {
    id: 'dm_sans',
    group: 'en',
    name: 'DM Sans',
    nameEn: 'DM Sans',
    description: '군더더기 없는 균형 잡힌 영문 기하학 서체',
    descriptionEn: 'Clean low-contrast geometric English grotesque',
    sampleText: 'Abc · 가나다',
    sampleTextEn: 'Editorial Type',
    cssFamily: "'DM Sans', 'Pretendard Variable', 'Noto Sans KR', sans-serif",
    stylesheetUrl: GOOGLE_FONTS_EN_URL,
  },
  {
    id: 'lora',
    group: 'en',
    name: 'Lora',
    nameEn: 'Lora',
    description: '따뜻하고 가독성 좋은 영문 에디토리얼 세리프',
    descriptionEn: 'Well-balanced contemporary serif with warm curves',
    sampleText: 'Abc · 가나다',
    sampleTextEn: 'Editorial Type',
    cssFamily: "'Lora', 'Noto Serif KR', Georgia, serif",
    stylesheetUrl: GOOGLE_FONTS_EN_URL,
  },
  {
    id: 'playfair_display',
    group: 'en',
    name: 'Playfair Display',
    nameEn: 'Playfair Display',
    description: '고전적 품격이 돋보이는 영문 하이콘트라스트 세리프',
    descriptionEn: 'Timeless high-contrast display serif for titles & names',
    sampleText: 'Abc · 가나다',
    sampleTextEn: 'Editorial Type',
    cssFamily: "'Playfair Display', 'Noto Serif KR', Georgia, serif",
    stylesheetUrl: GOOGLE_FONTS_EN_URL,
  },
];

const CARD_FONT_MAP = new Map<CardFontId, CardFontPreset>(
  CARD_FONT_PRESETS.map((preset) => [preset.id, preset])
);

const injectedUrls = new Set<string>();

function injectStylesheetOnce(url: string): void {
  if (typeof document === 'undefined' || !url || injectedUrls.has(url)) return;
  const existing = document.querySelector(`link[rel="stylesheet"][href="${url}"]`);
  if (existing) {
    injectedUrls.add(url);
    return;
  }
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url;
  link.crossOrigin = 'anonymous';
  link.setAttribute('data-card-font', 'true');
  document.head.appendChild(link);
  injectedUrls.add(url);
}

export function resolveCardFont(fontId?: CardFontId | string): CardFontPreset {
  if (!fontId) return CARD_FONT_PRESETS[0];
  return CARD_FONT_MAP.get(fontId as CardFontId) || CARD_FONT_PRESETS[0];
}

export function getCardFontCssStack(fontId?: CardFontId | string): string | undefined {
  const preset = resolveCardFont(fontId);
  return preset.cssFamily || undefined;
}

export function ensureCardFontLoaded(fontId?: CardFontId | string): void {
  const preset = resolveCardFont(fontId);
  if (preset.stylesheetUrl) {
    injectStylesheetOnce(preset.stylesheetUrl);
  }
  // Ensure Korean fallback is available when pairing English fonts
  if (preset.group === 'en') {
    injectStylesheetOnce(PRETENDARD_CSS_URL);
  }
}

export function ensureAllCardFontsLoaded(): void {
  injectStylesheetOnce(PRETENDARD_CSS_URL);
  injectStylesheetOnce(GOOGLE_FONTS_KR_URL);
  injectStylesheetOnce(GOOGLE_FONTS_EN_URL);
}

export function getCardFontStylesheetLinks(fontId?: CardFontId | string): string[] {
  const preset = resolveCardFont(fontId);
  const links = new Set<string>();
  if (preset.stylesheetUrl) {
    links.add(preset.stylesheetUrl);
  }
  if (preset.id === 'plus_jakarta_sans') {
    links.add(
      'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap'
    );
  }
  return Array.from(links);
}
