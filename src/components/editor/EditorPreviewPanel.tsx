import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, RefreshCw } from 'lucide-react';
import { CardCreationMode, CardLayoutType, CardTheme, CardFeatures, CardData } from '../../types/card';
import { isVerticalLayout, normalizeHexColor, resolveThemeStyles } from '../../constants/templates';
import { getSpecialSurfaceTheme } from '../../constants/cardSurfaceThemes';
import { useCardTilt } from '../../hooks/useCardTilt';
import { BusinessCardFront } from '../BusinessCardFront';
import { BusinessCardBack } from '../BusinessCardBack';
import { SandboxedCardRenderer } from '../SandboxedCardRenderer';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { useLocale } from '../../hooks/useLocale';

interface EditorPreviewPanelProps {
  creationMode: CardCreationMode;
  layoutType: CardLayoutType;
  theme: CardTheme;
  features: CardFeatures;
  formData: CardData;
  effectiveUrl: string;
  effectiveDisplayUrl: string;
  frontImageUrl?: string;
  backImageUrl?: string;
  htmlFront: string;
  htmlBack: string;
  previewFace: 'front' | 'back';
  onFlipPreviewFace: () => void;
  onSetPreviewFace?: (face: 'front' | 'back') => void;
  onExpandPreview?: () => void;
  isMobileModal?: boolean;
  inlineCompact?: boolean;
}

