import { useState, useEffect, useCallback, useRef } from 'react';
import { StoredCard } from '../types/card';
import {
  loadUserCards,
  normalizeStoredCards,
  hasLocalWalletInitialized,
} from '../utils/initialCards';
import {
  resolvePublicRouteCard,
  getRouteSlug,
  isPublicSlugRoute,
  isPlatformHost,
  normalizeDomain,
} from '@/utils/cardSerializer';

import { isValidP2PRoomId } from '../types/api';
import { getCurrentLocale } from './useLocale';

export interface UsePublicCardRouteOptions {
  isAuthenticatedAccount: boolean;
  hasLocalCards: boolean;
  isPinConfigured: boolean;
  showToast: (msg: string) => void;
  onResolveOwnedMyCard: (ownedCardId?: string) => void;
  onApplySyncedCards: (normalizedCards: StoredCard[]) => void;
  onDetectP2PRoom?: (roomId: string) => void;
  onResetFlip: () => void;
}

export function usePublicCardRoute({
  isAuthenticatedAccount,
  hasLocalCards,
  isPinConfigured,
  showToast,
  onResolveOwnedMyCard,
  onApplySyncedCards,
  onDetectP2PRoom,
  onResetFlip,
}: UsePublicCardRouteOptions) {
  // External Public Shared Landing State (strictly isolated from internal studio & vault views)
  const [publicCard, setPublicCard] = useState<StoredCard | null>(null);
  const [isPublicExternalView, setIsPublicExternalView] = useState<boolean>(false);
  const [isResolvingPublicRoute, setIsResolvingPublicRoute] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isPublicSlugRoute() : false
  );

  const callbacksRef = useRef({
    showToast,
    onResolveOwnedMyCard,
    onApplySyncedCards,
    onDetectP2PRoom,
    onResetFlip,
  });

  useEffect(() => {
    callbacksRef.current = {
      showToast,
      onResolveOwnedMyCard,
      onApplySyncedCards,
      onDetectP2PRoom,
      onResetFlip,
    };
  }, [showToast, onResolveOwnedMyCard, onApplySyncedCards, onDetectP2PRoom, onResetFlip]);

  const cleanPublicUrlToRoot = useCallback(() => {
    if (typeof window !== 'undefined' && isPublicSlugRoute()) {
      window.history.replaceState({}, document.title, '/');
    }
    setPublicCard(null);
    setIsPublicExternalView(false);
    setIsResolvingPublicRoute(false);
  }, []);

  // 1. URL Sync & P2P Pairing Detection (Cross-device anonymous wallet)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const searchParams = new URLSearchParams(window.location.search);

    const p2pRoomId = searchParams.get('p2p');
    if (p2pRoomId) {
      const trimmedRoom = p2pRoomId.trim();
      const url = new URL(window.location.href);
      url.searchParams.delete('p2p');
      window.history.replaceState({}, document.title, url.pathname + (url.search || ''));

      if (isValidP2PRoomId(trimmedRoom)) {
        setPublicCard(null);
        setIsPublicExternalView(false);
        callbacksRef.current.onDetectP2PRoom?.(trimmedRoom);
      } else {
        callbacksRef.current.showToast(
          getCurrentLocale() === 'en'
            ? 'Invalid P2P pairing code.'
            : '유효하지 않은 P2P 연결 코드입니다.'
        );
      }
      return;
    }

    const syncId = searchParams.get('sync');
    if (syncId) {
      const initialHash = window.location.hash || '';
      import('../utils/syncWallet').then(({ parseSyncKeyFromHash, pullWalletFromEdge }) => {
        const syncKeyFromHash = parseSyncKeyFromHash(initialHash);
        // Immediately scrub sensitive sync ID and #k= decryption key from URL bar
        const url = new URL(window.location.href);
        url.searchParams.delete('sync');
        url.hash = '';
        window.history.replaceState({}, document.title, url.pathname + (url.search || ''));

        pullWalletFromEdge(syncId, undefined, syncKeyFromHash).then((remoteCards) => {
          if (remoteCards && Array.isArray(remoteCards) && remoteCards.length > 0) {
            const normalized = normalizeStoredCards(remoteCards);
            setPublicCard(null);
            setIsPublicExternalView(false);
            callbacksRef.current.onApplySyncedCards(normalized);
            callbacksRef.current.showToast(
              getCurrentLocale() === 'en'
                ? 'Device vault synced successfully.'
                : '기기 보관함이 성공적으로 동기화되었습니다.'
            );
          } else if (syncKeyFromHash === null) {
            callbacksRef.current.showToast(
              getCurrentLocale() === 'en'
                ? 'Encryption key missing from sync link. Please re-scan the latest QR code.'
                : '동기화 링크에 복호화 키가 없습니다. 최신 QR 코드를 다시 스캔해 주세요.'
            );
          }
        });
      });
    }
  }, []);

  const lastEvaluatedUrlRef = useRef<string | null>(null);

  // 2. Public URL Route Evaluation (Runs ONLY on initial load & actual URL Back/Forward changes, NEVER on cards state mutations)
  const evaluatePublicRoute = useCallback((isFromPopState = false) => {
    if (typeof window === 'undefined') return;

    const currentUrlKey = `${window.location.pathname}${window.location.search}`;
    if (isFromPopState && lastEvaluatedUrlRef.current === currentUrlKey) {
      return;
    }
    lastEvaluatedUrlRef.current = currentUrlKey;

    try {
      if (!isPublicSlugRoute()) {
        setPublicCard(null);
        setIsPublicExternalView(false);
        setIsResolvingPublicRoute(false);
        return;
      }

      const localMyCards = loadUserCards().filter((c) => c.isMyCard);
      const localOwnedMatch = resolvePublicRouteCard(localMyCards, []);
      if (localOwnedMatch) {
        setPublicCard(null);
        setIsPublicExternalView(false);
        setIsResolvingPublicRoute(false);
        callbacksRef.current.onResolveOwnedMyCard(localOwnedMatch.id);
        return;
      }

      setIsResolvingPublicRoute(true);
      const slug = getRouteSlug();
      const hostname = window.location.hostname.toLowerCase();
      const customDomainParam = !isPlatformHost(hostname) ? normalizeDomain(hostname) : null;

      const endpoint = customDomainParam
        ? `/api/resolve?domain=${encodeURIComponent(customDomainParam)}`
        : slug
          ? `/api/cards?slug=${encodeURIComponent(slug)}`
          : null;

      import('../constants/sampleCards')
        .then(({ INITIAL_CARDS }) => {
          const sampleFallback = resolvePublicRouteCard([], INITIAL_CARDS);

          if (!endpoint) {
            if (sampleFallback) {
              setPublicCard(sampleFallback);
              setIsPublicExternalView(true);
              callbacksRef.current.onResetFlip();
            }
            setIsResolvingPublicRoute(false);
            return;
          }

          fetch(endpoint)
            .then((res) => (res.ok ? res.json() : null))
            .then((payload) => {
              const remoteCard: StoredCard | null = payload?.card || sampleFallback || null;
              if (!remoteCard) {
                setIsResolvingPublicRoute(false);
                return;
              }

              const currentMyCards = loadUserCards().filter((c) => c.isMyCard);
              const isOwnedByLocalUser = currentMyCards.some(
                (c) =>
                  c.id === remoteCard.id ||
                  (Boolean(remoteCard.owner_key) && c.owner_key === remoteCard.owner_key)
              );

              if (isOwnedByLocalUser) {
                const owned =
                  currentMyCards.find(
                    (c) =>
                      c.id === remoteCard.id ||
                      (Boolean(remoteCard.owner_key) && c.owner_key === remoteCard.owner_key)
                  ) || currentMyCards[0];
                setPublicCard(null);
                setIsPublicExternalView(false);
                setIsResolvingPublicRoute(false);
                callbacksRef.current.onResolveOwnedMyCard(owned?.id);
              } else {
                setPublicCard(remoteCard);
                setIsPublicExternalView(true);
                setIsResolvingPublicRoute(false);
                callbacksRef.current.onResetFlip();
              }
            })
            .catch(() => {
              if (sampleFallback) {
                setPublicCard(sampleFallback);
                setIsPublicExternalView(true);
                callbacksRef.current.onResetFlip();
              }
              setIsResolvingPublicRoute(false);
            });
        })
        .catch(() => {
          setIsResolvingPublicRoute(false);
        });
    } catch (e) {
      console.error('URL routing error', e);
      setIsResolvingPublicRoute(false);
    }
  }, []);

  useEffect(() => {
    evaluatePublicRoute(false);
    const handlePopState = () => evaluatePublicRoute(true);
    const handleRouteChange = () => evaluatePublicRoute(false);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('eerum:routechange', handleRouteChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('eerum:routechange', handleRouteChange);
    };
  }, [evaluatePublicRoute]);

  // Strict visitor classification:
  // True when viewing a public shared link (/card/:slug) without an active signed-in local account session
  const hasLocalUserSession =
    isAuthenticatedAccount &&
    (hasLocalCards || isPinConfigured || hasLocalWalletInitialized());
  const isUnauthenticatedExternalVisitor =
    isPublicExternalView && Boolean(publicCard) && !hasLocalUserSession;

  return {
    publicCard,
    isPublicExternalView,
    isResolvingPublicRoute,
    isUnauthenticatedExternalVisitor,
    cleanPublicUrlToRoot,
  };
}
