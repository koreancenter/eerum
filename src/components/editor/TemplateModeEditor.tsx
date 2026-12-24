import React, { useEffect, useRef, useState } from 'react';
import {
  CardTheme,
  CardLayoutType,
  CardFeatures,
  CardData,
  CardBackLayout,
  CardTypeScale,
  type BgOverlayStrength,
  type BgTextTone,
} from '../../types/card';
import {
  LAYOUT_PRESETS,
  isVerticalLayout,
  normalizeHexColor,
  resolveThemeStyles,
  resolveBgImageReadability,
} from '../../constants/templates';
import {
  CARD_FONT_PRESETS,
  type CardFontGroup,
  ensureAllCardFontsLoaded,
  resolveCardFont,
} from '../../constants/cardFonts';
import {
  type CardThemeCategory,
  METALLIC_THEME_PRESETS,
  TEXTURE_THEME_PRESETS,
  getSpecialSurfaceTheme,
  getThemeCategory,
} from '../../constants/cardSurfaceThemes';
import { ArrowLeft, ArrowRight, ImagePlus, Pipette, Trash2 } from 'lucide-react';
import { THEME_OPTIONS } from '../CardEditorModal';
import { APP_BASE_DOMAIN } from '@/utils/cardSerializer';
import { cropAndCompressCardImage } from '../../utils/imageProcess';
import { LayoutMiniWireframe } from './LayoutMiniWireframe';
import { CategorySelectSection, EDITOR_INPUT_CLASS } from './CategorySelectSection';
import { ProfileFieldsGroup } from './ProfileFieldsGroup';
import { useLocale } from '../../hooks/useLocale';

interface TemplateModeEditorProps {
  theme: CardTheme;
  layoutType: CardLayoutType;
  onChangeTheme: (theme: CardTheme) => void;
  onChangeLayout: (layout: CardLayoutType) => void;
  formData: CardData;
  onChangeFormField: (field: keyof CardData, value: string) => void;
  features: CardFeatures;
  onChangeFeatures: React.Dispatch<React.SetStateAction<CardFeatures>>;
  slug: string;
  onChangeSlug: (slug: string) => void;
  customDomain: string;
  onChangeCustomDomain: (dom: string) => void;
  category: string;
  onChangeCategory: (cat: string) => void;
  isDefault: boolean;
  onChangeIsDefault: (isDef: boolean) => void;
  isMyCardMode: boolean;
  subTab: 'visual_atelier' | 'identity_profile';
  onChangeSubTab: (tab: 'visual_atelier' | 'identity_profile') => void;
  notes?: string;
  onChangeNotes?: (notes: string) => void;
  metAt?: string;
  onChangeMetAt?: (metAt: string) => void;
  metLocation?: string;
  onChangeMetLocation?: (metLocation: string) => void;
  onPreviewBack?: () => void;
}