export const EditorPreviewPanel: React.FC<EditorPreviewPanelProps> = ({
  creationMode,
  layoutType,
  theme,
  features,
  formData,
  effectiveUrl,
  effectiveDisplayUrl,
  frontImageUrl,
  backImageUrl,
  htmlFront,
  htmlBack,
  previewFace,
  onFlipPreviewFace,
  onSetPreviewFace,
  onExpandPreview,
  isMobileModal = false,
  inlineCompact = false,
}) => {
  const { isEn } = useLocale();
  const isCompletelyEmpty =
    !formData.name.trim() &&
    !(formData.nameEn || '').trim() &&
    !formData.nameKr.trim() &&
    !formData.organization.trim() &&
    !formData.organizationKr.trim() &&
    !formData.title.trim() &&
    !formData.titleKr.trim() &&
    !formData.phone.trim() &&
    !formData.email.trim();

  const cardDataForPreview: CardData = isCompletelyEmpty
    ? {
        ...formData,
        name: isEn ? 'Park, Gihong' : '박기홍',
        nameEn: '',
        nameKr: '',
        organization: '',
        organizationKr: isEn ? 'Korea Center Global Network' : '한국센터글로벌네트워크',
        subOrg: '',
        title: '',
        titleKr: isEn ? 'Principal Master' : '대표 마스터',
        phone: '+82 10-1234-5678',
        phoneRaw: '+821012345678',
        email: 'contact@eerum.goguma.app',
        addressKr: isEn ? '152 Teheran-ro, Gangnam-gu, Seoul' : '서울특별시 강남구 테헤란로 152',
        address_en: '',
        addressLines: [],
        website: effectiveUrl,
        websiteDisplay: effectiveDisplayUrl,
      }
    : {
        ...formData,
        address_en: formData.address_en ?? formData.details?.address_en,
        website: effectiveUrl,
        websiteDisplay: effectiveDisplayUrl,
      };

  const isVerticalCard =
    isVerticalLayout(layoutType) &&
    (creationMode === 'template' || creationMode === 'photo');
  const sanitizedFront = useMemo(() => sanitizeHtml(htmlFront), [htmlFront]);
  const sanitizedBack = useMemo(() => sanitizeHtml(htmlBack), [htmlBack]);

  const setFace = (face: 'front' | 'back') => {
    if (onSetPreviewFace) {
      onSetPreviewFace(face);
    } else if (previewFace !== face) {
      onFlipPreviewFace();
    }
  };

  const ratioLabel = isVerticalCard
    ? isEn
      ? '5:8 Portrait'
      : '세로 5:8'
    : isEn
      ? '9:5 Landscape'
      : '가로 9:5';

  const cardStageWidthClass = isVerticalCard
    ? inlineCompact
      ? 'w-full max-w-[140px] aspect-[5/8]'
      : isMobileModal
        ? 'w-[min(260px,100cqw,calc(100cqh*0.625))] aspect-[5/8]'
        : 'w-[min(280px,100cqw,calc(100cqh*0.625))] aspect-[5/8]'
    : inlineCompact
      ? 'w-full max-w-[252px] aspect-[9/5]'
      : isMobileModal
        ? 'w-[min(420px,100cqw,calc(100cqh*1.8))] aspect-[9/5]'
        : 'w-[min(480px,100cqw,calc(100cqh*1.8))] aspect-[9/5]';

  const stageRef = useRef<HTMLDivElement>(null);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const baseWidth = isVerticalCard ? 320 : 520;
  const baseHeight = isVerticalCard ? 512 : (520 * 5) / 9;
  const [renderedWidth, setRenderedWidth] = useState<number>(() =>
    inlineCompact
      ? isVerticalCard
        ? 140
        : 252
      : isVerticalCard
        ? 280
        : 480
  );

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const syncWidth = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) {
        setRenderedWidth((prev) => (Math.abs(prev - nextWidth) > 0.5 ? nextWidth : prev));
      }
    };
    syncWidth();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) {
        setRenderedWidth((prev) => (Math.abs(prev - width) > 0.5 ? width : prev));
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isVerticalCard, inlineCompact, isMobileModal]);

  const cardScale = renderedWidth / baseWidth;

  const renderScaledTemplateFace = (node: React.ReactNode) => (
    <div className="relative w-full h-full overflow-hidden">
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{
          width: `${baseWidth}px`,
          height: `${baseHeight}px`,
          transform: `scale(${cardScale})`,
        }}
      >
        {node}
      </div>
    </div>
  );

  const isMetallicPreview = useMemo(() => {
    if (creationMode !== 'template') return false;
    if (normalizeHexColor(features.custom_bg_color) || features.custom_bg_image) return false;
    return getSpecialSurfaceTheme(theme)?.category === 'metallic';
  }, [creationMode, theme, features.custom_bg_color, features.custom_bg_image]);
  const isLightPreview = useMemo(
    () => resolveThemeStyles(theme, features.custom_bg_color).isLight,
    [theme, features.custom_bg_color]
  );

  const { onTiltPointerMove, onTiltPointerLeave } = useCardTilt({
    targetRef: previewCardRef,
    isFlipped: previewFace === 'back',
    isMetallic: isMetallicPreview,
    isLight: isLightPreview,
    disabled: inlineCompact,
  });

  const cardElement = (
    <div
      ref={stageRef}
      className={`${cardStageWidthClass} flex-shrink-0 min-h-0 transition-transform duration-300 motion-reduce:transition-none relative [perspective:1200px] cursor-pointer group`}
      onClick={onFlipPreviewFace}
      onPointerMove={onTiltPointerMove}
      onPointerLeave={onTiltPointerLeave}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onFlipPreviewFace();
        }
      }}
      aria-label={isEn ? 'Flip card preview' : '명함 미리보기 앞·뒷면 전환'}
      title={isEn ? 'Click to flip card' : '클릭하여 면 전환'}
    >
      <div
        ref={previewCardRef}
        className={`w-full h-full relative rounded-xl sm:rounded-2xl will-change-transform transition-transform duration-500 ease-out motion-reduce:transition-none [transform-style:preserve-3d] shadow-[var(--app-shadow)] ring-1 ring-[var(--editor-control-border)] ${
          previewFace === 'back' ? '[transform:rotateY(180deg)]' : '[transform:rotateY(0deg)]'
        }`}
      >
        {/* Front Face */}
        <div className="absolute inset-0 w-full h-full [backface-visibility:hidden] rounded-xl sm:rounded-2xl overflow-hidden bg-[var(--app-surface)] ring-1 ring-[var(--editor-control-border)] flex items-center justify-center">
          {creationMode === 'template' &&
            renderScaledTemplateFace(
              <BusinessCardFront
                data={cardDataForPreview}
                theme={theme}
                layout_type={layoutType}
                card_features={features}
                isPrintPreview={false}
                hideBorder={true}
              />
            )}

          {creationMode === 'photo' && (
            frontImageUrl ? (
              <img
                src={frontImageUrl}
                alt={formData.name || (isEn ? 'Card front' : '명함 앞면')}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-xl sm:rounded-2xl"
              />
            ) : (
              renderScaledTemplateFace(
                <BusinessCardFront
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              )
            )
          )}

          {(creationMode === 'custom_html' || (creationMode as string) === 'custom') && (
            sanitizedFront ? (
              <div className="w-full h-full overflow-hidden rounded-xl sm:rounded-2xl flex items-center justify-center">
                <SandboxedCardRenderer
                  html={sanitizedFront}
                  isPortrait={isVerticalCard}
                  isPrintPreview={false}
                />
              </div>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[var(--app-surface)] rounded-xl sm:rounded-2xl">
                <p className="text-xs font-medium text-[var(--editor-muted)]">
                  {isEn ? 'Enter HTML code to preview' : '코드를 입력해 주세요'}
                </p>
              </div>
            )
          )}
          <div
            aria-hidden="true"
            data-surface-metallic={isMetallicPreview ? 'true' : 'false'}
            className="card-glare-overlay absolute inset-0 z-20 pointer-events-none rounded-xl sm:rounded-2xl"
          />
        </div>

        {/* Back Face */}
        <div className="absolute inset-0 w-full h-full [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-xl sm:rounded-2xl overflow-hidden bg-[var(--app-surface)] ring-1 ring-[var(--editor-control-border)] flex items-center justify-center">
          {creationMode === 'template' &&
            renderScaledTemplateFace(
              <BusinessCardBack
                data={cardDataForPreview}
                theme={theme}
                layout_type={layoutType}
                card_features={features}
                isPrintPreview={false}
                hideBorder={true}
              />
            )}

          {creationMode === 'photo' && (
            backImageUrl ? (
              <img
                src={backImageUrl}
                alt={isEn ? 'Card back' : '명함 뒷면'}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain rounded-xl sm:rounded-2xl"
              />
            ) : (
              renderScaledTemplateFace(
                <BusinessCardBack
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              )
            )
          )}

          {(creationMode === 'custom_html' || (creationMode as string) === 'custom') && (
            sanitizedBack ? (
              <div className="w-full h-full overflow-hidden rounded-xl sm:rounded-2xl flex items-center justify-center">
                <SandboxedCardRenderer
                  html={sanitizedBack}
                  isPortrait={isVerticalCard}
                  isPrintPreview={false}
                />
              </div>
            ) : (
              renderScaledTemplateFace(
                <BusinessCardBack
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              )
            )
          )}
          <div
            aria-hidden="true"
            data-surface-metallic={isMetallicPreview ? 'true' : 'false'}
            className="card-glare-overlay absolute inset-0 z-20 pointer-events-none rounded-xl sm:rounded-2xl"
          />
        </div>
      </div>
    </div>
  );

  if (inlineCompact) {
    return (
      <div className="lg:hidden order-1 col-span-12 shrink-0 flex flex-col items-center gap-2.5 px-4 pt-3.5 pb-3 bg-[var(--app-surface-subtle)] border-b border-[var(--editor-divider)] select-none">
        <div className="w-full flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label={isEn ? 'Preview face' : '미리보기 면 선택'}
            className="inline-flex items-center gap-0.5 border-b border-[var(--editor-divider)]"
          >
            {(['front', 'back'] as const).map((face) => {
              const active = previewFace === face;
              return (
                <button
                  key={face}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFace(face)}
                  className={`relative px-2.5 min-h-[36px] text-xs whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'text-[var(--editor-text)] font-semibold'
                      : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                  }`}
                >
                  {face === 'front' ? (isEn ? 'Front' : '앞면') : isEn ? 'Back' : '뒷면'}
                  {active && (
                    <span className="absolute inset-x-1 -bottom-px h-[2px] bg-[var(--app-accent)]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-mono tabular-nums text-[var(--editor-muted)] whitespace-nowrap">
              {ratioLabel}
            </span>
            {onExpandPreview && (
              <button
                type="button"
                onClick={onExpandPreview}
                className="min-w-[36px] min-h-[36px] rounded-lg inline-flex items-center justify-center text-[var(--editor-muted)] hover:text-[var(--editor-text)] hover:bg-[var(--app-surface)] transition-colors cursor-pointer"
                title={isEn ? 'Expand preview' : '크게 보기'}
                aria-label={isEn ? 'Expand preview' : '크게 보기'}
              >
                <Maximize2 className="w-3.5 h-3.5 stroke-[1.75]" />
              </button>
            )}
          </div>
        </div>

        <div className="w-full flex items-center justify-center py-0.5">
          {cardElement}
        </div>

        {isCompletelyEmpty && (
          <p className="text-[11px] text-[var(--editor-muted)] text-center leading-tight">
            {isEn ? 'Sample shown · Updates live as you type' : '예시 화면 · 입력하면 실시간으로 반영됩니다'}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={
        isMobileModal
          ? 'w-full h-full flex-1 min-h-0 flex flex-col items-center justify-center gap-4 p-3 sm:p-5 relative overflow-hidden select-none'
          : 'hidden lg:flex order-1 lg:order-2 col-span-12 lg:col-span-7 h-full min-h-0 flex-col items-center justify-center gap-4 lg:gap-5 bg-[var(--app-surface-subtle)] border-b lg:border-b-0 lg:border-l border-[var(--editor-divider)] px-6 py-5 lg:px-10 lg:py-6 relative overflow-hidden select-none'
      }
    >
      {/* Subtle Ambient Gallery Illumination */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[var(--app-text)]/[0.025] via-transparent to-transparent" />

      {/* Centered Card Stage (size-queried so tall vertical cards scale down instead of clipping) */}
      <div className="relative z-10 w-full flex-1 min-h-0 [container-type:size] flex items-center justify-center">
        {cardElement}
      </div>

      {/* Minimal Front / Back Control & Quiet Metadata */}
      <div className="relative z-10 shrink-0 flex flex-col items-center gap-2">
        <div className="inline-flex items-center gap-1 rounded-full bg-[var(--app-surface)]/90 border border-[var(--editor-control-border)] p-1">
          {(['front', 'back'] as const).map((face) => {
            const active = previewFace === face;
            return (
              <button
                key={face}
                type="button"
                aria-pressed={active}
                onClick={() => setFace(face)}
                className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)] ${
                  active
                    ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold'
                    : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                }`}
              >
                {face === 'front' ? (isEn ? 'Front' : '앞면') : isEn ? 'Back' : '뒷면'}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onFlipPreviewFace}
            className="w-7 h-7 rounded-full inline-flex items-center justify-center text-[var(--editor-muted)] hover:text-[var(--editor-text)] hover:bg-[var(--app-surface-subtle)] transition-colors cursor-pointer ml-0.5"
            title={isEn ? 'Flip card' : '면 전환'}
            aria-label={isEn ? 'Flip card' : '면 전환'}
          >
            <RefreshCw className="w-3.5 h-3.5 stroke-[1.75]" />
          </button>
        </div>

        <p className="text-[11px] font-mono tabular-nums text-[var(--editor-muted)] tracking-wide text-center">
          {previewFace === 'front' ? (isEn ? 'Front' : '앞면') : isEn ? 'Back' : '뒷면'}
          <span className="mx-1.5 opacity-45" aria-hidden="true">·</span>
          {ratioLabel}
          {isCompletelyEmpty && (
            <>
              <span className="mx-1.5 opacity-45" aria-hidden="true">·</span>
              <span className="font-sans tracking-normal">
                {isEn ? 'Updates live as you type' : '입력 시 실시간 반영'}
              </span>
            </>
          )}
        </p>
      </div>
    </div>
  );
};
