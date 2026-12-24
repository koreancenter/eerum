import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { CardData, CardFeatures, CardLayoutType, CardTheme } from '../types/card';
import { downloadVCard, generateVCard } from '@/utils/cardExporter';
import { downloadCardAsPng, type CardExportFace } from '@/utils/cardImageExporter';
import { shareOrCopyLink } from '@/utils/share';
import {
  downloadLockscreenWallpaper,
  type LockscreenWallpaperTheme,
  type LockscreenWallpaperLayout,
} from '@/utils/lockscreenWallpaper';
import {
  X,
  Copy,
  Check,
  Download,
  Share2,
  UserPlus,
  Printer,
  FileCode2,
  Wallpaper,
  Mail,
  Sparkles,
  ImageDown,
} from 'lucide-react';
import { useLocale } from '@/hooks/useLocale';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: 'release', listener: () => void) => void;
  removeEventListener?: (type: 'release', listener: () => void) => void;
}

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: CardData;
  theme?: CardTheme;
  layout_type?: CardLayoutType;
  card_features?: CardFeatures;
  photoUrl?: string;
  backPhotoUrl?: string;
  isPhotoCard?: boolean;
  html_front?: string;
  html_back?: string;
  cardUrl?: string;
  isMyCard?: boolean;
  onOpenPrint?: () => void;
  onOpenExport?: () => void;
  onOpenEmailSignature?: () => void;
  onShowToast?: (msg: string) => void;
  isSampleMode?: boolean;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  data,
  theme = 'pure_white',
  layout_type = 'editorial_minimal',
  card_features,
  photoUrl,
  backPhotoUrl,
  isPhotoCard,
  html_front,
  html_back,
  cardUrl,
  isMyCard = false,
  onOpenPrint,
  onOpenExport,
  onOpenEmailSignature,
  onShowToast,
  isSampleMode = false,
}) => {
  const { isEn, t } = useLocale();
  const [copied, setCopied] = useState(false);
  const [sharedCopied, setSharedCopied] = useState(false);
  const [qrType, setQrType] = useState<'url' | 'vcard'>('url');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [wallpaperTheme, setWallpaperTheme] = useState<LockscreenWallpaperTheme>('dark');
  const [wallpaperLayout, setWallpaperLayout] = useState<LockscreenWallpaperLayout>('card_plate');
  const [isWallpaperPanelOpen, setIsWallpaperPanelOpen] = useState(false);
  const [isSavingWallpaper, setIsSavingWallpaper] = useState(false);
  const [isPngMenuOpen, setIsPngMenuOpen] = useState(false);
  const [exportingFace, setExportingFace] = useState<CardExportFace | null>(null);
  const [isWakeLockActive, setIsWakeLockActive] = useState(false);

  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const resolvedUrl = cardUrl || data.website || 'https://eerum.goguma.app/card/master';

  // Generate high-contrast QR code
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    const qrTarget = qrType === 'url' ? resolvedUrl : generateVCard(data);
    QRCode.toDataURL(qrTarget, {
      width: isMyCard ? 520 : 640,
      margin: isMyCard ? 1 : 2.5,
      color: {
        dark: '#0A0A0B',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => console.error('Failed to generate QR code:', err));

    return () => {
      active = false;
    };
  }, [isOpen, isMyCard, qrType, resolvedUrl, data]);

  // Screen Wake Lock API for Quick QR style pass view
  useEffect(() => {
    if (!isOpen || isMyCard) return;
    let isDisposed = false;

    const requestWakeLock = async () => {
      if (typeof navigator === 'undefined') return;
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!navWithWakeLock.wakeLock || typeof navWithWakeLock.wakeLock.request !== 'function') {
        return;
      }

      try {
        if (wakeLockRef.current && !wakeLockRef.current.released) {
          return;
        }
        const sentinel = await navWithWakeLock.wakeLock.request('screen');
        if (isDisposed) {
          sentinel.release().catch(() => {});
          return;
        }
        wakeLockRef.current = sentinel;
        setIsWakeLockActive(true);
        sentinel.addEventListener?.('release', () => {
          if (!isDisposed) {
            setIsWakeLockActive(false);
          }
        });
      } catch {
        if (!isDisposed) {
          setIsWakeLockActive(false);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && !isDisposed) {
        requestWakeLock();
      }
    };

    requestWakeLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      isDisposed = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (wakeLockRef.current && !wakeLockRef.current.released) {
        wakeLockRef.current.release().catch(() => {});
      }
      wakeLockRef.current = null;
      setIsWakeLockActive(false);
    };
  }, [isOpen, isMyCard]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const primaryName = (data.name || data.nameKr || t.common.cardFallback).trim();
  const primaryTitle = (data.titleKr || data.title || '').trim();
  const primaryOrg = (data.organizationKr || data.organization || '').trim();
  const displayHost = (data.websiteDisplay || resolvedUrl)
    .replace(/^https?:\/\//i, '')
    .replace(/\/$/, '');
  const subtitleParts = [primaryTitle, primaryOrg].filter(Boolean);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(resolvedUrl);
      setCopied(true);
      onShowToast?.(t.cardActions.linkCopiedToast);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onShowToast?.(t.cardActions.linkCopyFailedToast);
    }
  };

  const handleDownloadVCard = () => {
    downloadVCard(data);
    onShowToast?.(t.cardActions.vcardDownloadedToast(primaryName));
  };

  const handleNativeShare = async () => {
    const summary = [primaryOrg, primaryTitle, primaryName].filter(Boolean).join(' ');
    await shareOrCopyLink({
      title: primaryOrg ? `${primaryName} — ${primaryOrg}` : primaryName,
      text: t.modals.shareCardIntroText(summary),
      url: resolvedUrl,
      onCopied: () => {
        setSharedCopied(true);
        onShowToast?.(t.cardActions.linkCopiedToast);
        setTimeout(() => setSharedCopied(false), 2000);
      },
      onCopyError: () => onShowToast?.(t.cardActions.linkCopyFailedToast),
    });
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `QR_${primaryName}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleSaveWallpaper = async () => {
    if (isSavingWallpaper) return;
    setIsSavingWallpaper(true);
    try {
      await downloadLockscreenWallpaper({
        data,
        cardUrl: resolvedUrl,
        theme: wallpaperTheme,
        layout: wallpaperLayout,
        qrMode: qrType,
        cardTheme: theme,
        card_features,
      });
      onShowToast?.(
        isEn
          ? 'Lockscreen wallpaper saved.'
          : '잠금화면 배경화면을 저장했습니다.'
      );
    } catch {
      onShowToast?.(t.modals.wallpaperFailedToast);
    } finally {
      setIsSavingWallpaper(false);
    }
  };

  const handleSaveCardPng = async (face: CardExportFace) => {
    if (exportingFace) return;
    setExportingFace(face);
    try {
      await downloadCardAsPng({
        data,
        theme,
        layout_type,
        card_features,
        face,
        photoUrl,
        backPhotoUrl,
        isPhotoCard,
        html_front,
        html_back,
      });
      const faceLabel =
        face === 'front'
          ? isEn ? 'front' : '앞면'
          : face === 'back'
            ? isEn ? 'back' : '뒷면'
            : isEn ? 'front & back' : '앞·뒷면 합성';
      onShowToast?.(
        isEn
          ? `Saved ${faceLabel} card image (PNG).`
          : `명함 ${faceLabel} 이미지(PNG)를 저장했습니다.`
      );
    } catch (err) {
      console.error('Failed to export card PNG:', err);
      onShowToast?.(
        isEn ? 'Failed to save card image.' : '명함 이미지 저장에 실패했습니다.'
      );
    } finally {
      setExportingFace(null);
    }
  };

  // Vault Contact Share Modal: Identical fullscreen pass layout to QuickQrPassModal
  // (Print, Lockscreen Wallpaper, and HTML Export intentionally omitted for third-party cards)
  if (!isMyCard) {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.modals.shareAria}
        className="fixed inset-0 z-50 bg-[var(--app-bg)] text-[var(--app-text)] flex flex-col justify-between overflow-y-auto pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)] pr-[env(safe-area-inset-right,0px)] animate-in fade-in duration-150"
      >
        {/* Top Pass Header */}
        <div className="w-full max-w-md mx-auto px-5 pt-3 pb-1 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {isWakeLockActive && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[10px] text-emerald-700 dark:text-emerald-300 font-medium whitespace-nowrap">
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>{t.modals.quickQrWakeLock}</span>
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            title={t.common.close}
            aria-label={t.common.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main High-Contrast Pass Body */}
        <div className="w-full max-w-md mx-auto px-5 py-2 pb-6 flex-1 flex flex-col items-center justify-center gap-3.5 sm:gap-4">
          {/* Minimal Border-Bottom QR Type Switcher */}
          <div
            role="tablist"
            aria-label={t.modals.qrTypeAria}
            className="w-full max-w-[290px] flex items-center justify-center gap-6 border-b border-[var(--app-border)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={qrType === 'url'}
              onClick={() => setQrType('url')}
              className={`relative pb-2.5 text-xs tracking-wide cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none ${
                qrType === 'url'
                  ? 'text-[var(--app-text)] font-semibold'
                  : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
              }`}
            >
              {t.modals.webLinkQr}
              {qrType === 'url' && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[var(--app-accent)]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={qrType === 'vcard'}
              onClick={() => setQrType('vcard')}
              className={`relative pb-2.5 text-xs tracking-wide cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none ${
                qrType === 'vcard'
                  ? 'text-[var(--app-text)] font-semibold'
                  : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
              }`}
            >
              {t.modals.vcardQr}
              {qrType === 'vcard' && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] bg-[var(--app-accent)]" />
              )}
            </button>
          </div>

          {/* High-Contrast Scannable QR Plate */}
          <div className="w-full max-w-[290px] aspect-square bg-white rounded-xl p-4 shadow-[var(--app-shadow)] ring-1 ring-black/5 flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`${primaryName} QR`}
                className="w-full h-full object-contain select-none"
              />
            ) : (
              <div className="text-xs font-medium text-neutral-500">{t.modals.qrGenerating}</div>
            )}
          </div>

          <p className="text-xs text-[var(--app-text-muted)] font-mono truncate max-w-full px-2">
            {qrType === 'url' ? displayHost : data.phone || data.email || displayHost}
          </p>

          {/* Centered Icon-Only Toolbar */}
          <div
            role="toolbar"
            aria-label={t.modals.shareToolbarAria}
            className="w-full flex items-center justify-center gap-1.5 sm:gap-2.5 pt-1"
          >
            <button
              type="button"
              onClick={handleDownloadVCard}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] active:scale-95 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={t.vault.kebabSaveVcf}
              aria-label={t.vault.kebabSaveVcf}
            >
              <UserPlus className="w-4 h-4 stroke-[1.75]" />
            </button>

            <button
              type="button"
              onClick={handleNativeShare}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] active:scale-95 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={sharedCopied ? t.common.copied : t.modals.shareShort}
              aria-label={sharedCopied ? t.common.copied : t.modals.shareShort}
            >
              {sharedCopied ? (
                <Check className="w-4 h-4 stroke-[2] text-emerald-500" />
              ) : (
                <Share2 className="w-4 h-4 stroke-[1.75]" />
              )}
            </button>

            <span className="border-r border-[var(--app-border)] h-3.5 mx-0.5 self-center" aria-hidden="true" />

            <button
              type="button"
              onClick={handleCopyLink}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] active:scale-95 transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={copied ? t.common.copied : t.cardActions.copyLink}
              aria-label={copied ? t.common.copied : t.cardActions.copyLink}
            >
              {copied ? (
                <Check className="w-4 h-4 stroke-[2] text-emerald-500" />
              ) : (
                <Copy className="w-4 h-4 stroke-[1.75]" />
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="w-10 h-10 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] active:scale-95 transition-all duration-200 cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
              title={isEn ? 'Save QR Image' : 'QR 이미지 저장'}
              aria-label={isEn ? 'Save QR Image' : 'QR 이미지 저장'}
            >
              <Download className="w-4 h-4 stroke-[1.75]" />
            </button>
          </div>
          {isSampleMode && (
            <p className="mt-3 text-[11px] text-[var(--app-text-muted)] text-center leading-relaxed">
              {isEn
                ? 'Sample cards are not saved; external links stay preview-only.'
                : '샘플 명함은 저장되지 않아 외부 링크가 유지되지 않습니다.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[var(--app-overlay)] backdrop-blur-xl animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Single Minimalist Modal Surface */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.modals.shareAria}
        className="relative w-full max-w-[380px] sm:max-w-[400px] max-h-[92dvh] overflow-y-auto overscroll-contain bg-[var(--app-surface)] border border-[var(--app-border)] text-[var(--app-text)] rounded-3xl px-5 py-6 sm:px-7 sm:py-7 shadow-[var(--app-shadow)] flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button with >= 40px touch hitbox */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text)] rounded-full hover:bg-[var(--app-surface-subtle)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
          title={t.common.close}
          aria-label={t.common.close}
        >
          <X className="w-4 h-4 stroke-[1.75]" />
        </button>

        {/* 1. Clean Header */}
        <div className="w-full text-center px-8 mb-5">
          <h3 className="text-base sm:text-lg font-semibold text-[var(--app-text)] tracking-tight truncate">
            {data.name}
          </h3>
          {subtitleParts.length > 0 && (
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5 truncate">
              {subtitleParts.join(' · ')}
            </p>
          )}
        </div>

        {/* 2. Sleek 2-Tab Segmented Switcher */}
        <div
          role="tablist"
          aria-label={t.modals.qrTypeAria}
          className="w-full grid grid-cols-2 p-1 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] mb-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={qrType === 'url'}
            onClick={() => setQrType('url')}
            className={`py-2 px-3 rounded-lg text-xs cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] ${
              qrType === 'url'
                ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold shadow-sm'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
            }`}
          >
            {t.modals.webLinkQr}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={qrType === 'vcard'}
            onClick={() => setQrType('vcard')}
            className={`py-2 px-3 rounded-lg text-xs cursor-pointer whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] ${
              qrType === 'vcard'
                ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] font-semibold shadow-sm'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
            }`}
          >
            {t.modals.vcardQr}
          </button>
        </div>

        {/* 3. Unnested Single QR Code Section (No Box-in-Box) */}
        <div className="flex flex-col items-center">
          <div className="bg-white rounded-xl p-4 shadow-sm ring-1 ring-black/5 flex items-center justify-center">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={qrType === 'url' ? t.modals.webLinkQr : t.modals.vcardQr}
                className="w-40 h-40 sm:w-44 sm:h-44 object-contain select-none shrink-0"
              />
            ) : (
              <div className="w-40 h-40 sm:w-44 sm:h-44 flex items-center justify-center text-xs text-neutral-500 shrink-0">
                {t.modals.qrGenerating}
              </div>
            )}
          </div>

          <p className="text-xs text-[var(--app-text-muted)] mt-3.5 text-center">
            {qrType === 'url'
              ? t.modals.scanToViewCard
              : t.modals.scanToSaveContact}
          </p>

          {qrType === 'url' ? (
            <button
              type="button"
              onClick={handleCopyLink}
              className="mt-1.5 min-h-[36px] px-3 py-1 text-xs font-medium text-[var(--app-text)] hover:opacity-80 inline-flex items-center gap-1.5 cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] rounded-lg"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{t.common.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
                  <span>{t.cardActions.copyLink}</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownloadVCard}
              className="mt-1.5 min-h-[36px] px-3 py-1 text-xs font-medium text-[var(--app-text)] hover:opacity-80 inline-flex items-center gap-1.5 cursor-pointer transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)] rounded-lg"
            >
              <Download className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
              <span>{t.modals.downloadVcf}</span>
            </button>
          )}
        </div>

        {/* 4. Restrained borderless tools for isMyCard */}
        {isPngMenuOpen && (
          <div className="w-full pt-3 mt-4 border-t border-[var(--app-border)] grid grid-cols-3 gap-1.5 animate-in fade-in duration-150">
            <button
              type="button"
              disabled={exportingFace !== null}
              onClick={() => handleSaveCardPng('front')}
              className="h-9 px-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] hover:bg-[var(--app-border)] text-[11.5px] font-medium text-[var(--app-text)] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5 stroke-[1.75] shrink-0" />
              <span>
                {exportingFace === 'front'
                  ? isEn ? 'Saving' : '저장 중'
                  : isEn ? 'Front' : '앞면'}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingFace !== null}
              onClick={() => handleSaveCardPng('back')}
              className="h-9 px-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-surface-subtle)] hover:bg-[var(--app-border)] text-[11.5px] font-medium text-[var(--app-text)] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5 stroke-[1.75] shrink-0" />
              <span>
                {exportingFace === 'back'
                  ? isEn ? 'Saving' : '저장 중'
                  : isEn ? 'Back' : '뒷면'}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingFace !== null}
              onClick={() => handleSaveCardPng('duo')}
              className="h-9 px-2 rounded-xl border border-[var(--app-border)] bg-[var(--app-accent)] text-[var(--app-accent-fg)] hover:opacity-90 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 transition-opacity whitespace-nowrap"
            >
              <ImageDown className="w-3.5 h-3.5 stroke-[1.75] shrink-0" />
              <span>
                {exportingFace === 'duo'
                  ? isEn ? 'Saving' : '저장 중'
                  : isEn ? 'Duo' : '합성'}
              </span>
            </button>
          </div>
        )}

        {isWallpaperPanelOpen && (
          <div className="w-full pt-3 mt-4 border-t border-[var(--app-border)] space-y-2.5 animate-in fade-in duration-150">
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {(
                [
                  { id: 'dark', label: '다크', labelEn: 'Dark' },
                  { id: 'light', label: '라이트', labelEn: 'Light' },
                  { id: 'navy', label: '네이비', labelEn: 'Navy' },
                  { id: 'forest', label: '포레스트', labelEn: 'Forest' },
                  { id: 'match_card', label: '카드색', labelEn: 'Card' },
                ] as { id: LockscreenWallpaperTheme; label: string; labelEn: string }[]
              ).map((opt) => {
                const selected = wallpaperTheme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setWallpaperTheme(opt.id)}
                    className={`h-7 px-2.5 rounded-full border text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--app-accent)] text-[var(--app-accent-fg)] border-[var(--app-accent)] font-semibold'
                        : 'bg-transparent border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
                    }`}
                  >
                    {isEn ? opt.labelEn : opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="grid grid-cols-2 p-0.5 rounded-lg bg-[var(--app-surface-subtle)] border border-[var(--app-border)]">
                <button
                  type="button"
                  aria-pressed={wallpaperLayout === 'card_plate'}
                  onClick={() => setWallpaperLayout('card_plate')}
                  className={`h-7 px-2.5 rounded-md text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                    wallpaperLayout === 'card_plate'
                      ? 'bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-xs'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
                  }`}
                >
                  {isEn ? 'Framed' : '카드형'}
                </button>
                <button
                  type="button"
                  aria-pressed={wallpaperLayout === 'minimal_float'}
                  onClick={() => setWallpaperLayout('minimal_float')}
                  className={`h-7 px-2.5 rounded-md text-[11px] cursor-pointer transition-colors whitespace-nowrap ${
                    wallpaperLayout === 'minimal_float'
                      ? 'bg-[var(--app-surface)] text-[var(--app-text)] font-semibold shadow-xs'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] font-medium'
                  }`}
                >
                  {isEn ? 'Minimal' : '미니멀'}
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveWallpaper}
                disabled={isSavingWallpaper}
                className="flex-1 h-8 px-3 rounded-lg bg-[var(--app-accent)] text-[var(--app-accent-fg)] hover:opacity-90 text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 transition-opacity whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 stroke-[1.75]" />
                <span>
                  {isSavingWallpaper ? t.modals.generatingWallpaper : isEn ? 'Save Wallpaper' : '배경화면 저장'}
                </span>
              </button>
            </div>
          </div>
        )}

        <div className={`w-full pt-4 ${isPngMenuOpen || isWallpaperPanelOpen ? 'mt-3' : 'mt-5 border-t border-[var(--app-border)]'} flex flex-wrap items-center justify-center gap-x-4 gap-y-2`}>
          <button
            type="button"
            aria-expanded={isPngMenuOpen}
            onClick={() => {
              setIsPngMenuOpen((prev) => !prev);
              setIsWallpaperPanelOpen(false);
            }}
            className={`min-h-[36px] px-2 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isPngMenuOpen
                ? 'text-[var(--app-text)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
            }`}
          >
            <ImageDown className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>{isEn ? 'PNG Image' : '카드 이미지'}</span>
          </button>

          {onOpenPrint && (
            <button
              type="button"
              onClick={onOpenPrint}
              className="min-h-[36px] px-2 py-1 text-[11px] font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>{t.modals.printPdf}</span>
            </button>
          )}

          {onOpenEmailSignature && (
            <button
              type="button"
              onClick={onOpenEmailSignature}
              className="min-h-[36px] px-2 py-1 text-[11px] font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Mail className="w-3.5 h-3.5 stroke-[1.75]" />
              <span>{t.modals.emailSignature}</span>
            </button>
          )}

          <button
            type="button"
            aria-expanded={isWallpaperPanelOpen}
            onClick={() => {
              setIsWallpaperPanelOpen((prev) => !prev);
              setIsPngMenuOpen(false);
            }}
            className={`min-h-[36px] px-2 py-1 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              isWallpaperPanelOpen
                ? 'text-[var(--app-text)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
            }`}
          >
            <Wallpaper className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>{t.modals.saveWallpaper}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (onOpenExport) {
                onOpenExport();
              } else {
                handleDownloadQr();
              }
            }}
            className="min-h-[36px] px-2 py-1 text-[11px] font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text)] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <FileCode2 className="w-3.5 h-3.5 stroke-[1.75]" />
            <span>{t.modals.htmlExport}</span>
          </button>
        </div>

        {isSampleMode && (
          <p className="mt-3 text-[11px] text-[var(--app-text-muted)] text-center leading-relaxed">
            {isEn
              ? 'Sample cards are not saved; external links stay preview-only.'
              : '샘플 명함은 저장되지 않아 외부 링크가 유지되지 않습니다.'}
          </p>
        )}
      </div>
    </div>
  );
};
