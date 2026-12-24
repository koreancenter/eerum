import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { CardData, CardFeatures } from '../../types/card';
import { APP_BASE_DOMAIN } from '@/utils/cardSerializer';
import { EDITOR_INPUT_CLASS } from './CategorySelectSection';
import { useLocale } from '../../hooks/useLocale';

export interface ProfileFieldsGroupProps {
  formData: CardData;
  onChangeField: (field: keyof CardData, value: string) => void;
  variant?: 'detailed' | 'compact';
  features?: CardFeatures;
  onChangeFeatures?: React.Dispatch<React.SetStateAction<CardFeatures>>;
  isMyCardMode?: boolean;
  slug?: string;
  onChangeSlug?: (slug: string) => void;
}

export const ProfileFieldsGroup: React.FC<ProfileFieldsGroupProps> = ({
  formData,
  onChangeField,
  variant = 'detailed',
  features,
  onChangeFeatures,
  isMyCardMode = false,
  slug = '',
  onChangeSlug,
}) => {
  const { isEn } = useLocale();
  const hasAnySocial = Boolean(
    formData.linkedinUrl?.trim() ||
      formData.instagramUrl?.trim() ||
      formData.kakaoUrl?.trim()
  );
  const [isSocialOpen, setIsSocialOpen] = useState<boolean>(hasAnySocial);

  if (variant === 'compact') {
    return (
      <div className="space-y-3 sm:space-y-4">
        {/* Name & Phone */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Full Name' : '성명'}
            </label>
            <input
              type="text"
              required
              value={formData.name}
              onChange={(e) => onChangeField('name', e.target.value)}
              placeholder={isEn ? 'Park, Gihong' : '박기홍'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Phone' : '연락처'}
            </label>
            <input
              type="text"
              required
              value={formData.phone}
              onChange={(e) => onChangeField('phone', e.target.value)}
              placeholder="010-1234-5678"
              className={`${EDITOR_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
        </div>

        {/* Organization & Title */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Organization' : '소속'}
            </label>
            <input
              type="text"
              value={formData.organizationKr || formData.organization || ''}
              onChange={(e) => onChangeField('organizationKr', e.target.value)}
              placeholder={isEn ? 'Korean Center Global Network' : '한국센터글로벌네트워크'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Title' : '직함'}
            </label>
            <input
              type="text"
              value={formData.titleKr || formData.title || ''}
              onChange={(e) => onChangeField('titleKr', e.target.value)}
              placeholder={isEn ? 'Principal Master' : '대표 마스터'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>

        {/* Email & Slug / Website */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Email' : '이메일'}
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => onChangeField('email', e.target.value)}
              placeholder="name@domain.com"
              className={EDITOR_INPUT_CLASS}
            />
          </div>

          <div className="space-y-1.5">
            {isMyCardMode && onChangeSlug ? (
              <>
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Card URL' : '웹 주소'}
                </label>
                <div className="flex items-center rounded-lg bg-[var(--editor-input-bg)] border border-[var(--editor-input-border)] hover:border-[var(--editor-input-border-hover)] focus-within:border-[var(--app-accent)] focus-within:bg-[var(--editor-input-bg-focus)] overflow-hidden transition-colors">
                  <span className="px-3 py-2 sm:px-3.5 sm:py-2.5 text-[var(--editor-muted)] font-mono text-xs shrink-0 border-r border-[var(--editor-input-border)] select-none">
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
                    placeholder="slug"
                    className="w-full px-3 py-2 sm:px-3.5 sm:py-2.5 bg-transparent text-[var(--editor-text)] placeholder:text-[var(--editor-placeholder)] focus:outline-none font-mono text-[13px]"
                  />
                </div>
              </>
            ) : (
              <>
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  {isEn ? 'Website' : '웹사이트'}
                </label>
                <input
                  type="url"
                  value={formData.website}
                  onChange={(e) => onChangeField('website', e.target.value)}
                  placeholder="https://example.com"
                  className={`${EDITOR_INPUT_CLASS} font-mono`}
                />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Name & Display Toggles */}
      <section className="space-y-3 sm:space-y-4">
        <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide">
          {isEn ? 'Name' : '성명'}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Primary Name' : '한글'}
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => onChangeField('name', e.target.value)}
              placeholder={isEn ? 'Park, Gihong' : '박기홍'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Secondary / Romanized Name' : '영문 · 보조 성명'}
            </label>
            <input
              type="text"
              value={formData.nameEn ?? ''}
              onChange={(e) => onChangeField('nameEn', e.target.value)}
              placeholder="PARK, GIHONG"
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>

        {features && onChangeFeatures && (
          <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-0.5 sm:pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={features.show_en_name !== false}
                onChange={(e) =>
                  onChangeFeatures((prev) => ({
                    ...prev,
                    show_en_name: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded-[4px] accent-[var(--app-accent)] ring-1 ring-[var(--editor-checkbox-border)] cursor-pointer"
              />
              <span className="text-xs font-medium text-[var(--editor-label)]">
                {isEn ? 'Show secondary name' : '영문 · 보조 성명 표기'}
              </span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={features.show_sub_org !== false}
                onChange={(e) =>
                  onChangeFeatures((prev) => ({
                    ...prev,
                    show_sub_org: e.target.checked,
                  }))
                }
                className="w-4 h-4 rounded-[4px] accent-[var(--app-accent)] ring-1 ring-[var(--editor-checkbox-border)] cursor-pointer"
              />
              <span className="text-xs font-medium text-[var(--editor-label)]">
                {isEn ? 'Show secondary organization' : '영문 소속 병기'}
              </span>
            </label>
          </div>
        )}
      </section>

      {/* Affiliation & Title */}
      <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 lg:pt-8 space-y-3 sm:space-y-4">
        <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide">
          {isEn ? 'Affiliation & Title' : '소속 및 직함'}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Organization' : '소속'}
            </label>
            <input
              type="text"
              value={formData.organizationKr}
              onChange={(e) => onChangeField('organizationKr', e.target.value)}
              placeholder={isEn ? 'Korean Center Global Network' : '한국센터글로벌네트워크'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'English Organization' : '영문 소속'}
            </label>
            <input
              type="text"
              value={formData.organization}
              onChange={(e) => onChangeField('organization', e.target.value)}
              placeholder="KOREAN CENTER GLOBAL NETWORK"
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Title / Role' : '직함'}
            </label>
            <input
              type="text"
              value={formData.titleKr}
              onChange={(e) => onChangeField('titleKr', e.target.value)}
              placeholder={isEn ? 'Principal Master' : '대표 마스터'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'English Title' : '영문 직함'}
            </label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => onChangeField('title', e.target.value)}
              placeholder="Principal Master"
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>
      </section>

      {/* Direct Contact & Address */}
      <section className="border-t border-[var(--editor-divider)] pt-4 sm:pt-6 lg:pt-8 space-y-3 sm:space-y-4">
        <h4 className="text-xs font-semibold text-[var(--editor-section-title)] tracking-wide">
          {isEn ? 'Contact & Address' : '연락처 및 주소'}
        </h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Phone' : '연락처'}
            </label>
            <input
              type="text"
              value={formData.phone}
              onChange={(e) => onChangeField('phone', e.target.value)}
              placeholder="+82 10-1234-5678"
              className={`${EDITOR_INPUT_CLASS} font-mono tabular-nums`}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Email' : '이메일'}
            </label>
            <input
              type="email"
              value={formData.email}
              onChange={(e) => onChangeField('email', e.target.value)}
              placeholder="name@domain.com"
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'Address' : '주소'}
            </label>
            <input
              type="text"
              value={formData.addressKr}
              onChange={(e) => onChangeField('addressKr', e.target.value)}
              placeholder={isEn ? '152 Teheran-ro, Gangnam-gu, Seoul' : '서울특별시 강남구 테헤란로 152'}
              className={EDITOR_INPUT_CLASS}
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--editor-label)] block">
              {isEn ? 'English Address' : '영문 주소'}
            </label>
            <input
              type="text"
              value={formData.address_en ?? formData.details?.address_en ?? ''}
              onChange={(e) => onChangeField('address_en', e.target.value)}
              placeholder="152 Teheran-ro, Gangnam-gu, Seoul"
              className={EDITOR_INPUT_CLASS}
            />
          </div>
        </div>

        {/* Minimal Collapsible Social Links (LinkedIn, Instagram, KakaoTalk) */}
        <div className="pt-1">
          <button
            type="button"
            aria-expanded={isSocialOpen}
            onClick={() => setIsSocialOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--editor-label)] hover:text-[var(--editor-text)] cursor-pointer transition-colors"
          >
            <span>{isEn ? 'Social Links (Optional)' : '소셜 링크 (선택)'}</span>
            {isSocialOpen ? (
              <ChevronUp className="w-3.5 h-3.5 stroke-[1.75]" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 stroke-[1.75]" />
            )}
          </button>

          {isSocialOpen && (
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4 animate-in fade-in duration-150">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  LinkedIn
                </label>
                <input
                  type="text"
                  value={formData.linkedinUrl ?? ''}
                  onChange={(e) => onChangeField('linkedinUrl', e.target.value)}
                  placeholder="https://linkedin.com/in/username"
                  className={`${EDITOR_INPUT_CLASS} font-mono`}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  Instagram
                </label>
                <input
                  type="text"
                  value={formData.instagramUrl ?? ''}
                  onChange={(e) => onChangeField('instagramUrl', e.target.value)}
                  placeholder="@handle or URL"
                  className={`${EDITOR_INPUT_CLASS} font-mono`}
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs font-medium text-[var(--editor-label)] block">
                  {isEn ? 'KakaoTalk / Open Chat' : '카카오톡 / 오픈채팅'}
                </label>
                <input
                  type="text"
                  value={formData.kakaoUrl ?? ''}
                  onChange={(e) => onChangeField('kakaoUrl', e.target.value)}
                  placeholder="https://open.kakao.com/o/..."
                  className={`${EDITOR_INPUT_CLASS} font-mono`}
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
};