export const TemplateModeEditor: React.FC<TemplateModeEditorProps> = ({
  theme,
  layoutType,
  onChangeTheme,
  onChangeLayout,
  formData,
  onChangeFormField,
  features,
  onChangeFeatures,
  slug,
  onChangeSlug,
  customDomain,
  onChangeCustomDomain,
  category,
  onChangeCategory,
  isDefault,
  onChangeIsDefault,
  isMyCardMode,
  subTab,
  onChangeSubTab,
  notes,
  onChangeNotes,
  metAt,
  onChangeMetAt,
  metLocation,
  onChangeMetLocation,
  onPreviewBack,
}) => {
  const { isEn, t } = useLocale();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bgImageInputRef = useRef<HTMLInputElement>(null);
  const [isProcessingBgImage, setIsProcessingBgImage] = useState(false);
  const [hoveredLayoutId, setHoveredLayoutId] = useState<CardLayoutType | null>(null);
  const [fontFilter, setFontFilter] = useState<'all' | 'kr' | 'en'>('all');
  const [showAllFonts, setShowAllFonts] = useState(false);
  const [surfaceTab, setSurfaceTab] = useState<CardThemeCategory>(() => getThemeCategory(theme));

  useEffect(() => {
    ensureAllCardFontsLoaded();
  }, []);

  const activeFontPreset = resolveCardFont(features.font_family);
  const visibleFontPresets = CARD_FONT_PRESETS.filter((preset) => {
    if (fontFilter === 'all') return true;
    if (preset.group === 'default') return true;
    if (fontFilter === 'kr') return preset.group === 'kr_sans' || preset.group === 'kr_serif';
    return preset.group === 'en';
  });
  const canCollapseFonts = fontFilter === 'all' && visibleFontPresets.length > 6;
  const displayedFontPresets = (() => {
    if (!canCollapseFonts || showAllFonts) return visibleFontPresets;
    const baseSlice = visibleFontPresets.slice(0, 6);
    if (baseSlice.some((p) => p.id === activeFontPreset.id)) return baseSlice;
    const activeMatch = visibleFontPresets.find((p) => p.id === activeFontPreset.id);
    return activeMatch ? [...baseSlice.slice(0, 5), activeMatch] : baseSlice;
  })();
  const hiddenFontsCount = Math.max(0, visibleFontPresets.length - displayedFontPresets.length);

  const FONT_FILTER_TABS: { id: 'all' | 'kr' | 'en'; label: string; labelEn: string }[] = [
    { id: 'all', label: '전체', labelEn: 'All' },
    { id: 'kr', label: '한글 · 국영문', labelEn: 'Korean' },
    { id: 'en', label: '영문', labelEn: 'English' },
  ];

  const SURFACE_TABS: { id: CardThemeCategory; label: string; labelEn: string }[] = [
    { id: 'paper', label: '기본 지류', labelEn: 'Paper' },
    { id: 'metallic', label: '메탈릭', labelEn: 'Metallic' },
    { id: 'texture', label: '텍스처', labelEn: 'Texture' },
  ];

  const getFontGroupLabel = (group: 'default' | CardFontGroup): string => {
    if (group === 'kr_sans') return isEn ? 'KR Sans' : '고딕';
    if (group === 'kr_serif') return isEn ? 'KR Serif' : '명조';
    if (group === 'en') return isEn ? 'English' : '영문';
    return isEn ? 'Default' : '기본';
  };

  const activeLayoutPreset =
    LAYOUT_PRESETS.find((p) => p.id === (hoveredLayoutId || layoutType)) ||
    LAYOUT_PRESETS[0];

  const resolvedCanvasHex = resolveThemeStyles(theme, features.custom_bg_color).canvasHex;
  const activeCustomHex = normalizeHexColor(features.custom_bg_color);
  const activeSpecialSurface = !activeCustomHex ? getSpecialSurfaceTheme(theme) : undefined;
  const activeSurfaceOptions =
    surfaceTab === 'metallic' ? METALLIC_THEME_PRESETS : TEXTURE_THEME_PRESETS;
  const [hexInput, setHexInput] = useState<string>(activeCustomHex || resolvedCanvasHex);

  useEffect(() => {
    setHexInput(activeCustomHex || resolvedCanvasHex);
  }, [activeCustomHex, resolvedCanvasHex]);

  useEffect(() => {
    if (activeCustomHex) return;
    setSurfaceTab(getThemeCategory(theme));
  }, [theme, activeCustomHex]);

  const handleSelectPresetTheme = (nextTheme: CardTheme) => {
    onChangeTheme(nextTheme);
    onChangeFeatures((prev) => ({
      ...prev,
      custom_bg_color: '',
    }));
  };

  const handleColorPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.value.toUpperCase();
    setHexInput(picked);
    onChangeFeatures((prev) => ({
      ...prev,
      custom_bg_color: picked,
    }));
  };

  const handleHexInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.toUpperCase().replace(/[^#0-9A-F]/g, '');
    const formatted = raw.startsWith('#') ? raw.slice(0, 7) : `#${raw}`.slice(0, 7);
    setHexInput(formatted);

    const stripped = formatted.replace(/^#/, '');
    if (/^[0-9A-F]{6}$/.test(stripped)) {
      onChangeFeatures((prev) => ({
        ...prev,
        custom_bg_color: `#${stripped}`,
      }));
    }
  };

  const handleHexInputBlur = () => {
    const normalized = normalizeHexColor(hexInput);
    if (normalized) {
      setHexInput(normalized);
      onChangeFeatures((prev) => ({
        ...prev,
        custom_bg_color: normalized,
      }));
    } else {
      setHexInput(activeCustomHex || resolvedCanvasHex);
    }
  };

  const handleBgImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIsProcessingBgImage(true);
    try {
      const vertical = isVerticalLayout(layoutType);
      const result = await cropAndCompressCardImage(file, {
        targetWidth: vertical ? 675 : 1080,
        targetHeight: vertical ? 1080 : 600,
        quality: 0.85,
        format: 'image/webp',
        fillColor: resolvedCanvasHex,
      });

      // Sample average luminance on a tiny 16x16 canvas to auto-select light or dark text tone
      let suggestedTone: BgTextTone = 'auto';
      try {
        const probe = new Image();
        await new Promise<void>((resolve, reject) => {
          probe.onload = () => resolve();
          probe.onerror = () => reject(new Error('probe failed'));
          probe.src = result.dataUrl;
        });
        const c = document.createElement('canvas');
        c.width = 16;
        c.height = 16;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(probe, 0, 0, 16, 16);
          const pixels = ctx.getImageData(0, 0, 16, 16).data;
          let sumLum = 0;
          const count = pixels.length / 4;
          for (let i = 0; i < pixels.length; i += 4) {
            sumLum += 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
          }
          const avgLum = count > 0 ? sumLum / count : 160;
          suggestedTone = avgLum < 126 ? 'light' : 'dark';
        }
      } catch {
        suggestedTone = 'auto';
      }

      onChangeFeatures((prev) => ({
        ...prev,
        custom_bg_image: result.dataUrl,
        bg_overlay_strength: prev.bg_overlay_strength || 'medium',
        bg_text_tone: suggestedTone,
      }));
    } catch (err) {
      console.error('Background image upload error:', err);
    } finally {
      setIsProcessingBgImage(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      onChangeFeatures((prev) => ({ ...prev, custom_logo: base64 }));
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Minimal Border-Bottom Typographic Sub-Tab Switcher (Zero Box-in-Box) */}
      <div
        className="flex items-center gap-5 sm:gap-6 border-b border-[var(--editor-divider)]"
        role="tablist"
        aria-label={isEn ? 'Template editor sections' : '템플릿 편집 항목'}
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'visual_atelier'}
          onClick={() => onChangeSubTab('visual_atelier')}
          title={isEn ? 'Choose paper finish, background image, and card layout' : '지류 색상, 배경 이미지 및 명함 레이아웃 구도 선택'}
          className={`relative min-h-[40px] inline-flex items-center pb-1 text-xs tracking-wide cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none transition-colors ${
            subTab === 'visual_atelier'
              ? 'text-[var(--editor-text)] font-semibold'
              : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
          }`}
        >
          {isEn ? 'Materials & Layout' : '소재 및 구도'}
          {subTab === 'visual_atelier' && (
            <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[var(--app-accent)]" />
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'identity_profile'}
          onClick={() => onChangeSubTab('identity_profile')}
          title={isEn ? 'Enter name, affiliation, title, contact details, and address' : '성명, 소속, 직함, 연락처 및 주소 정보 입력'}
          className={`relative min-h-[40px] inline-flex items-center pb-1 text-xs tracking-wide cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none transition-colors ${
            subTab === 'identity_profile'
              ? 'text-[var(--editor-text)] font-semibold'
              : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
          }`}
        >
          {isEn ? 'Identity & Profile' : '인적 정보'}
          {subTab === 'identity_profile' && (
            <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[var(--app-accent)]" />
          )}
        </button>
      </div>

      {/* SUB-TAB 1: Curated Materials & Layout */}
      {subTab === 'visual_atelier' && (
        <div className="space-y-5 sm:space-y-6 lg:space-y-7 animate-in fade-in duration-150">
          {/* Paper & Finish: Paper / Metallic / Texture Tabs + Custom Color & Background Image */}
          <section className="space-y-3 sm:space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <h4
                className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide inline-block"
                title={isEn ? 'Paper presets, luxury metallic & textured finishes, custom HEX color, and background image' : '기본 지류, 메탈릭·텍스처 마감 테마, 사용자 HEX 색상 및 배경 이미지 설정'}
              >
                {isEn ? 'Paper & Finish' : '지류 및 마감'}
              </h4>

              <div
                role="tablist"
                aria-label={isEn ? 'Background finish category' : '배경 테마 유형'}
                className="inline-flex items-center gap-3 text-[11px]"
              >
                {SURFACE_TABS.map((tab) => {
                  const isActive = surfaceTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSurfaceTab(tab.id)}
                      className={`pb-0.5 border-b cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                        isActive
                          ? 'border-[var(--app-accent)] text-[var(--editor-text)] font-semibold'
                          : 'border-transparent text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                      }`}
                    >
                      {isEn ? tab.labelEn : tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {surfaceTab === 'paper' ? (
              /* Classic Paper Swatches + Custom Color Palette + HEX Input */
              <div className="flex flex-wrap items-center gap-2.5">
                {THEME_OPTIONS.map((themeOpt) => {
                  const isSelected = !activeCustomHex && theme === themeOpt.id;
                  const themeLabel = isEn ? themeOpt.description : themeOpt.name;
                  return (
                    <button
                      key={themeOpt.id}
                      type="button"
                      onClick={() => handleSelectPresetTheme(themeOpt.id)}
                      title={`${themeLabel} (${themeOpt.dotColor})`}
                      aria-label={`${themeLabel} (${themeOpt.dotColor})`}
                      aria-pressed={isSelected}
                      style={{ backgroundColor: themeOpt.dotColor }}
                      className={`w-9 h-9 sm:w-8 sm:h-8 rounded-full border cursor-pointer transition-transform hover:scale-105 focus-visible:outline-none ${
                        isSelected
                          ? 'border-black/25 dark:border-white/25 ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface)]'
                          : 'border-black/15 dark:border-white/20'
                      }`}
                    />
                  );
                })}

                <span className="w-px h-5 bg-[var(--editor-divider)] mx-0.5 shrink-0" aria-hidden="true" />

                {/* Custom Color Palette Picker */}
                <label
                  title={
                    activeCustomHex
                      ? isEn
                        ? `Custom color (${activeCustomHex}) · Click to change`
                        : `사용자 지정 색상 (${activeCustomHex}) · 클릭하여 변경`
                      : isEn
                        ? 'Pick a custom color from palette'
                        : '컬러 팔레트에서 사용자 색상 지정'
                  }
                  aria-label={isEn ? 'Pick a custom color from palette' : '컬러 팔레트에서 사용자 색상 지정'}
                  style={{ backgroundColor: activeCustomHex || resolvedCanvasHex }}
                  className={`relative w-9 h-9 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center cursor-pointer transition-transform hover:scale-105 shrink-0 ${
                    activeCustomHex
                      ? 'border-black/25 dark:border-white/25 ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface)]'
                      : 'border-dashed border-[var(--editor-input-border-hover)]'
                  }`}
                >
                  <Pipette
                    className="w-3.5 h-3.5 pointer-events-none"
                    style={{
                      color: resolveThemeStyles(theme, activeCustomHex || resolvedCanvasHex).isLight
                        ? '#1C1B1A'
                        : '#FAFAFA',
                    }}
                  />
                  <input
                    type="color"
                    value={activeCustomHex || resolvedCanvasHex}
                    onChange={handleColorPickerChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    aria-label={isEn ? 'Color palette' : '컬러 팔레트'}
                  />
                </label>

                {/* Direct HEX Input */}
                <input
                  type="text"
                  maxLength={7}
                  value={hexInput}
                  onChange={handleHexInputChange}
                  onBlur={handleHexInputBlur}
                  placeholder="#F8F7F4"
                  title={isEn ? 'Enter HEX color code directly (e.g. #1A2B3C)' : 'HEX 색상 코드 직접 입력 (예: #1A2B3C)'}
                  aria-label={isEn ? 'Enter HEX color code' : 'HEX 색상 코드 입력'}
                  className="w-[96px] h-10 sm:h-9 px-2.5 rounded-lg bg-[var(--editor-input-bg)] border border-[var(--editor-input-border)] hover:border-[var(--editor-input-border-hover)] focus:outline-none focus:border-[var(--app-accent)] focus:bg-[var(--editor-input-bg-focus)] text-[var(--editor-text)] placeholder:text-[var(--editor-placeholder)] font-mono text-xs uppercase tracking-wider transition-colors"
                />
              </div>
            ) : (
              /* Luxury Metallic & Tactile Texture Circular Swatches (unified with Paper dots) */
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5 min-h-[40px] sm:min-h-[36px]">
                  {activeSurfaceOptions.map((surfaceOpt) => {
                    const isSelected = !activeCustomHex && theme === surfaceOpt.id;
                    const displayLabel = isEn ? surfaceOpt.nameEn : surfaceOpt.name;
                    const displayDesc = isEn ? surfaceOpt.descriptionEn : surfaceOpt.description;
                    return (
                      <button
                        key={surfaceOpt.id}
                        type="button"
                        onClick={() => handleSelectPresetTheme(surfaceOpt.id)}
                        aria-label={`${displayLabel} · ${displayDesc}`}
                        aria-pressed={isSelected}
                        title={`${displayLabel} · ${displayDesc}`}
                        style={{
                          backgroundColor: surfaceOpt.canvasHex,
                          boxShadow: surfaceOpt.rimShadow,
                        }}
                        className={`relative w-9 h-9 sm:w-8 sm:h-8 rounded-full overflow-hidden border cursor-pointer transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none ${
                          isSelected
                            ? 'border-black/25 dark:border-white/25 ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface)]'
                            : surfaceOpt.isLight
                              ? 'border-black/15 dark:border-white/20'
                              : 'border-white/20'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 pointer-events-none"
                          style={surfaceOpt.surfaceStyle}
                        />
                      </button>
                    );
                  })}

                  <span
                    aria-live="polite"
                    className="ml-0.5 text-xs text-[var(--editor-muted)] truncate min-w-0"
                  >
                    {activeSpecialSurface && activeSpecialSurface.category === surfaceTab ? (
                      <span className="font-medium text-[var(--editor-text)]">
                        {isEn ? activeSpecialSurface.nameEn : activeSpecialSurface.name}
                      </span>
                    ) : (
                      <span>
                        {isEn ? 'Select finish' : '마감 선택'}
                      </span>
                    )}
                  </span>
                </div>
              </div>
            )}

            {/* Background Image Upload */}
            <div className="pt-0.5">
              <input
                type="file"
                ref={bgImageInputRef}
                accept="image/*"
                className="hidden"
                onChange={handleBgImageUpload}
              />
              {features.custom_bg_image ? (
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      disabled={isProcessingBgImage}
                      title={isEn ? 'Change background image' : '배경 이미지 변경'}
                      aria-label={isEn ? 'Change background image' : '배경 이미지 변경'}
                      className="group relative h-9 aspect-[9/5] rounded-lg overflow-hidden border border-[var(--editor-control-border)] hover:border-[var(--editor-input-border-hover)] cursor-pointer shrink-0 transition-colors"
                    >
                      <img
                        src={features.custom_bg_image}
                        alt={isEn ? 'Background image' : '배경 이미지'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => bgImageInputRef.current?.click()}
                      disabled={isProcessingBgImage}
                      title={isEn ? 'Select a different background image' : '다른 배경 이미지 선택'}
                      className="h-10 sm:h-9 px-3.5 rounded-lg border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] text-xs font-medium text-[var(--editor-label)] hover:text-[var(--editor-text)] cursor-pointer transition-colors"
                    >
                      {isProcessingBgImage
                        ? isEn ? 'Optimizing...' : '최적화 중...'
                        : isEn ? 'Change' : '변경'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeFeatures((prev) => ({ ...prev, custom_bg_image: '' }))
                      }
                      title={isEn ? 'Remove background image' : '배경 이미지 삭제'}
                      aria-label={isEn ? 'Remove background image' : '배경 이미지 삭제'}
                      className="h-10 w-10 sm:h-9 sm:w-9 rounded-lg border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] hover:border-rose-500/40 hover:bg-rose-500/10 text-[var(--editor-label)] hover:text-rose-500 inline-flex items-center justify-center cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5 stroke-[1.75]" />
                    </button>
                  </div>

                  {/* Minimal Single-Row Background Readability Controls (visible only with bg image) */}
                  {(() => {
                    const bgCfg = resolveBgImageReadability(
                      features,
                      resolveThemeStyles(theme, features.custom_bg_color).isLight
                    );
                    return (
                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          role="group"
                          aria-label={isEn ? 'Background overlay strength' : '배경 흐림·덮개 강도'}
                          className="inline-flex items-center p-0.5 rounded-lg bg-[var(--editor-control-bg)] border border-[var(--editor-control-border)]"
                        >
                          {(
                            [
                              { id: 'soft', label: '약함', labelEn: 'Soft' },
                              { id: 'medium', label: '보통', labelEn: 'Med' },
                              { id: 'strong', label: '강함', labelEn: 'Strong' },
                            ] as { id: BgOverlayStrength; label: string; labelEn: string }[]
                          ).map((opt) => {
                            const active = bgCfg.strength === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  onChangeFeatures((prev) => ({
                                    ...prev,
                                    bg_overlay_strength: opt.id,
                                  }))
                                }
                                className={`h-7 px-2.5 rounded-md text-[11px] cursor-pointer whitespace-nowrap transition-colors ${
                                  active
                                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                                    : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                                }`}
                              >
                                {isEn ? opt.labelEn : opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <div
                          role="group"
                          aria-label={isEn ? 'Text tone over background' : '배경 위 글자색'}
                          className="inline-flex items-center p-0.5 rounded-lg bg-[var(--editor-control-bg)] border border-[var(--editor-control-border)]"
                        >
                          {(
                            [
                              { id: 'dark', label: '어두운 글자', labelEn: 'Dark Text' },
                              { id: 'light', label: '밝은 글자', labelEn: 'Light Text' },
                            ] as { id: 'dark' | 'light'; label: string; labelEn: string }[]
                          ).map((opt) => {
                            const active =
                              opt.id === 'dark'
                                ? bgCfg.effectiveIsLight
                                : !bgCfg.effectiveIsLight;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  onChangeFeatures((prev) => ({
                                    ...prev,
                                    bg_text_tone: opt.id,
                                  }))
                                }
                                className={`h-7 px-2.5 rounded-md text-[11px] cursor-pointer whitespace-nowrap transition-colors ${
                                  active
                                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                                    : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                                }`}
                              >
                                {isEn ? opt.labelEn : opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => bgImageInputRef.current?.click()}
                  disabled={isProcessingBgImage}
                  title={isEn ? 'Upload an image for the card background' : '명함 배경으로 사용할 이미지 업로드'}
                  className="inline-flex items-center gap-2 h-10 sm:h-9 px-3.5 rounded-lg bg-[var(--editor-input-bg)] border border-dashed border-[var(--editor-input-border)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] text-xs font-medium text-[var(--editor-label)] hover:text-[var(--editor-text)] cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>
                    {isProcessingBgImage
                      ? isEn ? 'Optimizing...' : '최적화 중...'
                      : isEn ? 'Background Image' : '배경 이미지'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Architectural Layouts (Zero Box-in-Box, Stationary Inline Description Bar) */}
          <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 space-y-3 sm:space-y-3.5">
            <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide inline-block">
              {isEn ? 'Layout' : '레이아웃'}
            </h4>

            <div
              className="grid grid-cols-2 gap-2.5 sm:gap-3"
              onMouseLeave={() => setHoveredLayoutId(null)}
            >
              {LAYOUT_PRESETS.map((preset) => {
                const isSelected = layoutType === preset.id;
                const vertical = isVerticalLayout(preset.id);
                const presetName = isEn ? preset.nameEn : preset.name;
                const presetDesc = isEn ? preset.descriptionEn : preset.description;
                return (
                  <div key={preset.id} className="flex items-center justify-center">
                    <button
                      type="button"
                      onClick={() => onChangeLayout(preset.id)}
                      onMouseEnter={() => setHoveredLayoutId(preset.id)}
                      onFocus={() => setHoveredLayoutId(preset.id)}
                      onBlur={() =>
                        setHoveredLayoutId((prev) => (prev === preset.id ? null : prev))
                      }
                      aria-label={`${presetName} (${preset.aspectRatio}) · ${presetDesc}`}
                      aria-pressed={isSelected}
                      className={`${
                        vertical ? 'w-[56%] aspect-[5/8]' : 'w-full aspect-[9/5]'
                      } p-2.5 sm:p-3 rounded-lg border text-left cursor-pointer flex flex-col justify-between focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-colors ${
                        isSelected
                          ? 'bg-[var(--app-highlight)] border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/35'
                          : 'bg-[var(--editor-control-bg)] border-[var(--editor-control-border)] hover:border-[var(--editor-input-border-hover)]'
                      }`}
                    >
                      <LayoutMiniWireframe layoutId={preset.id} isSelected={isSelected} />
                    </button>
                  </div>
                );
              })}
            </div>

            {activeLayoutPreset && (
              <p
                aria-live="polite"
                className="min-h-[2.25rem] text-xs leading-[1.125rem] text-[var(--app-fg-muted,var(--app-text-muted))] transition-colors"
              >
                <span className="font-medium text-[var(--editor-text)]">
                  {isEn ? activeLayoutPreset.nameEn : activeLayoutPreset.name}
                </span>
                <span className="mx-1.5 opacity-50" aria-hidden="true">
                  ·
                </span>
                <span>{isEn ? activeLayoutPreset.descriptionEn : activeLayoutPreset.description}</span>
              </p>
            )}
          </section>

          {/* Typography: High-Readability Korean & English Font Selector */}
          <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 space-y-3 sm:space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide inline-block">
                {isEn ? 'Typography' : '서체'}
              </h4>

              <div
                role="tablist"
                aria-label={isEn ? 'Filter fonts by script' : '서체 언어 필터'}
                className="inline-flex items-center gap-3 text-[11px]"
              >
                {FONT_FILTER_TABS.map((tab) => {
                  const isActive = fontFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setFontFilter(tab.id)}
                      className={`pb-0.5 border-b cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                        isActive
                          ? 'border-[var(--app-accent)] text-[var(--editor-text)] font-semibold'
                          : 'border-transparent text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                      }`}
                    >
                      {isEn ? tab.labelEn : tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {displayedFontPresets.map((preset) => {
                const isSelected = activeFontPreset.id === preset.id;
                const displayName = isEn ? preset.nameEn : preset.name;
                const shortSample =
                  preset.group === 'en' ? 'Abc' : isEn ? 'Aa' : '가나';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      onChangeFeatures((prev) => ({
                        ...prev,
                        font_family: preset.id,
                      }))
                    }
                    aria-pressed={isSelected}
                    title={`${displayName} (${getFontGroupLabel(preset.group)}) · ${isEn ? preset.descriptionEn : preset.description}`}
                    className={`h-10 px-2.5 rounded-lg border text-left cursor-pointer flex items-center gap-2 min-w-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-colors ${
                      isSelected
                        ? 'bg-[var(--app-highlight)] border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/35'
                        : 'bg-[var(--editor-control-bg)] border-[var(--editor-control-border)] hover:border-[var(--editor-input-border-hover)]'
                    }`}
                  >
                    <span
                      style={preset.cssFamily ? { fontFamily: preset.cssFamily } : undefined}
                      className="text-sm font-semibold tracking-tight text-[var(--editor-text)] shrink-0 leading-none"
                    >
                      {shortSample}
                    </span>
                    <span className="text-[11px] font-medium text-[var(--editor-label)] truncate min-w-0 flex-1">
                      {displayName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <p
                aria-live="polite"
                className="text-[11.5px] leading-snug text-[var(--app-fg-muted,var(--app-text-muted))] truncate min-w-0"
              >
                <span className="font-medium text-[var(--editor-text)]">
                  {isEn ? activeFontPreset.nameEn : activeFontPreset.name}
                </span>
                <span className="mx-1.5 opacity-50" aria-hidden="true">
                  ·
                </span>
                <span>{getFontGroupLabel(activeFontPreset.group)}</span>
              </p>

              {canCollapseFonts && (
                <button
                  type="button"
                  onClick={() => setShowAllFonts((prev) => !prev)}
                  className="text-[11px] font-medium text-[var(--editor-label)] hover:text-[var(--editor-text)] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  {showAllFonts
                    ? isEn
                      ? 'Show less'
                      : '접기'
                    : isEn
                      ? `More (+${hiddenFontsCount})`
                      : `더보기 (+${hiddenFontsCount})`}
                </button>
              )}
            </div>

            {/* Name & Body Type Scale Fine-Tuning */}
            <div className="pt-2 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Name Size' : '이름 크기'}
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[var(--editor-control-bg)] border border-[var(--editor-control-border)]">
                  {(
                    [
                      { id: 'sm', label: '작게', labelEn: 'S' },
                      { id: 'md', label: '기본', labelEn: 'M' },
                      { id: 'lg', label: '크게', labelEn: 'L' },
                    ] as { id: CardTypeScale; label: string; labelEn: string }[]
                  ).map((opt) => {
                    const isSelected = (features.name_scale || 'md') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          onChangeFeatures((prev) => ({ ...prev, name_scale: opt.id }))
                        }
                        className={`h-8 sm:h-7 rounded-md text-[11px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                          isSelected
                            ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                            : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                        }`}
                      >
                        {isEn ? opt.labelEn : opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Detail Size' : '본문 크기'}
                </span>
                <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[var(--editor-control-bg)] border border-[var(--editor-control-border)]">
                  {(
                    [
                      { id: 'sm', label: '작게', labelEn: 'S' },
                      { id: 'md', label: '기본', labelEn: 'M' },
                      { id: 'lg', label: '크게', labelEn: 'L' },
                    ] as { id: CardTypeScale; label: string; labelEn: string }[]
                  ).map((opt) => {
                    const isSelected = (features.body_scale || 'md') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() =>
                          onChangeFeatures((prev) => ({ ...prev, body_scale: opt.id }))
                        }
                        className={`h-8 sm:h-7 rounded-md text-[11px] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                          isSelected
                            ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                            : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                        }`}
                      >
                        {isEn ? opt.labelEn : opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Accent / Ink Color Fine-Tuning */}
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[var(--editor-label)]">
                  {isEn ? 'Ink & Accent' : '강조색 · 잉크'}
                </span>
                {normalizeHexColor(features.accent_color) && (
                  <button
                    type="button"
                    onClick={() =>
                      onChangeFeatures((prev) => ({ ...prev, accent_color: '' }))
                    }
                    className="text-[11px] text-[var(--editor-muted)] hover:text-[var(--editor-text)] cursor-pointer transition-colors"
                  >
                    {isEn ? 'Reset auto' : '자동 복원'}
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { hex: '', label: '기본 자동', labelEn: 'Auto' },
                    { hex: '#1C1B1A', label: '차콜', labelEn: 'Charcoal' },
                    { hex: '#142A4A', label: '딥 네이비', labelEn: 'Deep Navy' },
                    { hex: '#6B2737', label: '버건디', labelEn: 'Burgundy' },
                    { hex: '#194332', label: '딥 포레스트', labelEn: 'Deep Forest' },
                    { hex: '#8A6532', label: '브론즈 골드', labelEn: 'Bronze Gold' },
                  ] as const
                ).map((swatch) => {
                  const activeAccentHex = normalizeHexColor(features.accent_color) || '';
                  const isSelected = activeAccentHex === swatch.hex;
                  const swatchLabel = isEn ? swatch.labelEn : swatch.label;
                  if (!swatch.hex) {
                    return (
                      <button
                        key="auto"
                        type="button"
                        aria-pressed={isSelected}
                        title={swatchLabel}
                        aria-label={swatchLabel}
                        onClick={() =>
                          onChangeFeatures((prev) => ({ ...prev, accent_color: '' }))
                        }
                        className={`h-8 sm:h-7 px-2.5 rounded-full border text-[11px] cursor-pointer transition-colors focus-visible:outline-none ${
                          isSelected
                            ? 'border-[var(--app-accent)] bg-[var(--app-highlight)] text-[var(--editor-text)] font-semibold'
                            : 'border-[var(--editor-control-border)] text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                        }`}
                      >
                        {swatchLabel}
                      </button>
                    );
                  }
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      aria-pressed={isSelected}
                      title={`${swatchLabel} (${swatch.hex})`}
                      aria-label={`${swatchLabel} (${swatch.hex})`}
                      onClick={() =>
                        onChangeFeatures((prev) => ({ ...prev, accent_color: swatch.hex }))
                      }
                      style={{ backgroundColor: swatch.hex }}
                      className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full border cursor-pointer transition-transform hover:scale-105 focus-visible:outline-none ${
                        isSelected
                          ? 'border-black/30 dark:border-white/30 ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface)]'
                          : 'border-black/15 dark:border-white/20'
                      }`}
                    />
                  );
                })}

                <label
                  title={isEn ? 'Pick custom ink color' : '사용자 강조색 직접 선택'}
                  aria-label={isEn ? 'Pick custom ink color' : '사용자 강조색 직접 선택'}
                  style={{
                    backgroundColor:
                      normalizeHexColor(features.accent_color) ||
                      resolveThemeStyles(theme, features.custom_bg_color).accent,
                  }}
                  className={`relative w-7 h-7 sm:w-6 sm:h-6 rounded-full border border-dashed border-[var(--editor-input-border-hover)] flex items-center justify-center cursor-pointer transition-transform hover:scale-105 shrink-0`}
                >
                  <Pipette
                    className="w-3 h-3 pointer-events-none"
                    style={{
                      color: resolveThemeStyles(
                        theme,
                        normalizeHexColor(features.accent_color) ||
                          resolveThemeStyles(theme, features.custom_bg_color).accent
                      ).isLight
                        ? '#1C1B1A'
                        : '#FAFAFA',
                    }}
                  />
                  <input
                    type="color"
                    value={
                      normalizeHexColor(features.accent_color) ||
                      resolveThemeStyles(theme, features.custom_bg_color).accent
                    }
                    onChange={(e) =>
                      onChangeFeatures((prev) => ({
                        ...prev,
                        accent_color: e.target.value.toUpperCase(),
                      }))
                    }
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    aria-label={isEn ? 'Custom ink color picker' : '사용자 강조색 팔레트'}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Back Face Layout & Item Visibility */}
          <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 space-y-3 sm:space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide inline-block">
                {isEn ? 'Back Face' : '뒷면 구성'}
              </h4>
              {onPreviewBack && (
                <button
                  type="button"
                  onClick={onPreviewBack}
                  className="text-[11px] font-medium text-[var(--editor-muted)] hover:text-[var(--editor-text)] cursor-pointer transition-colors"
                >
                  {isEn ? 'View back →' : '뒷면 보기 →'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'editorial_split', label: '기본 분할', labelEn: 'Split' },
                  { id: 'centered_qr', label: 'QR 중앙', labelEn: 'QR Center' },
                  { id: 'minimal_statement', label: '미니멀 문구', labelEn: 'Minimal' },
                ] as { id: CardBackLayout; label: string; labelEn: string }[]
              ).map((preset) => {
                const isSelected = (features.back_layout || 'editorial_split') === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      onChangeFeatures((prev) => ({ ...prev, back_layout: preset.id }));
                      onPreviewBack?.();
                    }}
                    className={`h-10 sm:h-9 px-2 rounded-lg border text-xs cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                      isSelected
                        ? 'bg-[var(--app-highlight)] border-[var(--app-accent)] text-[var(--editor-text)] font-semibold ring-1 ring-[var(--app-accent)]/35'
                        : 'bg-[var(--editor-control-bg)] border-[var(--editor-control-border)] text-[var(--editor-muted)] hover:text-[var(--editor-text)] hover:border-[var(--editor-input-border-hover)] font-medium'
                    }`}
                  >
                    {isEn ? preset.labelEn : preset.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {(
                [
                  { key: 'show_back_title', label: '제목', labelEn: 'Title' },
                  { key: 'show_back_subtitle', label: '부제', labelEn: 'Subtitle' },
                  { key: 'show_back_qr', label: 'QR', labelEn: 'QR' },
                  { key: 'show_back_website', label: '웹주소', labelEn: 'Web' },
                  { key: 'show_back_address', label: '주소', labelEn: 'Address' },
                ] as const
              ).map((item) => {
                const isOn = features[item.key] !== false;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={isOn}
                    onClick={() => {
                      onChangeFeatures((prev) => ({
                        ...prev,
                        [item.key]: prev[item.key] === false,
                      }));
                      onPreviewBack?.();
                    }}
                    className={`h-8 sm:h-7 px-3 rounded-full border text-[11px] cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                      isOn
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] border-[var(--app-accent)] font-semibold'
                        : 'bg-transparent border-[var(--editor-control-border)] text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                    }`}
                  >
                    {isEn ? item.labelEn : item.label}
                  </button>
                );
              })}
            </div>
          </section>

          <div className="border-t border-[var(--editor-divider)] pt-4 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onChangeSubTab('identity_profile')}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--editor-label)] hover:text-[var(--editor-text)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>{isEn ? 'Edit Profile Details' : '인적 정보 수정'}</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: Identity Profile */}
      {subTab === 'identity_profile' && (
        <div className="space-y-4 sm:space-y-6 lg:space-y-8 animate-in fade-in duration-150">
          <ProfileFieldsGroup
            formData={formData}
            onChangeField={onChangeFormField}
            variant="detailed"
            features={features}
            onChangeFeatures={onChangeFeatures}
          />

          {/* Monogram & Mark */}
          <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 lg:pt-8 space-y-3 sm:space-y-4">
            <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide">
              {isEn ? 'Monogram & Logo' : '모노그램 및 심볼'}
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Monogram' : '모노그램'}
                </label>
                <input
                  type="text"
                  maxLength={4}
                  value={features.monogram_text || ''}
                  onChange={(e) =>
                    onChangeFeatures((prev) => ({
                      ...prev,
                      monogram_text: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="PG"
                  className={`${EDITOR_INPUT_CLASS} font-mono uppercase tracking-widest`}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Logo Image' : '로고 이미지'}
                </label>
                <input
                  type="file"
                  ref={logoInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                {features.custom_logo ? (
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-lg bg-[var(--editor-input-bg)] border border-[var(--editor-input-border)]">
                    <img
                      src={features.custom_logo}
                      alt={isEn ? 'Logo' : '로고'}
                      referrerPolicy="no-referrer"
                      className="h-6 w-auto max-w-[80px] object-contain rounded"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChangeFeatures((prev) => ({ ...prev, custom_logo: undefined }))
                      }
                      className="p-1 rounded-md text-[var(--editor-label)] hover:text-[var(--editor-text)] hover:bg-[var(--app-surface)] cursor-pointer"
                      title={t.common.delete}
                      aria-label={t.common.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5 stroke-[1.75]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full px-3.5 py-2 sm:py-2.5 rounded-lg bg-[var(--editor-input-bg)] border border-dashed border-[var(--editor-input-border)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] text-[var(--editor-label)] hover:text-[var(--editor-text)] cursor-pointer text-xs sm:text-[13px] font-medium text-center transition-colors"
                  >
                    {isEn ? 'Choose Image' : '이미지 선택'}
                  </button>
                )}
              </div>
            </div>
          </section>

          {/* Address Slug & Classification */}
          <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 lg:pt-8 space-y-3 sm:space-y-4">
            <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide">
              {isMyCardMode
                ? isEn ? 'Card URL & Classification' : '고유 주소 및 분류'
                : isEn ? 'Website & Vault Classification' : '웹사이트 및 보관함 분류'}
            </h4>

            {isMyCardMode ? (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--editor-label)] block">
                    {isEn ? 'Web Address' : '웹 주소'}
                  </label>
                  <div className="flex items-center rounded-lg bg-[var(--editor-input-bg)] border border-[var(--editor-input-border)] hover:border-[var(--editor-input-border-hover)] focus-within:border-[var(--app-accent)] focus-within:bg-[var(--editor-input-bg-focus)] overflow-hidden transition-colors">
                    <span className="px-3 py-2 sm:px-3.5 sm:py-2.5 text-[var(--editor-muted)] font-mono select-none text-xs shrink-0 border-r border-[var(--editor-input-border)]">
                      {APP_BASE_DOMAIN}/card/
                    </span>
                    <input
                      type="text"
                      value={slug}
                      onChange={(e) =>
                        onChangeSlug(
                          e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')
                        )
                      }
                      placeholder="master"
                      className="w-full px-3 py-2 sm:px-3.5 sm:py-2.5 bg-transparent text-[var(--editor-text)] placeholder:text-[var(--editor-placeholder)] focus:outline-none font-mono text-[13px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-[var(--editor-label)] block">
                      {isEn ? 'Custom Domain' : '커스텀 도메인'}
                    </label>
                    <input
                      type="text"
                      value={customDomain}
                      onChange={(e) => onChangeCustomDomain(e.target.value)}
                      placeholder="card.domain.com"
                      className={`${EDITOR_INPUT_CLASS} font-mono`}
                    />
                  </div>
                  <CategorySelectSection
                    category={category}
                    onChangeCategory={onChangeCategory}
                  />
                </div>

                <div className="pt-0.5 sm:pt-1">
                  <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={isDefault}
                      onChange={(e) => onChangeIsDefault(e.target.checked)}
                      className="w-4 h-4 rounded-[4px] accent-[var(--app-accent)] ring-1 ring-[var(--editor-checkbox-border)] cursor-pointer"
                    />
                    <span className="text-xs font-medium text-[var(--editor-label)]">
                      {isEn ? 'Set as primary card' : '대표 명함으로 설정'}
                    </span>
                  </label>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--editor-label)] block">
                    {isEn ? 'Website' : '웹사이트'}
                  </label>
                  <input
                    type="url"
                    value={formData.website}
                    onChange={(e) => onChangeFormField('website', e.target.value)}
                    placeholder="https://example.com"
                    className={`${EDITOR_INPUT_CLASS} font-mono`}
                  />
                </div>
                <CategorySelectSection
                  category={category}
                  onChangeCategory={onChangeCategory}
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--editor-label)] block">
                    {isEn ? 'Meeting Date' : '만난 날짜'}
                  </label>
                  <input
                    type="date"
                    value={metAt || ''}
                    onChange={(e) => onChangeMetAt?.(e.target.value)}
                    className={`${EDITOR_INPUT_CLASS} font-mono`}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--editor-label)] block">
                    {isEn ? 'Meeting Place / Event' : '만난 장소 / 행사'}
                  </label>
                  <input
                    type="text"
                    value={metLocation || ''}
                    onChange={(e) => onChangeMetLocation?.(e.target.value)}
                    placeholder={isEn ? 'e.g., COEX Conference, Seoul' : '예: COEX 컨퍼런스, 삼성역'}
                    className={EDITOR_INPUT_CLASS}
                  />
                </div>
                <div className="sm:col-span-2 space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[var(--editor-label)] block">
                      {isEn ? 'Private Memo' : '개인 메모 (비공개)'}
                    </label>
                    <span className="text-[10px] text-[var(--editor-muted)] font-mono">
                      {isEn ? `${(notes || '').length} chars` : `${(notes || '').length}자`}
                    </span>
                  </div>
                  <textarea
                    value={notes || ''}
                    onChange={(e) => onChangeNotes?.(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Record conversation highlights, context, or follow-up plans (searchable in Vault)'
                        : '대화 내용, 연락처 특징, 후속 미팅 계획 등을 기록하세요 (보관함 검색 시 활용됨)'
                    }
                    rows={2}
                    className={`${EDITOR_INPUT_CLASS} resize-y text-xs`}
                  />
                </div>
              </div>
            )}
          </section>

          <div className="border-t border-[var(--editor-divider)] pt-4 flex items-center justify-end">
            <button
              type="button"
              onClick={() => onChangeSubTab('visual_atelier')}
              className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--editor-text)] hover:opacity-75 transition-opacity cursor-pointer"
            >
              <span>{isEn ? 'Next: Materials & Layout' : '다음: 소재 및 구도 선택'}</span>
              <ArrowRight className="w-3.5 h-3.5 stroke-[1.75]" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
