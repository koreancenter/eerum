import React, { useState, useEffect } from 'react';
import {
  StoredCard,
  CardTheme,
  CardData,
  CardLayoutType,
  CardFeatures,
  CardCreationMode
} from '../types/card';
import { X, RotateCcw, Trash2 } from 'lucide-react';
import { APP_BASE_DOMAIN, normalizeDomain } from '@/utils/cardSerializer';
import { TemplateModeEditor } from './editor/TemplateModeEditor';
import {
  CustomHtmlEditor,
  DEFAULT_LUXURY_HTML_FRONT,
  DEFAULT_LUXURY_HTML_BACK
} from './editor/CustomHtmlEditor';
import { PhotoArchivingEditor } from './editor/PhotoArchivingEditor';
import { EditorPreviewPanel } from './editor/EditorPreviewPanel';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import { loadVaultCategories } from '../utils/categories';
import { generateOwnerKey } from '../utils/ownerKey';
import { getCardThemePreference, getMostRecentCardTheme } from '../utils/cardThemeStorage';
import type { ExtractedCardPalette } from '../utils/cardPaletteExtractor';
import { useLocale } from '../hooks/useLocale';

export interface CardEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  card?: StoredCard | null;
  editingCard?: StoredCard | null;
  initialData?: StoredCard | CardData | null;
  onSave: (updatedCard: StoredCard) => void;
  onDelete?: (cardId: string) => void;
  isMyCardMode?: boolean;
  isCreating?: boolean;
}

export const THEME_OPTIONS: {
  id: CardTheme;
  name: string;
  description: string;
  dotColor: string;
  accent: string;
}[] = [
  {
    id: 'pure_white',
    name: '퓨어 화이트',
    description: 'Pure White',
    dotColor: '#F8F7F4',
    accent: '#1C1B1A'
  },
  {
    id: 'warm_paper',
    name: '웜 페이퍼',
    description: 'Warm Paper',
    dotColor: '#E5DFD3',
    accent: '#181715'
  },
  {
    id: 'classic_navy',
    name: '클래식 네이비',
    description: 'Classic Navy',
    dotColor: '#14233C',
    accent: '#E4E4E7'
  },
  {
    id: 'deep_forest',
    name: '딥 포레스트',
    description: 'Deep Forest',
    dotColor: '#142B22',
    accent: '#E4E4E7'
  },
  {
    id: 'sumi_ink',
    name: '수묵 블랙',
    description: 'Sumi Ink',
    dotColor: '#0D0D0F',
    accent: '#FAFAFA'
  }
];

const CREATION_MODES: {
  id: CardCreationMode;
  label: string;
  labelEn: string;
  tooltip: string;
  tooltipEn: string;
}[] = [
  {
    id: 'template',
    label: '디자인 템플릿',
    labelEn: 'Design Template',
    tooltip: '지류·레이아웃 프리셋과 인적 정보로 명함 제작',
    tooltipEn: 'Create a card using curated paper presets, layouts, and profile fields',
  },
  {
    id: 'photo',
    label: '실물 사진',
    labelEn: 'Physical Photo',
    tooltip: '실물 명함 앞·뒷면 사진 업로드 및 자동 텍스트 추출',
    tooltipEn: 'Upload front and back photos of a physical card and extract text automatically',
  },
  {
    id: 'custom_html',
    label: '커스텀 코드',
    labelEn: 'Custom Code',
    tooltip: 'HTML/Tailwind 코드로 명함 직접 제작',
    tooltipEn: 'Craft your card directly with HTML and Tailwind CSS',
  }
];

/**
 * Tab & Mode Auto-Selection:
 * - If card.creation_mode === 'photo' or card.photo_url exists -> set tab to 'photo' (실물 사진).
 * - If card.creation_mode === 'template' or card.template_id exists -> set tab to 'template' (디자인 템플릿).
 * - If card.creation_mode === 'custom' or 'custom_html' -> set tab to 'custom' (커스텀 코드).
 */
export function resolveCardCreationMode(target?: any): CardCreationMode {
  if (!target) return 'template';

  // 1. Photo mode or photo_url exists
  if (
    target.creation_mode === 'photo' ||
    Boolean(target.photo_url)
  ) {
    return 'photo';
  }

  // 2. Template mode, template_id, or layout_type exists
  if (
    target.creation_mode === 'template' ||
    Boolean(target.template_id) ||
    Boolean(target.layout_type)
  ) {
    return 'template';
  }

  // 3. Custom mode or custom_html exists
  if (
    target.creation_mode === 'custom' ||
    target.creation_mode === 'custom_html' ||
    Boolean(target.html_front)
  ) {
    return 'custom_html';
  }

  // 4. Fallback check for physical photo image presence
  if (target.isPhotoCard || target.front_image_url || target.scannedImage) {
    return 'photo';
  }

  return 'template';
}

function getSafeCard(c?: StoredCard | CardData | null, isMyCard = false): StoredCard {
  if (c && 'data' in c && c.data) {
    return c as StoredCard;
  }
  if (c && ('name' in c || 'organization' in c)) {
    const dataObj = c as CardData;
    return {
      id: `card-${Date.now()}`,
      isMyCard,
      isDefault: false,
      theme: 'pure_white',
      layout_type: 'editorial_minimal',
      category: isMyCard ? '글로벌 네트워크' : 'VIP 파트너',
      createdAt: new Date().toISOString().split('T')[0],
      data: dataObj,
    };
  }
  return {
    id: `card-${Date.now()}`,
    isMyCard,
    isDefault: false,
    theme: 'pure_white',
    layout_type: 'editorial_minimal',
    category: isMyCard ? '글로벌 네트워크' : 'VIP 파트너',
    createdAt: new Date().toISOString().split('T')[0],
    data: {
      name: '',
      nameEn: '',
      nameKr: '',
      organization: '',
      organizationKr: '',
      subOrg: '',
      title: '',
      titleKr: '',
      phone: '',
      phoneRaw: '',
      whatsappUrl: '',
      email: '',
      website: '',
      websiteDisplay: '',
      addressLines: [],
      addressKr: '',
      address_en: '',
      googleMapsUrl: '',
      naverMapsUrl: '',
    },
  };
}

