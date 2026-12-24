import type React from 'react';
import type { CardTheme, MetallicTheme, TextureTheme } from '../types/card';

export type CardThemeCategory = 'paper' | 'metallic' | 'texture';

export interface SpecialSurfaceThemeDefinition {
  id: MetallicTheme | TextureTheme;
  category: 'metallic' | 'texture';
  name: string;
  nameEn: string;
  shortLabel: string;
  description: string;
  descriptionEn: string;
  canvasHex: string;
  accent: string;
  isLight: boolean;
  borderClass: string;
  hairlineClass: string;
  qrBg: string;
  /** CSS properties applied to the dedicated background texture/sheen layer */
  surfaceStyle: React.CSSProperties;
  /** Subtle inner rim/bevel highlight for realistic metallic edge or pressed cotton */
  rimShadow?: string;
  /** Raw CSS declarations emitted into standalone HTML exports */
  exportCss: string;
}

/**
 * Generates an ultra-light tileable SVG fractal noise pattern encoded as a data URI.
 * Zero network dependency, crisp at 300 DPI print and retina displays.
 */
function createNoiseSvgDataUri(opacity: number, baseFrequency: number, octaves = 3): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${baseFrequency}' numOctaves='${octaves}' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='180' height='180' filter='url(#n)' opacity='${opacity}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Subtle organic marble veining tile (monochromatic gray-alpha streaks).
 */
function createMarbleVeinsDataUri(): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 600 340' preserveAspectRatio='xMidYMid slice'><g fill='none' stroke-linecap='round'><path d='M-20,62 C95,92 140,18 255,58 C355,94 420,165 620,118' stroke='#6F6D6A' stroke-opacity='0.14' stroke-width='2.2'/><path d='M-20,66 C92,98 145,24 252,62 C352,98 424,170 620,124' stroke='#A5A29E' stroke-opacity='0.18' stroke-width='0.9'/><path d='M40,340 C125,245 198,270 295,182 C382,102 478,92 615,28' stroke='#62605D' stroke-opacity='0.12' stroke-width='1.8'/><path d='M160,340 C240,260 325,255 412,210 C490,170 545,198 625,172' stroke='#7A7773' stroke-opacity='0.10' stroke-width='1.1'/><path d='M-15,212 C75,185 155,212 245,148 C302,108 335,44 438,-10' stroke='#8C8984' stroke-opacity='0.11' stroke-width='1.4'/><path d='M308,170 C340,188 378,225 404,258' stroke='#6F6D6A' stroke-opacity='0.09' stroke-width='0.8'/><path d='M110,74 C150,112 162,148 188,176' stroke='#7A7773' stroke-opacity='0.08' stroke-width='0.7'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * Delicate handmade Korean Hanji mulberry fibers overlay.
 */
function createHanjiFibersDataUri(): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='220' height='220'><g fill='none' stroke='#8B7D65' stroke-linecap='round'><path d='M18,32 Q38,24 62,38' stroke-opacity='0.14' stroke-width='0.7'/><path d='M124,18 Q148,36 168,28' stroke-opacity='0.12' stroke-width='0.6'/><path d='M42,96 Q68,84 88,108' stroke-opacity='0.13' stroke-width='0.65'/><path d='M156,88 Q174,116 202,110' stroke-opacity='0.11' stroke-width='0.7'/><path d='M14,158 Q46,174 72,152' stroke-opacity='0.12' stroke-width='0.6'/><path d='M108,142 Q122,168 148,184' stroke-opacity='0.14' stroke-width='0.7'/><path d='M182,162 Q196,184 214,196' stroke-opacity='0.10' stroke-width='0.6'/><path d='M78,52 Q92,66 112,58' stroke-opacity='0.11' stroke-width='0.55'/><path d='M162,48 Q176,62 198,54' stroke-opacity='0.10' stroke-width='0.5'/><path d='M26,194 Q48,204 68,192' stroke-opacity='0.12' stroke-width='0.55'/><path d='M118,202 Q138,194 156,212' stroke-opacity='0.11' stroke-width='0.55'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const FINE_GRAIN_LIGHT = createNoiseSvgDataUri(0.06, 0.9, 3);
const FINE_GRAIN_DARK = createNoiseSvgDataUri(0.08, 0.85, 3);
const CONCRETE_GRAIN = createNoiseSvgDataUri(0.16, 0.68, 4);
const HANJI_GRAIN = createNoiseSvgDataUri(0.09, 0.55, 3);
const HANJI_FIBERS = createHanjiFibersDataUri();
const MARBLE_VEINS = createMarbleVeinsDataUri();

export const SPECIAL_SURFACE_THEMES: SpecialSurfaceThemeDefinition[] = [
  // =========================================================================
  // METALLIC FINISHES (5) — Anodized, Brushed & Satin Specular Surfaces
  // =========================================================================
  {
    id: 'brushed_titanium',
    category: 'metallic',
    name: '브러시드 티타늄',
    nameEn: 'Brushed Titanium',
    shortLabel: '티타늄',
    description: '미세한 수평 헤어라인 결의 차가운 새틴 실버 메탈 마감',
    descriptionEn: 'Satin silver titanium with fine horizontal brushed grain',
    canvasHex: '#CFD4DA',
    accent: '#1B1E23',
    isLight: true,
    borderClass: 'border-[#1B1E23]/15',
    hairlineClass: 'border-[#1B1E23]/15',
    qrBg: 'bg-[#F4F6F8]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(0deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 1px, rgba(28,32,38,0.045) 1px, rgba(28,32,38,0.045) 2px)',
        'linear-gradient(118deg, #BFC5CE 0%, #E7EBEF 26%, #C3C9D2 50%, #ECEFF3 74%, #B8BFC8 100%)',
        FINE_GRAIN_LIGHT,
      ].join(', '),
      backgroundSize: '100% 4px, 100% 100%, 180px 180px',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.58), inset 0 -1px 0 rgba(0,0,0,0.12)',
    exportCss:
      'background-color: #CFD4DA; background-image: repeating-linear-gradient(0deg, rgba(255,255,255,0.16) 0px, rgba(255,255,255,0.16) 1px, rgba(28,32,38,0.045) 1px, rgba(28,32,38,0.045) 2px), linear-gradient(118deg, #BFC5CE 0%, #E7EBEF 26%, #C3C9D2 50%, #ECEFF3 74%, #B8BFC8 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.58), inset 0 -1px 0 rgba(0,0,0,0.12);',
  },
  {
    id: 'champagne_gold',
    category: 'metallic',
    name: '샴페인 골드',
    nameEn: 'Champagne Gold',
    shortLabel: '골드',
    description: '절제된 따뜻함의 새틴 브라스·샴페인 메탈릭 광택',
    descriptionEn: 'Restrained satin champagne brass with soft diagonal sheen',
    canvasHex: '#D8C7A8',
    accent: '#231D15',
    isLight: true,
    borderClass: 'border-[#231D15]/15',
    hairlineClass: 'border-[#231D15]/15',
    qrBg: 'bg-[#FAF6EE]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(0deg, rgba(255,251,240,0.18) 0px, rgba(255,251,240,0.18) 1px, rgba(66,48,22,0.04) 1px, rgba(66,48,22,0.04) 2px)',
        'linear-gradient(122deg, #C6B18C 0%, #EFE2C6 28%, #CEBA96 54%, #F3E8D1 76%, #BFA882 100%)',
        FINE_GRAIN_LIGHT,
      ].join(', '),
      backgroundSize: '100% 4px, 100% 100%, 180px 180px',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,250,235,0.62), inset 0 -1px 0 rgba(70,50,20,0.14)',
    exportCss:
      'background-color: #D8C7A8; background-image: repeating-linear-gradient(0deg, rgba(255,251,240,0.18) 0px, rgba(255,251,240,0.18) 1px, rgba(66,48,22,0.04) 1px, rgba(66,48,22,0.04) 2px), linear-gradient(122deg, #C6B18C 0%, #EFE2C6 28%, #CEBA96 54%, #F3E8D1 76%, #BFA882 100%); box-shadow: inset 0 1px 0 rgba(255,250,235,0.62), inset 0 -1px 0 rgba(70,50,20,0.14);',
  },
  {
    id: 'rose_bronze',
    category: 'metallic',
    name: '로즈 브론즈',
    nameEn: 'Rose Bronze',
    shortLabel: '브론즈',
    description: '깊게 산화된 구릿빛 에스프레소 브론즈와 은은한 반사광',
    descriptionEn: 'Deep oxidized copper-bronze finish with warm brushed sheen',
    canvasHex: '#462F28',
    accent: '#FAF2EB',
    isLight: false,
    borderClass: 'border-[#F2D2BC]/20',
    hairlineClass: 'border-[#F2D2BC]/20',
    qrBg: 'bg-[#F8F1EA]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(90deg, rgba(255,218,195,0.05) 0px, rgba(255,218,195,0.05) 1px, rgba(0,0,0,0.09) 1px, rgba(0,0,0,0.09) 2px)',
        'linear-gradient(128deg, #32201B 0%, #634237 30%, #3E2822 58%, #5B3B31 82%, #2B1B17 100%)',
        'radial-gradient(ellipse at 24% 16%, rgba(238,188,160,0.16) 0%, transparent 55%)',
      ].join(', '),
      backgroundSize: '4px 100%, 100% 100%, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(248,205,180,0.28), inset 0 -1px 0 rgba(0,0,0,0.45)',
    exportCss:
      'background-color: #462F28; background-image: repeating-linear-gradient(90deg, rgba(255,218,195,0.05) 0px, rgba(255,218,195,0.05) 1px, rgba(0,0,0,0.09) 1px, rgba(0,0,0,0.09) 2px), linear-gradient(128deg, #32201B 0%, #634237 30%, #3E2822 58%, #5B3B31 82%, #2B1B17 100%); box-shadow: inset 0 1px 0 rgba(248,205,180,0.28), inset 0 -1px 0 rgba(0,0,0,0.45);',
  },
  {
    id: 'anodized_graphite',
    category: 'metallic',
    name: '아노다이즈드 그라파이트',
    nameEn: 'Anodized Graphite',
    shortLabel: '그라파이트',
    description: '정밀 가공된 건메탈 알루미늄 결의 묵직한 다크 메탈',
    descriptionEn: 'Machined gunmetal aluminum with crisp micro-brushed depth',
    canvasHex: '#202328',
    accent: '#F4F6F9',
    isLight: false,
    borderClass: 'border-white/15',
    hairlineClass: 'border-white/15',
    qrBg: 'bg-[#F4F5F7]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, rgba(0,0,0,0.12) 1px, rgba(0,0,0,0.12) 2px)',
        'linear-gradient(120deg, #16181C 0%, #343942 28%, #1C1F24 55%, #2E333C 78%, #14161A 100%)',
        FINE_GRAIN_DARK,
      ].join(', '),
      backgroundSize: '100% 3px, 100% 100%, 180px 180px',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.20), inset 0 -1px 0 rgba(0,0,0,0.55)',
    exportCss:
      'background-color: #202328; background-image: repeating-linear-gradient(0deg, rgba(255,255,255,0.04) 0px, rgba(255,255,255,0.04) 1px, rgba(0,0,0,0.12) 1px, rgba(0,0,0,0.12) 2px), linear-gradient(120deg, #16181C 0%, #343942 28%, #1C1F24 55%, #2E333C 78%, #14161A 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.20), inset 0 -1px 0 rgba(0,0,0,0.55);',
  },
  {
    id: 'dark_chrome',
    category: 'metallic',
    name: '다크 크롬',
    nameEn: 'Dark Chrome',
    shortLabel: '크롬',
    description: '깊은 옵시디언 블루 위에 흐르는 이중 스펙큘러 크롬 광택',
    descriptionEn: 'Liquid specular dual-band sheen over obsidian blue-black steel',
    canvasHex: '#12161E',
    accent: '#F5F7FA',
    isLight: false,
    borderClass: 'border-slate-300/20',
    hairlineClass: 'border-slate-300/20',
    qrBg: 'bg-[#F4F6F9]',
    surfaceStyle: {
      backgroundImage: [
        'linear-gradient(132deg, #0B0E14 0%, #1F2633 19%, #0D1017 34%, #2B3445 50%, #0E1118 66%, #242C3B 84%, #090C11 100%)',
        'radial-gradient(ellipse at 72% 18%, rgba(190,210,240,0.12) 0%, transparent 48%)',
      ].join(', '),
      backgroundSize: '100% 100%, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(210,224,245,0.26), inset 0 -1px 0 rgba(0,0,0,0.65)',
    exportCss:
      'background-color: #12161E; background-image: linear-gradient(132deg, #0B0E14 0%, #1F2633 19%, #0D1017 34%, #2B3445 50%, #0E1118 66%, #242C3B 84%, #090C11 100%); box-shadow: inset 0 1px 0 rgba(210,224,245,0.26), inset 0 -1px 0 rgba(0,0,0,0.65);',
  },

  // =========================================================================
  // TACTILE TEXTURES (5) — Fine Paper, Woven Linen, Stone & Leather
  // =========================================================================
  {
    id: 'linen_ivory',
    category: 'texture',
    name: '리넨 아이보리',
    nameEn: 'Linen Ivory',
    shortLabel: '리넨',
    description: '가로·세로 직조 결이 살아 있는 고급 유럽산 리넨 카드지',
    descriptionEn: 'Fine woven cross-hatch linen cardstock in warm ivory',
    canvasHex: '#EFEBE2',
    accent: '#1E1B18',
    isLight: true,
    borderClass: 'border-[#1E1B18]/12',
    hairlineClass: 'border-[#1E1B18]/12',
    qrBg: 'bg-[#FAF8F3]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(0deg, rgba(84,72,56,0.048) 0px, rgba(84,72,56,0.048) 1px, transparent 1px, transparent 4px)',
        'repeating-linear-gradient(90deg, rgba(84,72,56,0.042) 0px, rgba(84,72,56,0.042) 1px, transparent 1px, transparent 4px)',
        'radial-gradient(ellipse at 50% 45%, rgba(255,253,248,0.62) 0%, rgba(214,205,188,0.32) 100%)',
      ].join(', '),
      backgroundSize: '4px 4px, 4px 4px, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.55), inset 0 -1px 0 rgba(60,50,36,0.08)',
    exportCss:
      'background-color: #EFEBE2; background-image: repeating-linear-gradient(0deg, rgba(84,72,56,0.048) 0px, rgba(84,72,56,0.048) 1px, transparent 1px, transparent 4px), repeating-linear-gradient(90deg, rgba(84,72,56,0.042) 0px, rgba(84,72,56,0.042) 1px, transparent 1px, transparent 4px), radial-gradient(ellipse at 50% 45%, rgba(255,253,248,0.62) 0%, rgba(214,205,188,0.32) 100%);',
  },
  {
    id: 'washi_hanji',
    category: 'texture',
    name: '한지 텍스처',
    nameEn: 'Hanji Fiber',
    shortLabel: '한지',
    description: '닥나무 섬유 결을 은은하게 담은 전통 수제 한지 질감',
    descriptionEn: 'Organic mulberry fiber texture inspired by Korean handmade hanji',
    canvasHex: '#EBE5D6',
    accent: '#1D1A15',
    isLight: true,
    borderClass: 'border-[#1D1A15]/12',
    hairlineClass: 'border-[#1D1A15]/12',
    qrBg: 'bg-[#F8F5EC]',
    surfaceStyle: {
      backgroundImage: [
        HANJI_FIBERS,
        HANJI_GRAIN,
        'radial-gradient(ellipse at 25% 20%, rgba(255,252,244,0.55) 0%, transparent 62%)',
        'radial-gradient(ellipse at 78% 82%, rgba(196,182,155,0.28) 0%, transparent 60%)',
      ].join(', '),
      backgroundSize: '220px 220px, 180px 180px, 100% 100%, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,252,244,0.48), inset 0 -1px 0 rgba(70,58,40,0.08)',
    exportCss:
      `background-color: #EBE5D6; background-image: ${HANJI_FIBERS}, radial-gradient(ellipse at 25% 20%, rgba(255,252,244,0.55) 0%, transparent 62%), radial-gradient(ellipse at 78% 82%, rgba(196,182,155,0.28) 0%, transparent 60%);`,
  },
  {
    id: 'marble_alabaster',
    category: 'texture',
    name: '알라바스터 마블',
    nameEn: 'Alabaster Marble',
    shortLabel: '마블',
    description: '담백한 회백색 마블 결이 스민 갤러리 무드의 천연석 질감',
    descriptionEn: 'Honed alabaster stone with restrained architectural grey veining',
    canvasHex: '#E9E8E5',
    accent: '#1A1A1A',
    isLight: true,
    borderClass: 'border-[#1A1A1A]/12',
    hairlineClass: 'border-[#1A1A1A]/12',
    qrBg: 'bg-[#F8F8F7]',
    surfaceStyle: {
      backgroundImage: [
        MARBLE_VEINS,
        'radial-gradient(ellipse at 18% 22%, rgba(255,255,255,0.68) 0%, transparent 56%)',
        'radial-gradient(ellipse at 82% 76%, rgba(160,158,154,0.22) 0%, transparent 58%)',
        FINE_GRAIN_LIGHT,
      ].join(', '),
      backgroundSize: 'cover, 100% 100%, 100% 100%, 180px 180px',
      backgroundPosition: 'center, center, center, center',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.65), inset 0 -1px 0 rgba(0,0,0,0.08)',
    exportCss:
      `background-color: #E9E8E5; background-image: ${MARBLE_VEINS}, radial-gradient(ellipse at 18% 22%, rgba(255,255,255,0.68) 0%, transparent 56%), radial-gradient(ellipse at 82% 76%, rgba(160,158,154,0.22) 0%, transparent 58%); background-size: cover, 100% 100%, 100% 100%;`,
  },
  {
    id: 'saffiano_obsidian',
    category: 'texture',
    name: '사피아노 블랙',
    nameEn: 'Saffiano Noir',
    shortLabel: '사피아노',
    description: '45도 교차 엠보 패턴으로 절제된 깊이감을 주는 가죽 텍스처',
    descriptionEn: 'Fine diagonal cross-hatch embossed leather finish in deep noir',
    canvasHex: '#161619',
    accent: '#F7F7F8',
    isLight: false,
    borderClass: 'border-white/14',
    hairlineClass: 'border-white/14',
    qrBg: 'bg-[#F6F6F7]',
    surfaceStyle: {
      backgroundImage: [
        'repeating-linear-gradient(45deg, rgba(255,255,255,0.036) 0px, rgba(255,255,255,0.036) 1px, transparent 1px, transparent 5px)',
        'repeating-linear-gradient(-45deg, rgba(255,255,255,0.026) 0px, rgba(255,255,255,0.026) 1px, transparent 1px, transparent 5px)',
        'radial-gradient(ellipse at 30% 18%, rgba(255,255,255,0.065) 0%, transparent 62%)',
      ].join(', '),
      backgroundSize: '7px 7px, 7px 7px, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.6)',
    exportCss:
      'background-color: #161619; background-image: repeating-linear-gradient(45deg, rgba(255,255,255,0.036) 0px, rgba(255,255,255,0.036) 1px, transparent 1px, transparent 5px), repeating-linear-gradient(-45deg, rgba(255,255,255,0.026) 0px, rgba(255,255,255,0.026) 1px, transparent 1px, transparent 5px), radial-gradient(ellipse at 30% 18%, rgba(255,255,255,0.065) 0%, transparent 62%);',
  },
  {
    id: 'architectural_concrete',
    category: 'texture',
    name: '노출 콘크리트',
    nameEn: 'Raw Concrete',
    shortLabel: '콘크리트',
    description: '미네랄 입자와 흙손 자국이 느껴지는 건축적 노출 콘크리트',
    descriptionEn: 'Exposed architectural concrete with mineral grain and soft mottling',
    canvasHex: '#4A4D52',
    accent: '#F6F7F8',
    isLight: false,
    borderClass: 'border-white/15',
    hairlineClass: 'border-white/15',
    qrBg: 'bg-[#F4F5F6]',
    surfaceStyle: {
      backgroundImage: [
        CONCRETE_GRAIN,
        'radial-gradient(ellipse at 22% 28%, rgba(165,170,178,0.18) 0%, transparent 55%)',
        'radial-gradient(ellipse at 78% 70%, rgba(24,26,30,0.32) 0%, transparent 62%)',
        'linear-gradient(140deg, #52565C 0%, #43464B 52%, #4D5056 100%)',
      ].join(', '),
      backgroundSize: '180px 180px, 100% 100%, 100% 100%, 100% 100%',
    },
    rimShadow: 'inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -1px 0 rgba(0,0,0,0.35)',
    exportCss:
      'background-color: #4A4D52; background-image: radial-gradient(ellipse at 22% 28%, rgba(165,170,178,0.18) 0%, transparent 55%), radial-gradient(ellipse at 78% 70%, rgba(24,26,30,0.32) 0%, transparent 62%), linear-gradient(140deg, #52565C 0%, #43464B 52%, #4D5056 100%);',
  },
];

export const METALLIC_THEME_PRESETS = SPECIAL_SURFACE_THEMES.filter(
  (item) => item.category === 'metallic'
);

export const TEXTURE_THEME_PRESETS = SPECIAL_SURFACE_THEMES.filter(
  (item) => item.category === 'texture'
);

const SPECIAL_SURFACE_MAP = new Map<string, SpecialSurfaceThemeDefinition>(
  SPECIAL_SURFACE_THEMES.map((item) => [item.id, item])
);

export function getSpecialSurfaceTheme(theme?: CardTheme | string): SpecialSurfaceThemeDefinition | undefined {
  if (!theme) return undefined;
  return SPECIAL_SURFACE_MAP.get(theme);
}

export function getThemeCategory(theme?: CardTheme | string): CardThemeCategory {
  const special = getSpecialSurfaceTheme(theme);
  return special ? special.category : 'paper';
}

export function isSpecialSurfaceTheme(theme?: CardTheme | string): boolean {
  return Boolean(getSpecialSurfaceTheme(theme));
}
