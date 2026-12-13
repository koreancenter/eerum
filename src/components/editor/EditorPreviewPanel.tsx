import React, { useMemo } from 'react';
import { CardCreationMode, CardLayoutType, CardTheme, CardFeatures, CardData } from '../../types/card';
import { isVerticalLayout } from '../../constants/templates';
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
  isMobileModal?: boolean;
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
  isMobileModal = false,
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

  return (
    <div
      className={
        isMobileModal
          ? 'w-full flex-1 flex flex-col items-center justify-center p-3 sm:p-5 relative select-none'
          : 'hidden lg:flex order-1 lg:order-2 col-span-12 lg:col-span-7 flex-shrink-0 min-h-0 flex-col items-center justify-center bg-[var(--app-surface-subtle)] border-b lg:border-b-0 lg:border-l border-[var(--editor-divider)] px-4 py-3 sm:px-8 sm:py-6 lg:p-12 relative overflow-hidden select-none'
      }
    >
      {/* Subtle Ambient Gallery Illumination */}
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[var(--app-text)]/[0.025] via-transparent to-transparent" />

      {/* Centered Card Stage */}
      <div
        className={`${
          isVerticalCard
            ? isMobileModal
              ? 'w-full max-w-[220px] sm:max-w-[260px] aspect-[5/8]'
              : 'w-full max-w-[280px] aspect-[5/8]'
            : isMobileModal
              ? 'w-full max-w-[340px] sm:max-w-[420px] aspect-[9/5]'
              : 'w-full max-w-[480px] aspect-[9/5]'
        } flex-shrink-0 min-h-0 transition-transform duration-300 relative [perspective:1200px] cursor-pointer group`}
        onClick={onFlipPreviewFace}
        title={isEn ? 'Click to flip card' : '클릭하여 면 전환'}
      >
        <div
          className={`w-full h-full relative rounded-xl sm:rounded-2xl transition-transform duration-500 ease-out [transform-style:preserve-3d] group-hover:scale-[1.01] shadow-[var(--app-shadow)] ring-1 ring-[var(--editor-control-border)] ${
            previewFace === 'back' ? '[transform:rotateY(180deg)]' : '[transform:rotateY(0deg)]'
          }`}
        >
          {/* Front Face */}
          <div className="absolute inset-0 w-full h-full [backface-visibility:hidden] rounded-xl sm:rounded-2xl overflow-hidden bg-[var(--app-surface)] ring-1 ring-[var(--editor-control-border)] flex items-center justify-center">
            {creationMode === 'template' && (
              <div className="w-full h-full flex items-center justify-center">
                <BusinessCardFront
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              </div>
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
                <div className="w-full h-full flex items-center justify-center">
                  <BusinessCardFront
                    data={cardDataForPreview}
                    theme={theme}
                    layout_type={layoutType}
                    card_features={features}
                    isPrintPreview={false}
                    hideBorder={true}
                  />
                </div>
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
                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-[var(--app-surface)] border border-[var(--editor-control-border)] rounded-xl sm:rounded-2xl">
                  <p className="text-xs font-medium text-[var(--editor-muted)]">
                    {isEn ? 'Enter HTML code to preview' : '코드를 입력해 주세요'}
                  </p>
                </div>
              )
            )}
          </div>

          {/* Back Face */}
          <div className="absolute inset-0 w-full h-full [backface-visibility:hidden] [transform:rotateY(180deg)] rounded-xl sm:rounded-2xl overflow-hidden bg-[var(--app-surface)] ring-1 ring-[var(--editor-control-border)] flex items-center justify-center">
            {creationMode === 'template' && (
              <div className="w-full h-full flex items-center justify-center">
                <BusinessCardBack
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              </div>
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
                <div className="w-full h-full flex items-center justify-center">
                  <BusinessCardBack
                    data={cardDataForPreview}
                    theme={theme}
                    layout_type={layoutType}
                    card_features={features}
                    isPrintPreview={false}
                    hideBorder={true}
                  />
                </div>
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
                <BusinessCardBack
                  data={cardDataForPreview}
                  theme={theme}
                  layout_type={layoutType}
                  card_features={features}
                  isPrintPreview={false}
                  hideBorder={true}
                />
              )
            )}
          </div>
        </div>
      </div>

    </div>
  );
};