export const CardEditorModal: React.FC<CardEditorModalProps> = ({
  isOpen,
  onClose,
  card,
  editingCard,
  initialData,
  onSave,
  onDelete,
  isMyCardMode = false,
  isCreating = false
}) => {
  const { isEn, t } = useLocale();
  const targetCard = editingCard || initialData || card;
  const activeCard = React.useMemo(
    () => getSafeCard(targetCard, isMyCardMode),
    [targetCard, isMyCardMode]
  );

  // Primary Creation Mode: 'template' | 'photo' | 'custom_html' | 'custom'
  const [creationMode, setCreationMode] = useState<CardCreationMode>(() =>
    resolveCardCreationMode(targetCard)
  );
  const promotedFromPhotoRef = React.useRef(false);

  // Template Mode states
  const [templateSubTab, setTemplateSubTab] = useState<'visual_atelier' | 'identity_profile'>(
    isCreating ? 'identity_profile' : 'visual_atelier'
  );
  const initialStoredThemePref =
    !isCreating && activeCard.id ? getCardThemePreference(activeCard.id) : null;
  const [theme, setTheme] = useState<CardTheme>(
    () => initialStoredThemePref?.theme || activeCard.theme || 'pure_white'
  );
  const [layoutType, setLayoutType] = useState<CardLayoutType>(() =>
    (activeCard.layout_type as CardLayoutType) ||
    ((activeCard as any).template_id as CardLayoutType) ||
    'editorial_minimal'
  );
  const [features, setFeatures] = useState<CardFeatures>(() => ({
    show_en_name: activeCard.card_features?.show_en_name ?? true,
    show_sub_org: activeCard.card_features?.show_sub_org ?? true,
    show_address: activeCard.card_features?.show_address ?? true,
    custom_logo: activeCard.card_features?.custom_logo ?? '',
    monogram_text: activeCard.card_features?.monogram_text ?? '',
    custom_bg_color:
      initialStoredThemePref && initialStoredThemePref.customBgColor !== undefined
        ? initialStoredThemePref.customBgColor
        : (activeCard.card_features?.custom_bg_color ?? ''),
    custom_bg_image: activeCard.card_features?.custom_bg_image ?? '',
    bg_overlay_strength: activeCard.card_features?.bg_overlay_strength ?? 'medium',
    bg_text_tone: activeCard.card_features?.bg_text_tone ?? 'auto',
    font_family: activeCard.card_features?.font_family ?? 'default',
    accent_color: activeCard.card_features?.accent_color ?? '',
    name_scale: activeCard.card_features?.name_scale ?? 'md',
    body_scale: activeCard.card_features?.body_scale ?? 'md',
    back_layout: activeCard.card_features?.back_layout ?? 'editorial_split',
    show_back_title: activeCard.card_features?.show_back_title ?? true,
    show_back_subtitle: activeCard.card_features?.show_back_subtitle ?? true,
    show_back_qr: activeCard.card_features?.show_back_qr ?? true,
    show_back_website: activeCard.card_features?.show_back_website ?? true,
    show_back_address: activeCard.card_features?.show_back_address ?? true
  }));

  // Common Profile Data
  const [formData, setFormData] = useState<CardData>(() => ({
    ...activeCard.data,
    nameEn: activeCard.data.nameEn ?? ''
  }));
  const [category, setCategory] = useState<string>(() => {
    const dynamicCats = loadVaultCategories();
    if (activeCard.category) return activeCard.category;
    const preferred = isMyCardMode ? '글로벌 네트워크' : 'VIP 파트너';
    return dynamicCats.includes(preferred) ? preferred : dynamicCats[0] || preferred;
  });
  const [notes, setNotes] = useState<string>(() => activeCard.memo ?? activeCard.notes ?? '');
  const [metAt, setMetAt] = useState<string>(() => activeCard.metAt || '');
  const [metLocation, setMetLocation] = useState<string>(() => activeCard.metLocation || '');
  const [slug, setSlug] = useState<string>(() =>
    isMyCardMode ? (activeCard.slug || `card-${String(Date.now()).slice(-4)}`) : ''
  );
  const [customDomain, setCustomDomain] = useState<string>(() =>
    isMyCardMode ? (activeCard.customDomain || '') : ''
  );
  const [isDefault, setIsDefault] = useState<boolean>(() =>
    isMyCardMode ? Boolean(activeCard.isDefault) : false
  );

  // Custom HTML Mode states
  const [htmlFront, setHtmlFront] = useState<string>(() =>
    activeCard.html_front || DEFAULT_LUXURY_HTML_FRONT
  );
  const [htmlBack, setHtmlBack] = useState<string>(() =>
    activeCard.html_back || DEFAULT_LUXURY_HTML_BACK
  );
  const [htmlEditorActiveFace, setHtmlEditorActiveFace] = useState<'front' | 'back'>('front');

  // Photo Mode states
  const [frontImageUrl, setFrontImageUrl] = useState<string | undefined>(() =>
    (activeCard as any).photo_url || activeCard.front_image_url || activeCard.scannedImage
  );
  const [backImageUrl, setBackImageUrl] = useState<string | undefined>(() =>
    (activeCard as any).back_photo_url || activeCard.back_image_url || activeCard.scannedImageBack
  );

  // Preview Face
  const [previewFace, setPreviewFace] = useState<'front' | 'back'>('front');

  // Mobile dedicated preview modal toggle
  const [isMobilePreviewOpen, setIsMobilePreviewOpen] = useState(false);

  // Sync state whenever card, editingCard, initialData or isOpen changes
  useEffect(() => {
    if (isOpen) {
      setIsMobilePreviewOpen(false);
      const currentTarget = editingCard || initialData || card;
      const safe = getSafeCard(currentTarget, isMyCardMode);
      const mode = resolveCardCreationMode(currentTarget);
      setCreationMode(mode);
      setTemplateSubTab(isCreating ? 'identity_profile' : 'visual_atelier');

      const initialAddressEn = (
        safe.data.address_en ||
        safe.data.addressEn ||
        safe.details?.address_en ||
        safe.data.details?.address_en ||
        (safe.data.addressLines && safe.data.addressLines.length > 0 ? safe.data.addressLines.join(', ') : '')
      ).trim();
      const rawAddressKr = (safe.data.addressKr ?? '').trim();
      const isPlaceholderAddressEn =
        initialAddressEn.includes('77 Cheongdam-ro') &&
        (initialAddressEn.includes('06015') || initialAddressEn.includes('Republic of Korea'));
      const cleanAddressEn =
        isPlaceholderAddressEn ||
        (initialAddressEn && initialAddressEn.toLowerCase() === rawAddressKr.toLowerCase())
          ? ''
          : initialAddressEn;

      const primaryName = isCreating
        ? (safe.data.name ?? '')
        : (safe.data.name || safe.data.nameKr || '');

      const rawSubName = isCreating
        ? ''
        : (
            safe.data.nameEn ??
            safe.data.details?.en_name ??
            safe.details?.en_name ??
            (safe.data.name ? safe.data.nameKr : '') ??
            ''
          ).trim();
      const cleanNameEn =
        rawSubName && rawSubName.toLowerCase() !== primaryName.trim().toLowerCase()
          ? rawSubName
          : '';

      const rawOrg = safe.data.organization ?? '';
      const rawOrgKr = safe.data.organizationKr ?? '';
      const cleanOrg =
        isCreating
          ? ''
          : rawOrg.trim() && rawOrgKr.trim() && rawOrg.trim().toLowerCase() === rawOrgKr.trim().toLowerCase()
            ? ''
            : rawOrg;
      const cleanOrgKr = isCreating ? (safe.data.organizationKr ?? '') : rawOrgKr;

      const rawTitle = safe.data.title ?? '';
      const rawTitleKr = safe.data.titleKr ?? '';
      const cleanTitle =
        isCreating
          ? ''
          : rawTitle.trim() && rawTitleKr.trim() && rawTitle.trim().toLowerCase() === rawTitleKr.trim().toLowerCase()
            ? ''
            : rawTitle;
      const cleanTitleKr = isCreating ? (safe.data.titleKr ?? '') : rawTitleKr;

      const rawSubOrg = safe.data.subOrg ?? safe.data.details?.sub_org ?? safe.details?.sub_org ?? '';
      const cleanSubOrg =
        rawSubOrg.trim() &&
        rawSubOrg.trim().toLowerCase() !== cleanOrg.trim().toLowerCase() &&
        rawSubOrg.trim().toLowerCase() !== cleanOrgKr.trim().toLowerCase()
          ? rawSubOrg
          : '';

      const defaultMySlug = safe.slug || `card-${String(Date.now()).slice(-4)}`;
      const rawCardWebsite = (safe.data.website ?? '').trim();
      const initialWebsite = isMyCardMode
        ? (rawCardWebsite || `https://${APP_BASE_DOMAIN}/card/${defaultMySlug}`)
        : rawCardWebsite;
      const initialWebsiteDisplay = isMyCardMode
        ? ((safe.data.websiteDisplay ?? '').trim() || `${APP_BASE_DOMAIN}/card/${defaultMySlug}`)
        : ((safe.data.websiteDisplay ?? '').trim() ||
            (rawCardWebsite ? rawCardWebsite.replace(/^https?:\/\//i, '').replace(/\/$/, '') : ''));

      const initialDataResolved: CardData = {
        ...safe.data,
        name: primaryName,
        nameEn: cleanNameEn,
        nameKr: '',
        organization: cleanOrg,
        organizationKr: cleanOrgKr,
        subOrg: cleanSubOrg,
        title: cleanTitle,
        titleKr: cleanTitleKr,
        phone: safe.data.phone ?? '',
        phoneRaw: safe.data.phoneRaw ?? safe.data.phone?.replace(/[^0-9+]/g, '') ?? '',
        whatsappUrl: safe.data.whatsappUrl ?? '',
        email: safe.data.email ?? '',
        addressKr: safe.data.addressKr ?? '',
        address_en: cleanAddressEn,
        addressLines: cleanAddressEn ? [cleanAddressEn] : (safe.data.addressLines || []),
        website: initialWebsite,
        websiteDisplay: initialWebsiteDisplay,
        googleMapsUrl: safe.data.googleMapsUrl ?? '',
        naverMapsUrl: safe.data.naverMapsUrl ?? '',
        details: {
          ...safe.details,
          ...safe.data.details,
          en_name: cleanNameEn,
          sub_org: cleanSubOrg,
          address: safe.data.addressKr ?? '',
          address_en: cleanAddressEn,
          slogan: safe.data.backTagline ?? '',
          show_address: safe.card_features?.show_address ?? true,
          show_en_name: safe.card_features?.show_en_name ?? true
        }
      };
      setFormData(initialDataResolved);

      const storedThemePref = !isCreating && safe.id ? getCardThemePreference(safe.id) : null;
      const resolvedTheme =
        storedThemePref?.theme || safe.theme || (safe as any).theme_preset || 'pure_white';
      setTheme(resolvedTheme);

      const resolvedLayout =
        (safe.layout_type as CardLayoutType) ||
        ((safe as any).template_id as CardLayoutType) ||
        'editorial_minimal';
      setLayoutType(resolvedLayout);

      setFeatures({
        show_en_name: safe.card_features?.show_en_name ?? true,
        show_sub_org: safe.card_features?.show_sub_org ?? true,
        show_address: safe.card_features?.show_address ?? true,
        custom_logo: safe.card_features?.custom_logo ?? '',
        monogram_text: safe.card_features?.monogram_text ?? '',
        custom_bg_color:
          storedThemePref && storedThemePref.customBgColor !== undefined
            ? storedThemePref.customBgColor
            : (safe.card_features?.custom_bg_color ?? ''),
        custom_bg_image: safe.card_features?.custom_bg_image ?? '',
        bg_overlay_strength: safe.card_features?.bg_overlay_strength ?? 'medium',
        bg_text_tone: safe.card_features?.bg_text_tone ?? 'auto',
        font_family: safe.card_features?.font_family ?? 'default',
        accent_color: safe.card_features?.accent_color ?? '',
        name_scale: safe.card_features?.name_scale ?? 'md',
        body_scale: safe.card_features?.body_scale ?? 'md',
        back_layout: safe.card_features?.back_layout ?? 'editorial_split',
        show_back_title: safe.card_features?.show_back_title ?? true,
        show_back_subtitle: safe.card_features?.show_back_subtitle ?? true,
        show_back_qr: safe.card_features?.show_back_qr ?? true,
        show_back_website: safe.card_features?.show_back_website ?? true,
        show_back_address: safe.card_features?.show_back_address ?? true
      });

      const currentDynamicCats = loadVaultCategories();
      const preferredDefault = isMyCardMode ? '글로벌 네트워크' : 'VIP 파트너';
      const resolvedCategory =
        safe.category && (!isCreating || currentDynamicCats.includes(safe.category))
          ? safe.category
          : currentDynamicCats.includes(preferredDefault)
            ? preferredDefault
            : currentDynamicCats[0] || preferredDefault;
      setCategory(resolvedCategory);

      setNotes(safe.memo ?? safe.notes ?? '');
      setMetAt(safe.metAt || '');
      setMetLocation(safe.metLocation || '');
      setSlug(isMyCardMode ? defaultMySlug : '');
      setCustomDomain(isMyCardMode ? (safe.customDomain || '') : '');
      setIsDefault(isMyCardMode ? Boolean(safe.isDefault) : false);

      setHtmlFront(safe.html_front || DEFAULT_LUXURY_HTML_FRONT);
      setHtmlBack(safe.html_back || DEFAULT_LUXURY_HTML_BACK);

      const frontPhoto =
        (safe as any).photo_url ||
        safe.front_image_url ||
        safe.scannedImage ||
        undefined;
      const backPhoto =
        (safe as any).back_photo_url ||
        safe.back_image_url ||
        safe.scannedImageBack ||
        undefined;
      setFrontImageUrl(frontPhoto);
      setBackImageUrl(backPhoto);
      promotedFromPhotoRef.current = false;
      setPreviewFace('front');
    }
  }, [card, editingCard, initialData, isOpen, isMyCardMode, isCreating]);

  const handleSaveRef = React.useRef<() => void>(() => {});

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isMobilePreviewOpen) {
          setIsMobilePreviewOpen(false);
        } else {
          onClose();
        }
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSaveRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isMobilePreviewOpen, onClose]);

  if (!isOpen) return null;

  const handleFormFieldChange = (field: keyof CardData, value: string) => {
    setFormData(prev => {
      const updated: CardData = { ...prev, [field]: value };
      if (field === 'nameEn') {
        updated.nameEn = value;
        updated.nameKr = '';
        updated.details = {
          ...updated.details,
          en_name: value,
          show_address: features.show_address ?? true,
          show_en_name: features.show_en_name ?? true
        };
      }
      if (field === 'address_en') {
        updated.address_en = value;
        updated.details = {
          ...updated.details,
          show_address: features.show_address ?? true,
          show_en_name: features.show_en_name ?? true,
          address_en: value
        };
        updated.addressLines = value ? [value] : [];
      }
      if (field === 'phone') {
        const raw = value.replace(/[^0-9+]/g, '');
        updated.phoneRaw = raw;
        if (!prev.whatsappUrl || prev.whatsappUrl.includes('wa.me')) {
          updated.whatsappUrl = raw ? `https://wa.me/${raw.replace(/^\+/, '')}` : '';
        }
      }
      if (field === 'website') {
        updated.websiteDisplay = value.replace(/^https?:\/\//, '');
      }
      return updated;
    });
  };

  const cleanCustomDomain = isMyCardMode && customDomain ? normalizeDomain(customDomain) : '';
  const cleanSlug = isMyCardMode
    ? (slug.trim().toLowerCase().replace(/[^a-z0-9-]/g, '') || 'card')
    : '';
  const rawExternalWebsite = (formData.website ?? '').trim();
  const effectiveUrl = isMyCardMode
    ? (cleanCustomDomain ? `https://${cleanCustomDomain}` : `https://${APP_BASE_DOMAIN}/card/${cleanSlug}`)
    : (rawExternalWebsite
        ? (/^https?:\/\//i.test(rawExternalWebsite) ? rawExternalWebsite : `https://${rawExternalWebsite}`)
        : '');
  const effectiveDisplayUrl = isMyCardMode
    ? (cleanCustomDomain || `${APP_BASE_DOMAIN}/card/${cleanSlug}`)
    : (rawExternalWebsite ? rawExternalWebsite.replace(/^https?:\/\//i, '').replace(/\/$/, '') : '');

  const handleResetSample = () => {
    if (isCreating) {
      setFormData({
        organization: '',
        organizationKr: '',
        subOrg: '',
        name: '',
        nameEn: '',
        nameKr: '',
        title: '',
        titleKr: '',
        phone: '',
        phoneRaw: '',
        whatsappUrl: '',
        email: '',
        website: isMyCardMode ? effectiveUrl : '',
        websiteDisplay: isMyCardMode ? effectiveDisplayUrl : '',
        addressLines: [],
        addressKr: '',
        address_en: '',
        details: {
          en_name: '',
          sub_org: '',
          address: '',
          address_en: '',
          slogan: '',
          show_address: true,
          show_en_name: true
        },
        googleMapsUrl: '',
        naverMapsUrl: ''
      });
      const recentThemePref = getMostRecentCardTheme();
      setTheme(recentThemePref?.theme || 'pure_white');
      setLayoutType('editorial_minimal');
      setCreationMode('template');
      setFeatures({
        show_en_name: true,
        show_sub_org: true,
        show_address: true,
        custom_logo: '',
        monogram_text: '',
        custom_bg_color: recentThemePref?.customBgColor ?? '',
        custom_bg_image: '',
        bg_overlay_strength: 'medium',
        bg_text_tone: 'auto',
        font_family: 'default',
        accent_color: '',
        name_scale: 'md',
        body_scale: 'md',
        back_layout: 'editorial_split',
        show_back_title: true,
        show_back_subtitle: true,
        show_back_qr: true,
        show_back_website: true,
        show_back_address: true
      });
    } else {
      const origWeb = (activeCard.data.website ?? '').trim();
      setFormData({
        ...activeCard.data,
        name: activeCard.data.name || activeCard.data.nameKr || '',
        nameEn: activeCard.data.nameEn ?? '',
        nameKr: '',
        website: isMyCardMode
          ? (origWeb || `https://${APP_BASE_DOMAIN}/card/${activeCard.slug || 'card'}`)
          : origWeb,
        websiteDisplay: isMyCardMode
          ? ((activeCard.data.websiteDisplay ?? '').trim() || `${APP_BASE_DOMAIN}/card/${activeCard.slug || 'card'}`)
          : ((activeCard.data.websiteDisplay ?? '').trim() || (origWeb ? origWeb.replace(/^https?:\/\//i, '').replace(/\/$/, '') : ''))
      });
      setSlug(isMyCardMode ? (activeCard.slug || 'card') : '');
      setCustomDomain(isMyCardMode ? (activeCard.customDomain || '') : '');
      setCategory(activeCard.category || (isMyCardMode ? '글로벌 네트워크' : 'VIP 파트너'));
      setNotes(activeCard.memo ?? activeCard.notes ?? '');
      setMetAt(activeCard.metAt || '');
      setMetLocation(activeCard.metLocation || '');
      setIsDefault(isMyCardMode ? Boolean(activeCard.isDefault) : false);
      setTheme(activeCard.theme || 'pure_white');
      setLayoutType(
        (activeCard.layout_type as CardLayoutType) ||
        ((activeCard as any).template_id as CardLayoutType) ||
        'editorial_minimal'
      );
      setFeatures({
        show_en_name: activeCard.card_features?.show_en_name ?? true,
        show_sub_org: activeCard.card_features?.show_sub_org ?? true,
        show_address: activeCard.card_features?.show_address ?? true,
        custom_logo: activeCard.card_features?.custom_logo ?? '',
        monogram_text: activeCard.card_features?.monogram_text ?? '',
        custom_bg_color: activeCard.card_features?.custom_bg_color ?? '',
        custom_bg_image: activeCard.card_features?.custom_bg_image ?? '',
        bg_overlay_strength: activeCard.card_features?.bg_overlay_strength ?? 'medium',
        bg_text_tone: activeCard.card_features?.bg_text_tone ?? 'auto',
        font_family: activeCard.card_features?.font_family ?? 'default',
        accent_color: activeCard.card_features?.accent_color ?? '',
        name_scale: activeCard.card_features?.name_scale ?? 'md',
        body_scale: activeCard.card_features?.body_scale ?? 'md',
        back_layout: activeCard.card_features?.back_layout ?? 'editorial_split',
        show_back_title: activeCard.card_features?.show_back_title ?? true,
        show_back_subtitle: activeCard.card_features?.show_back_subtitle ?? true,
        show_back_qr: activeCard.card_features?.show_back_qr ?? true,
        show_back_website: activeCard.card_features?.show_back_website ?? true,
        show_back_address: activeCard.card_features?.show_back_address ?? true
      });
      setCreationMode(resolveCardCreationMode(activeCard));
    }
  };

  const handleSave = () => {
    const cleanPrimaryName = (formData.name || formData.nameKr || '').trim() || t.common.unnamed;
    const rawSubName = (formData.nameEn ?? '').trim();
    const cleanNameEn =
      rawSubName && rawSubName.toLowerCase() !== cleanPrimaryName.toLowerCase()
        ? rawSubName
        : '';

    const cleanOrgKr = (formData.organizationKr ?? '').trim();
    const rawOrgEn = (formData.organization ?? '').trim();
    const cleanOrgEn =
      rawOrgEn && rawOrgEn.toLowerCase() !== cleanOrgKr.toLowerCase()
        ? rawOrgEn
        : '';

    const rawSubOrg = (formData.subOrg ?? '').trim();
    const cleanSubOrg =
      rawSubOrg &&
      rawSubOrg.toLowerCase() !== cleanOrgKr.toLowerCase() &&
      rawSubOrg.toLowerCase() !== cleanOrgEn.toLowerCase()
        ? rawSubOrg
        : '';

    const cleanTitleKr = (formData.titleKr ?? '').trim();
    const rawTitleEn = (formData.title ?? '').trim();
    const cleanTitleEn =
      rawTitleEn && rawTitleEn.toLowerCase() !== cleanTitleKr.toLowerCase()
        ? rawTitleEn
        : '';

    const cleanAddressKr = (formData.addressKr ?? '').trim();
    const rawAddressEn = (formData.address_en ?? formData.details?.address_en ?? '').trim();
    const finalAddressEn =
      rawAddressEn && rawAddressEn.toLowerCase() !== cleanAddressKr.toLowerCase()
        ? rawAddressEn
        : '';

    const finalData: CardData = {
      ...formData,
      name: cleanPrimaryName,
      nameEn: cleanNameEn,
      nameKr: '',
      organization: cleanOrgEn,
      organizationKr: cleanOrgKr,
      subOrg: cleanSubOrg,
      title: cleanTitleEn,
      titleKr: cleanTitleKr,
      addressKr: cleanAddressKr,
      address_en: finalAddressEn,
      addressLines: finalAddressEn ? [finalAddressEn] : [],
      website: effectiveUrl,
      websiteDisplay: effectiveDisplayUrl,
      details: {
        ...formData.details,
        en_name: cleanNameEn,
        sub_org: cleanSubOrg,
        address: cleanAddressKr,
        address_en: finalAddressEn,
        slogan: formData.backTagline,
        show_address: features.show_address ?? true,
        show_en_name: features.show_en_name ?? true
      }
    };

    const isPhotoMode = creationMode === 'photo';
    const isHtmlMode = creationMode === 'custom_html' || (creationMode as string) === 'custom';
    const resolvedOwnerKey = isMyCardMode
      ? (activeCard.ownerKey || activeCard.owner_key || generateOwnerKey())
      : undefined;

    const updated: StoredCard = {
      ...activeCard,
      data: finalData,
      theme,
      layout_type: layoutType,
      template_id: layoutType,
      card_features: features,
      category,
      notes: notes.trim() || undefined,
      memo: notes.trim() || undefined,
      metAt: !isMyCardMode ? (metAt.trim() || undefined) : undefined,
      metLocation: !isMyCardMode ? (metLocation.trim() || undefined) : undefined,
      slug: isMyCardMode ? cleanSlug : undefined,
      customDomain: isMyCardMode ? (cleanCustomDomain || undefined) : undefined,
      isDefault: isMyCardMode ? isDefault : false,
      isMyCard: Boolean(isMyCardMode),
      creation_mode: creationMode,
      ownerKey: resolvedOwnerKey,
      owner_key: resolvedOwnerKey,
      created_at: activeCard.created_at || new Date().toISOString(),
      details: {
        en_name: cleanNameEn,
        sub_org: cleanSubOrg,
        address: cleanAddressKr,
        address_en: finalAddressEn,
        slogan: formData.backTagline,
        show_address: features.show_address ?? true,
        show_en_name: features.show_en_name ?? true
      },
      html_front: isHtmlMode ? sanitizeHtml(htmlFront) : undefined,
      html_back: isHtmlMode ? sanitizeHtml(htmlBack) : undefined,
      front_image_url: isPhotoMode ? frontImageUrl : undefined,
      back_image_url: isPhotoMode ? backImageUrl : undefined,
      photo_url: isPhotoMode ? frontImageUrl : undefined,
      back_photo_url: isPhotoMode ? backImageUrl : undefined,
      scannedImage: isPhotoMode
        ? frontImageUrl
        : (activeCard.scannedImage || (promotedFromPhotoRef.current ? frontImageUrl : undefined)),
      scannedImageBack: isPhotoMode
        ? backImageUrl
        : (activeCard.scannedImageBack || (promotedFromPhotoRef.current ? backImageUrl : undefined)),
      isPhotoCard: isPhotoMode && Boolean(frontImageUrl)
    };

    onSave(updated);
    onClose();
  };

  handleSaveRef.current = handleSave;

  const handleHtmlEditorFaceChange = (face: 'front' | 'back') => {
    setHtmlEditorActiveFace(face);
    setPreviewFace(face);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 bg-[var(--app-overlay)] backdrop-blur-xl animate-in fade-in duration-200"
      onClick={onClose}
    >
      <style>{`
        .editor-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .editor-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .editor-scrollbar::-webkit-scrollbar-thumb { background: var(--app-scrollbar-thumb); border-radius: 9999px; }
        .editor-scrollbar::-webkit-scrollbar-thumb:hover { background: var(--app-scrollbar-thumb-hover); }
        .editor-scrollbar { scrollbar-width: thin; scrollbar-color: var(--app-scrollbar-thumb) transparent; }
      `}</style>

      <div
        role="dialog"
        aria-modal="true"
        className="CardEditorModal relative w-full max-w-6xl h-[100dvh] sm:h-[90dvh] sm:max-h-[880px] flex flex-col rounded-none sm:rounded-2xl bg-[var(--app-surface)] border-0 sm:border border-[var(--editor-control-border)] text-[var(--editor-text)] shadow-[var(--app-shadow)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header & Typographic Mode Tab Strip */}
        <header className="px-4 sm:px-9 pt-[calc(0.875rem+env(safe-area-inset-top,0px))] sm:pt-6 border-b border-[var(--editor-divider)] bg-[var(--app-surface)] shrink-0">
          <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4">
            <h3 className="text-[15px] sm:text-[17px] font-semibold text-[var(--editor-text)] tracking-tight truncate">
              {isCreating
                ? isMyCardMode
                  ? isEn ? 'Create My Card' : '새 내 명함 만들기'
                  : isEn ? 'Add Contact Card' : '보관함 명함 등록'
                : isMyCardMode
                  ? isEn ? 'Edit My Card' : '내 명함 편집'
                  : isEn ? 'Edit Contact Card' : '보관 명함 편집'}
            </h3>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResetSample}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] text-[var(--editor-label)] hover:text-[var(--editor-text)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-colors"
                title={isEn ? 'Reset' : '초기화'}
                aria-label={isEn ? 'Reset' : '초기화'}
              >
                <RotateCcw className="w-4 h-4 stroke-[1.75]" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center rounded-lg border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] text-[var(--editor-label)] hover:text-[var(--editor-text)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-colors"
                title={t.common.close}
                aria-label={t.common.close}
              >
                <X className="w-4 h-4 stroke-[1.75]" />
              </button>
            </div>
          </div>

          {/* Minimal Border-Bottom Typographic Mode Switcher */}
          <nav className="flex items-center gap-5 sm:gap-7 overflow-x-auto no-scrollbar" aria-label={isEn ? 'Creation mode' : '생성 방식'}>
            {CREATION_MODES.map((mode) => {
              const isActive =
                creationMode === mode.id ||
                (mode.id === 'custom_html' && (creationMode === 'custom' || creationMode === 'custom_html'));
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setCreationMode(mode.id)}
                  title={isEn ? mode.tooltipEn : mode.tooltip}
                  className={`relative min-h-[40px] inline-flex items-center pb-1 text-xs sm:text-[13px] tracking-wide whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none transition-colors ${
                    isActive
                      ? 'text-[var(--editor-text)] font-semibold'
                      : 'text-[var(--editor-muted)] hover:text-[var(--editor-text)] font-medium'
                  }`}
                >
                  {isEn ? mode.labelEn : mode.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--app-accent)]" />
                  )}
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main Split Workspace */}
        <div className="flex-1 grid grid-cols-12 overflow-y-auto lg:overflow-hidden editor-scrollbar min-h-0">
          {/* Mobile Compact Inline Live Preview Strip */}
          <EditorPreviewPanel
            inlineCompact={true}
            creationMode={creationMode}
            layoutType={layoutType}
            theme={theme}
            features={features}
            formData={formData}
            effectiveUrl={effectiveUrl}
            effectiveDisplayUrl={effectiveDisplayUrl}
            frontImageUrl={frontImageUrl}
            backImageUrl={backImageUrl}
            htmlFront={htmlFront}
            htmlBack={htmlBack}
            previewFace={previewFace}
            onFlipPreviewFace={() => setPreviewFace(prev => (prev === 'front' ? 'back' : 'front'))}
            onSetPreviewFace={setPreviewFace}
            onExpandPreview={() => setIsMobilePreviewOpen(true)}
          />

          {/* Left Inspector Panel */}
          <div className="order-2 lg:order-1 col-span-12 lg:col-span-5 h-auto lg:h-full lg:overflow-y-auto px-4 py-5 sm:px-9 sm:py-8 editor-scrollbar">
            {creationMode === 'template' && (
              <TemplateModeEditor
                theme={theme}
                layoutType={layoutType}
                onChangeTheme={setTheme}
                onChangeLayout={setLayoutType}
                formData={formData}
                onChangeFormField={handleFormFieldChange}
                features={features}
                onChangeFeatures={setFeatures}
                slug={slug}
                onChangeSlug={setSlug}
                customDomain={customDomain}
                onChangeCustomDomain={setCustomDomain}
                category={category}
                onChangeCategory={setCategory}
                isDefault={isDefault}
                onChangeIsDefault={setIsDefault}
                isMyCardMode={isMyCardMode}
                subTab={templateSubTab}
                onChangeSubTab={setTemplateSubTab}
                notes={notes}
                onChangeNotes={setNotes}
                metAt={metAt}
                onChangeMetAt={setMetAt}
                metLocation={metLocation}
                onChangeMetLocation={setMetLocation}
                onPreviewBack={() => setPreviewFace('back')}
              />
            )}

            {creationMode === 'photo' && (
              <PhotoArchivingEditor
                frontImageUrl={frontImageUrl}
                backImageUrl={backImageUrl}
                onChangeFrontImage={setFrontImageUrl}
                onChangeBackImage={setBackImageUrl}
                cardData={formData}
                onChangeCardData={handleFormFieldChange}
                slug={slug}
                onChangeSlug={setSlug}
                notes={notes}
                onChangeNotes={setNotes}
                metAt={metAt}
                onChangeMetAt={setMetAt}
                metLocation={metLocation}
                onChangeMetLocation={setMetLocation}
                category={category}
                onChangeCategory={setCategory}
                isMyCardMode={isMyCardMode}
                onPromoteToTemplate={(palette: ExtractedCardPalette) => {
                  promotedFromPhotoRef.current = true;
                  setTheme(palette.baseTheme);
                  setFeatures((prev) => ({
                    ...prev,
                    custom_bg_color: palette.backgroundHex,
                    accent_color: palette.accentHex,
                    custom_bg_image: '',
                  }));
                  setCreationMode('template');
                  setTemplateSubTab('visual_atelier');
                  setPreviewFace('front');
                }}
              />
            )}

            {(creationMode === 'custom_html' || (creationMode as string) === 'custom') && (
              <CustomHtmlEditor
                htmlFront={htmlFront}
                htmlBack={htmlBack}
                onChangeFront={setHtmlFront}
                onChangeBack={setHtmlBack}
                cardData={formData}
                onChangeCardData={handleFormFieldChange}
                activeFace={htmlEditorActiveFace}
                onChangeActiveFace={handleHtmlEditorFaceChange}
                category={category}
                onChangeCategory={setCategory}
              />
            )}
          </div>

          {/* Right Live Gallery Stage (Desktop lg+) */}
          <EditorPreviewPanel
            creationMode={creationMode}
            layoutType={layoutType}
            theme={theme}
            features={features}
            formData={formData}
            effectiveUrl={effectiveUrl}
            effectiveDisplayUrl={effectiveDisplayUrl}
            frontImageUrl={frontImageUrl}
            backImageUrl={backImageUrl}
            htmlFront={htmlFront}
            htmlBack={htmlBack}
            previewFace={previewFace}
            onFlipPreviewFace={() => setPreviewFace(prev => (prev === 'front' ? 'back' : 'front'))}
            onSetPreviewFace={setPreviewFace}
          />
        </div>

        {/* Restrained Footer */}
        <footer className="px-4 sm:px-9 py-3 sm:py-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--editor-divider)] bg-[var(--app-surface)] flex items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <div>
            {!isCreating && onDelete && activeCard.id && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(activeCard.id);
                }}
                className="min-h-[44px] sm:min-h-[40px] min-w-[44px] sm:min-w-0 px-3 rounded-lg border border-rose-500/35 bg-rose-500/[0.06] text-rose-600 dark:text-rose-300 hover:bg-rose-500/15 hover:border-rose-500/60 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                title={isEn ? 'Delete this card' : '이 명함 삭제'}
                aria-label={isEn ? 'Delete this card' : '이 명함 삭제'}
              >
                <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.common.delete}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] sm:min-h-[40px] px-4 sm:px-5 rounded-lg border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] hover:text-[var(--app-highlight-fg)] text-[var(--editor-text)] cursor-pointer text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-colors"
            >
              {t.common.cancel}
            </button>

            <button
              type="button"
              onClick={handleSave}
              className="min-h-[44px] sm:min-h-[40px] px-6 sm:px-7 rounded-lg bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] font-semibold text-xs sm:text-[13px] tracking-wide cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--app-accent)]/50 transition-opacity shadow-xs"
            >
              {isCreating ? (isEn ? 'Create' : '등록') : t.common.save}
            </button>
          </div>
        </footer>
      </div>

      {/* Dedicated Mobile Fullscreen Preview Modal */}
      {isMobilePreviewOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={isEn ? 'Full card preview' : '명함 전체 미리보기'}
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[var(--app-overlay)] backdrop-blur-xl animate-in fade-in duration-200 lg:hidden"
          onClick={() => setIsMobilePreviewOpen(false)}
        >
          <div
            className="CardEditorPreviewDialog relative w-full max-w-sm sm:max-w-md max-h-[92dvh] flex flex-col rounded-3xl bg-[var(--app-bg)] border border-[var(--editor-control-border)] text-[var(--editor-text)] shadow-[var(--app-shadow)] overflow-hidden animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Minimal Header */}
            <div className="px-4 sm:px-5 py-2.5 sm:py-3 border-b border-[var(--editor-divider)] flex items-center justify-between shrink-0 bg-[var(--app-surface)]/95 backdrop-blur-md">
              <span className="text-xs font-semibold text-[var(--editor-text)]">
                {isEn ? 'Preview' : '전체 미리보기'}
              </span>
              <button
                type="button"
                onClick={() => setIsMobilePreviewOpen(false)}
                className="min-w-[36px] min-h-[36px] rounded-full border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] flex items-center justify-center text-[var(--editor-label)] hover:text-[var(--editor-text)] hover:border-[var(--editor-input-border-hover)] transition-colors cursor-pointer"
                title={t.common.close}
                aria-label={t.common.close}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Preview Stage */}
            <div className="flex-1 min-h-0 overflow-hidden flex flex-col items-center justify-center p-4 sm:p-6 bg-[var(--app-surface-subtle)]">
              <EditorPreviewPanel
                isMobileModal={true}
                creationMode={creationMode}
                layoutType={layoutType}
                theme={theme}
                features={features}
                formData={formData}
                effectiveUrl={effectiveUrl}
                effectiveDisplayUrl={effectiveDisplayUrl}
                frontImageUrl={frontImageUrl}
                backImageUrl={backImageUrl}
                htmlFront={htmlFront}
                htmlBack={htmlBack}
                previewFace={previewFace}
                onFlipPreviewFace={() => setPreviewFace((prev) => (prev === 'front' ? 'back' : 'front'))}
                onSetPreviewFace={setPreviewFace}
              />
            </div>

            {/* Footer */}
            <div className="px-4 sm:px-6 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--editor-divider)] flex items-center justify-between gap-3 shrink-0 bg-[var(--app-surface)]/95 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setIsMobilePreviewOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--editor-control-border)] bg-[var(--editor-control-bg)] text-xs font-medium text-[var(--editor-text)] hover:border-[var(--editor-input-border-hover)] hover:bg-[var(--app-highlight)] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>{isEn ? '← Continue Editing' : '← 편집 계속하기'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsMobilePreviewOpen(false);
                  handleSave();
                }}
                className="min-h-[44px] px-6 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] text-xs font-semibold tracking-wide transition-all cursor-pointer shadow-[var(--app-shadow)] active:scale-95 whitespace-nowrap"
              >
                {isCreating ? (isEn ? 'Create Card' : '이 명함으로 등록') : isEn ? 'Save Changes' : '저장하기'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const CardEditModal = CardEditorModal;
export const CardFormModal = CardEditorModal;
