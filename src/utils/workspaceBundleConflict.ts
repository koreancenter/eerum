import type { CardData, StoredCard } from '../types/card';

export type BundleConflictResolution =
  | 'keep_both'
  | 'overwrite_incoming'
  | 'merge_fields'
  | 'keep_local';

export interface WorkspaceCardConflict {
  key: string; // Incoming card id
  localCard: StoredCard;
  incomingCard: StoredCard;
  reason: 'same_id_diverged' | 'same_contact_diverged';
  localUpdatedAt: string;
  incomingUpdatedAt: string;
  newerSide: 'local' | 'incoming' | 'tie';
  displayName: string;
}

export interface BundleConflictResolutionSummary {
  cards: StoredCard[];
  addedCount: number;
  identicalSkippedCount: number;
  forkedCount: number;
  overwrittenCount: number;
  mergedCount: number;
  keptLocalCount: number;
}

function normalizeEmail(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function normalizePhone(value?: string): string {
  return (value || '').replace(/\D+/g, '');
}

function parseTimestampMs(card: StoredCard): number {
  const candidate = card.updatedAt || card.updated_at || card.createdAt || card.created_at || '';
  const ms = Date.parse(candidate);
  return Number.isFinite(ms) ? ms : 0;
}

function getCardDisplayName(card: StoredCard): string {
  return (
    card.data?.nameKr?.trim() ||
    card.data?.name?.trim() ||
    card.data?.organizationKr?.trim() ||
    card.data?.organization?.trim() ||
    card.id
  );
}

/**
 * Deterministic canonical content string used to detect genuine edits vs identical duplicates.
 */
export function buildCardContentFingerprint(card: StoredCard): string {
  const d = card.data || ({} as CardData);
  return JSON.stringify({
    isMyCard: Boolean(card.isMyCard),
    category: card.category || '',
    theme: card.theme || '',
    layout_type: card.layout_type || '',
    creation_mode: card.creation_mode || '',
    notes: (card.notes || card.memo || '').trim(),
    metAt: card.metAt || '',
    metLocation: card.metLocation || '',
    data: {
      name: d.name || '',
      nameKr: d.nameKr || '',
      nameEn: d.nameEn || '',
      organization: d.organization || '',
      organizationKr: d.organizationKr || '',
      subOrg: d.subOrg || '',
      title: d.title || '',
      titleKr: d.titleKr || '',
      phone: d.phone || '',
      email: d.email || '',
      website: d.website || '',
      linkedinUrl: d.linkedinUrl || '',
      instagramUrl: d.instagramUrl || '',
      kakaoUrl: d.kakaoUrl || '',
      whatsappUrl: d.whatsappUrl || '',
      addressKr: d.addressKr || '',
      addressEn: d.addressEn || '',
      backTitle: d.backTitle || '',
      backSubtitle: d.backSubtitle || '',
      backTagline: d.backTagline || '',
      backHqAddress: d.backHqAddress || '',
    },
    hasScannedFront: Boolean(card.scannedImage),
    hasScannedBack: Boolean(card.scannedImageBack),
    hasBgImage: Boolean(card.card_features?.custom_bg_image),
    hasCustomHtml: Boolean(card.html_front || card.html_back),
  });
}

function findMatchingLocalCard(
  incoming: StoredCard,
  localById: Map<string, StoredCard>,
  localByEmail: Map<string, StoredCard>,
  localByPhone: Map<string, StoredCard>
): { local: StoredCard; reason: 'same_id_diverged' | 'same_contact_diverged' } | null {
  const byId = localById.get(incoming.id);
  if (byId) {
    return { local: byId, reason: 'same_id_diverged' };
  }

  const email = normalizeEmail(incoming.data?.email);
  if (email) {
    const byEmail = localByEmail.get(email);
    if (byEmail && Boolean(byEmail.isMyCard) === Boolean(incoming.isMyCard)) {
      return { local: byEmail, reason: 'same_contact_diverged' };
    }
  }

  const phone = normalizePhone(incoming.data?.phoneRaw || incoming.data?.phone);
  if (phone.length >= 7) {
    const byPhone = localByPhone.get(phone);
    if (byPhone && Boolean(byPhone.isMyCard) === Boolean(incoming.isMyCard)) {
      return { local: byPhone, reason: 'same_contact_diverged' };
    }
  }

  return null;
}

/**
 * Detects real card conflicts by ID, email/phone identity, timestamp, and content fingerprint.
 * Identical copies are skipped automatically rather than reported as conflicts.
 */
export function detectBundleCardConflicts(
  localCards: StoredCard[],
  incomingCards: StoredCard[]
): { conflicts: WorkspaceCardConflict[]; identicalCount: number; newCount: number } {
  const localById = new Map<string, StoredCard>();
  const localByEmail = new Map<string, StoredCard>();
  const localByPhone = new Map<string, StoredCard>();

  for (const card of localCards) {
    localById.set(card.id, card);
    const email = normalizeEmail(card.data?.email);
    if (email && !localByEmail.has(email)) localByEmail.set(email, card);
    const phone = normalizePhone(card.data?.phoneRaw || card.data?.phone);
    if (phone.length >= 7 && !localByPhone.has(phone)) localByPhone.set(phone, card);
  }

  const conflicts: WorkspaceCardConflict[] = [];
  let identicalCount = 0;
  let newCount = 0;

  for (const incoming of incomingCards) {
    const match = findMatchingLocalCard(incoming, localById, localByEmail, localByPhone);
    if (!match) {
      newCount += 1;
      continue;
    }

    const localFp = buildCardContentFingerprint(match.local);
    const incomingFp = buildCardContentFingerprint(incoming);
    if (localFp === incomingFp) {
      identicalCount += 1;
      continue;
    }

    const localMs = parseTimestampMs(match.local);
    const incomingMs = parseTimestampMs(incoming);
    const newerSide: 'local' | 'incoming' | 'tie' =
      localMs > incomingMs ? 'local' : incomingMs > localMs ? 'incoming' : 'tie';

    conflicts.push({
      key: incoming.id,
      localCard: match.local,
      incomingCard: incoming,
      reason: match.reason,
      localUpdatedAt: match.local.updatedAt || match.local.createdAt || '',
      incomingUpdatedAt: incoming.updatedAt || incoming.createdAt || '',
      newerSide,
      displayName: getCardDisplayName(match.local),
    });
  }

  return { conflicts, identicalCount, newCount };
}

function mergeDistinctNotes(primary?: string, secondary?: string): string | undefined {
  const a = (primary || '').trim();
  const b = (secondary || '').trim();
  if (!a && !b) return undefined;
  if (!a) return b;
  if (!b || a === b || a.includes(b)) return a;
  if (b.includes(a)) return b;
  return `${a}\n---\n${b}`;
}

function mergeCardRecords(localCard: StoredCard, incomingCard: StoredCard): StoredCard {
  const localMs = parseTimestampMs(localCard);
  const incomingMs = parseTimestampMs(incomingCard);
  const newer = incomingMs > localMs ? incomingCard : localCard;
  const older = incomingMs > localMs ? localCard : incomingCard;

  const mergedData: CardData = { ...older.data };
  for (const key of Object.keys(newer.data || {}) as Array<keyof CardData>) {
    const newerVal = newer.data[key];
    const olderVal = older.data[key];
    if (typeof newerVal === 'string') {
      if (newerVal.trim().length > 0) {
        (mergedData as unknown as Record<string, unknown>)[key] = newerVal;
      } else if (typeof olderVal === 'string' && olderVal.trim().length > 0) {
        (mergedData as unknown as Record<string, unknown>)[key] = olderVal;
      }
    } else if (Array.isArray(newerVal)) {
      if (newerVal.some((s) => typeof s === 'string' && s.trim().length > 0)) {
        (mergedData as unknown as Record<string, unknown>)[key] = newerVal;
      }
    } else if (newerVal !== undefined && newerVal !== null) {
      (mergedData as unknown as Record<string, unknown>)[key] = newerVal;
    }
  }

  const mergedNotes = mergeDistinctNotes(
    newer.notes || newer.memo,
    older.notes || older.memo
  );

  return {
    ...older,
    ...newer,
    id: localCard.id, // Preserve local card ID stability
    data: mergedData,
    ...(mergedNotes !== undefined ? { notes: mergedNotes } : {}),
    scannedImage: newer.scannedImage || older.scannedImage,
    scannedImageBack: newer.scannedImageBack || older.scannedImageBack,
    photo_url: newer.photo_url || older.photo_url,
    back_photo_url: newer.back_photo_url || older.back_photo_url,
    interactionCount: Math.max(
      localCard.interactionCount || 0,
      incomingCard.interactionCount || 0
    ),
    updatedAt: new Date().toISOString(),
  };
}

function createForkedIncomingCard(incoming: StoredCard, existingIds: Set<string>): StoredCard {
  const dateTag = new Date().toISOString().slice(0, 10);
  let forkId = `${incoming.id}-fork-${Date.now().toString(36)}`;
  let attempt = 1;
  while (existingIds.has(forkId)) {
    forkId = `${incoming.id}-fork-${Date.now().toString(36)}-${attempt}`;
    attempt += 1;
  }
  existingIds.add(forkId);

  const forkNote = `[충돌 보관 · ${dateTag}]`;
  const existingNote = (incoming.notes || incoming.memo || '').trim();
  const nextNote = existingNote
    ? existingNote.includes(forkNote)
      ? existingNote
      : `${existingNote}\n${forkNote}`
    : forkNote;

  return {
    ...incoming,
    id: forkId,
    slug: undefined, // Avoid colliding public share slug
    notes: nextNote,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Pure conflict resolution engine: never performs silent Last-Write-Wins.
 * Applies explicit per-card resolution (or user-selected default strategy) and returns a new array.
 */
export function applyBundleConflictResolutions(
  localCards: StoredCard[],
  incomingCards: StoredCard[],
  conflicts: WorkspaceCardConflict[],
  perCardResolutions: Record<string, BundleConflictResolution>,
  defaultStrategy: BundleConflictResolution = 'keep_both'
): BundleConflictResolutionSummary {
  const conflictByIncomingId = new Map(conflicts.map((c) => [c.key, c]));
  const resultMap = new Map<string, StoredCard>();
  const existingIds = new Set<string>();

  for (const card of localCards) {
    resultMap.set(card.id, card);
    existingIds.add(card.id);
  }

  let addedCount = 0;
  let identicalSkippedCount = 0;
  let forkedCount = 0;
  let overwrittenCount = 0;
  let mergedCount = 0;
  let keptLocalCount = 0;

  const localById = new Map(localCards.map((c) => [c.id, c]));
  const localByEmail = new Map<string, StoredCard>();
  const localByPhone = new Map<string, StoredCard>();
  for (const card of localCards) {
    const email = normalizeEmail(card.data?.email);
    if (email && !localByEmail.has(email)) localByEmail.set(email, card);
    const phone = normalizePhone(card.data?.phoneRaw || card.data?.phone);
    if (phone.length >= 7 && !localByPhone.has(phone)) localByPhone.set(phone, card);
  }

  for (const incoming of incomingCards) {
    const conflict = conflictByIncomingId.get(incoming.id);
    if (!conflict) {
      const existingMatch = findMatchingLocalCard(incoming, localById, localByEmail, localByPhone);
      if (existingMatch) {
        identicalSkippedCount += 1;
        continue;
      }
      let nextId = incoming.id;
      if (existingIds.has(nextId)) {
        nextId = `${incoming.id}-imp-${Date.now().toString(36)}`;
      }
      existingIds.add(nextId);
      resultMap.set(nextId, { ...incoming, id: nextId });
      addedCount += 1;
      continue;
    }

    const choice = perCardResolutions[conflict.key] ?? defaultStrategy;
    if (choice === 'keep_both') {
      const forked = createForkedIncomingCard(incoming, existingIds);
      resultMap.set(forked.id, forked);
      forkedCount += 1;
    } else if (choice === 'overwrite_incoming') {
      resultMap.set(conflict.localCard.id, {
        ...incoming,
        id: conflict.localCard.id,
        updatedAt: incoming.updatedAt || new Date().toISOString(),
      });
      overwrittenCount += 1;
    } else if (choice === 'merge_fields') {
      resultMap.set(
        conflict.localCard.id,
        mergeCardRecords(conflict.localCard, incoming)
      );
      mergedCount += 1;
    } else {
      keptLocalCount += 1;
    }
  }

  return {
    cards: Array.from(resultMap.values()),
    addedCount,
    identicalSkippedCount,
    forkedCount,
    overwrittenCount,
    mergedCount,
    keptLocalCount,
  };
}
