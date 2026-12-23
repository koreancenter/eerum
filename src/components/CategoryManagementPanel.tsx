import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Plus,
  Pencil,
  GitMerge,
  Trash2,
  Check,
  RotateCcw,
  ArrowRight,
} from 'lucide-react';
import { getDeleteFallbackCategory } from '../utils/categories';
import { useLocale } from '../hooks/useLocale';

export interface CategoryManagementPanelProps {
  isOpen: boolean;
  onClose: () => void;
  categories: string[];
  categoryCounts: Record<string, number>;
  totalCardCount: number;
  focusAddOnOpen?: boolean;
  onAddCategory: (rawName: string) => { ok: boolean; added?: string; error?: string };
  onRenameCategory: (
    oldName: string,
    newName: string
  ) => {
    ok: boolean;
    renamed?: string;
    conflictTarget?: string;
    updatedCount?: number;
    error?: string;
  };
  onMergeCategories: (
    sourceCategory: string,
    targetCategory: string
  ) => { ok: boolean; target?: string; movedCount?: number; error?: string };
  onDeleteCategory: (
    targetCategory: string
  ) => { ok: boolean; fallback?: string; movedCount?: number; error?: string };
  onResetCategories: () => void;
}

export const CategoryManagementPanel: React.FC<CategoryManagementPanelProps> = ({
  isOpen,
  onClose,
  categories,
  categoryCounts,
  totalCardCount,
  focusAddOnOpen = false,
  onAddCategory,
  onRenameCategory,
  onMergeCategories,
  onDeleteCategory,
  onResetCategories,
}) => {
  const { isEn } = useLocale();
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [renameConflictTarget, setRenameConflictTarget] = useState<string | null>(null);

  const [mergingSource, setMergingSource] = useState<string | null>(null);
  const [mergeTarget, setMergeTarget] = useState<string>('');

  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'error' | 'info';
    message: string;
  } | null>(null);

  const addInputRef = useRef<HTMLInputElement>(null);

  // Reset transient row states whenever panel opens/closes
  useEffect(() => {
    if (!isOpen) {
      setNewCategoryName('');
      setEditingCategory(null);
      setEditingValue('');
      setRenameConflictTarget(null);
      setMergingSource(null);
      setMergeTarget('');
      setConfirmDeleteCategory(null);
      setFeedback(null);
      return;
    }

    if (focusAddOnOpen) {
      const timer = window.setTimeout(() => {
        addInputRef.current?.focus({ preventScroll: true });
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, focusAddOnOpen]);

  // Close panel on Escape when no inline row action is active
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !editingCategory &&
        !mergingSource &&
        !confirmDeleteCategory
      ) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, editingCategory, mergingSource, confirmDeleteCategory, onClose]);

  if (!isOpen) return null;

  const clearRowModes = () => {
    setEditingCategory(null);
    setEditingValue('');
    setRenameConflictTarget(null);
    setMergingSource(null);
    setMergeTarget('');
    setConfirmDeleteCategory(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddCategory(newCategoryName);
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message: res.error || (isEn ? 'Unable to add category.' : '카테고리를 추가할 수 없습니다.'),
      });
      return;
    }
    setNewCategoryName('');
    setFeedback({
      type: 'info',
      message: isEn
        ? `Category '${res.added}' added.`
        : `'${res.added}' 카테고리가 추가되었습니다.`,
    });
  };

  const handleStartRename = (cat: string) => {
    clearRowModes();
    setFeedback(null);
    setEditingCategory(cat);
    setEditingValue(cat);
  };

  const handleSaveRename = (oldName: string) => {
    const trimmed = editingValue.trim();
    if (trimmed === oldName) {
      clearRowModes();
      return;
    }
    const res = onRenameCategory(oldName, trimmed);
    if (!res.ok) {
      setRenameConflictTarget(res.conflictTarget || null);
      setFeedback({
        type: 'error',
        message:
          res.error || (isEn ? 'Unable to rename category.' : '카테고리 이름을 변경할 수 없습니다.'),
      });
      return;
    }
    clearRowModes();
    const count = res.updatedCount ?? 0;
    setFeedback({
      type: 'info',
      message: isEn
        ? count > 0
          ? `Renamed '${oldName}' to '${res.renamed}' across ${count} card${count === 1 ? '' : 's'}.`
          : `Renamed '${oldName}' to '${res.renamed}'.`
        : count > 0
          ? `'${oldName}' 카테고리가 '${res.renamed}'(으)로 변경되어 명함 ${count}장에 반영되었습니다.`
          : `'${oldName}' 카테고리가 '${res.renamed}'(으)로 변경되었습니다.`,
    });
  };

  const handleStartMerge = (sourceCat: string) => {
    clearRowModes();
    setFeedback(null);
    const availableTargets = categories.filter((c) => c !== sourceCat);
    if (availableTargets.length === 0) return;
    setMergingSource(sourceCat);
    setMergeTarget(availableTargets[0]);
  };

  const handleExecuteMerge = (sourceCat: string, targetCat: string) => {
    const res = onMergeCategories(sourceCat, targetCat);
    if (!res.ok || !res.target) {
      setFeedback({
        type: 'error',
        message:
          res.error || (isEn ? 'Unable to merge categories.' : '카테고리를 병합할 수 없습니다.'),
      });
      return;
    }
    clearRowModes();
    const moved = res.movedCount ?? 0;
    setFeedback({
      type: 'info',
      message: isEn
        ? moved > 0
          ? `Merged ${moved} card${moved === 1 ? '' : 's'} from '${sourceCat}' into '${res.target}'.`
          : `Merged '${sourceCat}' into '${res.target}'.`
        : moved > 0
          ? `'${sourceCat}'의 명함 ${moved}장이 '${res.target}'(으)로 병합되었습니다.`
          : `'${sourceCat}' 카테고리가 '${res.target}'(으)로 통합되었습니다.`,
    });
  };

  const handleStartDelete = (cat: string) => {
    clearRowModes();
    setFeedback(null);
    setConfirmDeleteCategory(cat);
  };

  const handleExecuteDelete = (cat: string) => {
    const res = onDeleteCategory(cat);
    if (!res.ok) {
      setFeedback({
        type: 'error',
        message:
          res.error || (isEn ? 'Unable to delete category.' : '카테고리를 삭제할 수 없습니다.'),
      });
      return;
    }
    clearRowModes();
    const moved = res.movedCount ?? 0;
    setFeedback({
      type: 'info',
      message: isEn
        ? moved > 0
          ? `Deleted '${cat}' and moved ${moved} card${moved === 1 ? '' : 's'} to '${res.fallback}'.`
          : `Deleted category '${cat}'.`
        : moved > 0
          ? `'${cat}' 카테고리가 삭제되었으며, 명함 ${moved}장이 '${res.fallback}'(으)로 이동되었습니다.`
          : `'${cat}' 카테고리가 삭제되었습니다.`,
    });
  };

  const handleReset = () => {
    clearRowModes();
    onResetCategories();
    setFeedback({
      type: 'info',
      message: isEn ? 'Default categories restored.' : '기본 카테고리 구성이 복원되었습니다.',
    });
  };

  const canMergeOrDelete = categories.length > 1;

  const panelContent = (
    <div
      className="modal-layer fixed inset-0 z-50 flex justify-end bg-[var(--app-overlay)] backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={isEn ? 'Manage Categories' : '카테고리 관리 패널'}
        className="relative w-full max-w-md h-full bg-[var(--app-surface)] border-l border-[var(--app-border)] text-[var(--app-text)] shadow-[var(--app-shadow)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Panel Header */}
        <div className="px-6 pt-5 pb-4 border-b border-[var(--app-border)] flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <h3 className="text-base font-semibold text-[var(--app-text)] tracking-tight">
              {isEn ? 'Manage Categories' : '카테고리 관리'}
            </h3>
            <div className="flex items-center gap-1.5 text-xs text-[var(--app-text-muted)]">
              <span className="tabular-nums">
                {isEn ? `${categories.length} categories` : `${categories.length}개 분류`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {isEn ? `${totalCardCount} cards total` : `명함 총 ${totalCardCount}장`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] -mr-2 -mt-1 flex items-center justify-center rounded-full text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
            aria-label={isEn ? 'Close panel' : '패널 닫기'}
            title={isEn ? 'Close' : '닫기'}
          >
            <X className="w-4 h-4 stroke-[1.5]" />
          </button>
        </div>

        {/* Add New Category Bar */}
        <form
          onSubmit={handleAddSubmit}
          className="px-6 py-4 border-b border-[var(--app-border)] space-y-2.5 shrink-0"
        >
          <div className="flex items-center gap-2">
            <input
              ref={addInputRef}
              type="text"
              maxLength={20}
              value={newCategoryName}
              onChange={(e) => {
                setNewCategoryName(e.target.value);
                if (feedback?.type === 'error') setFeedback(null);
              }}
              placeholder={
                isEn ? 'New category (e.g. Design & Brand)' : '새 카테고리 추가 (예: 디자인·브랜딩)'
              }
              aria-label={isEn ? 'New category name' : '새 카테고리 이름'}
              className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] focus:border-[var(--app-accent)] focus:outline-none text-xs text-[var(--app-text)] placeholder:text-[var(--app-text-muted)]/70"
            />
            <button
              type="submit"
              disabled={!newCategoryName.trim()}
              className="h-10 px-4 rounded-xl bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-35 disabled:pointer-events-none text-[var(--app-accent-fg)] font-semibold text-xs whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer transition-all"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2]" />
              <span>{isEn ? 'Add' : '추가'}</span>
            </button>
          </div>

          {feedback && (
            <p
              role="status"
              className={`text-[11px] leading-relaxed ${
                feedback.type === 'error' ? 'text-amber-600 dark:text-amber-300' : 'text-[var(--app-text-muted)]'
              }`}
            >
              {feedback.message}
            </p>
          )}
        </form>

        {/* Section Guide Line */}
        <div className="px-6 py-2.5 border-b border-[var(--app-border)] flex items-center justify-between text-[11px] text-[var(--app-text-muted)] shrink-0">
          <span>{isEn ? 'Categories' : '분류 목록'}</span>
          <span>
            {isEn
              ? 'Renames & merges sync to cards immediately'
              : '이름 변경 및 병합 시 소속 명함에 즉시 반영'}
          </span>
        </div>

        {/* Category Hairline List (Zero Nested Card Borders) */}
        <div className="px-6 overflow-y-auto flex-1 divide-y divide-[var(--app-border)]">
          {categories.map((cat) => {
            const count = categoryCounts[cat] ?? 0;
            const isEditing = editingCategory === cat;
            const isMerging = mergingSource === cat;
            const isConfirmingDelete = confirmDeleteCategory === cat;
            const availableMergeTargets = categories.filter((c) => c !== cat);
            const targetCount = mergeTarget ? categoryCounts[mergeTarget] ?? 0 : 0;
            const deleteFallback = getDeleteFallbackCategory(cat, categories);

            return (
              <div key={cat} className="py-3.5">
                {isEditing ? (
                  /* ================= INLINE RENAME FLOW ================= */
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
                      <span>{isEn ? `Rename '${cat}'` : `'${cat}' 이름 변경`}</span>
                      <span className="tabular-nums">
                        {isEn
                          ? count > 0
                            ? `Updates ${count} card${count === 1 ? '' : 's'}`
                            : 'No cards assigned'
                          : count > 0
                            ? `소속 명함 ${count}장 동시 변경`
                            : '할당된 명함 없음'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={20}
                        autoFocus
                        value={editingValue}
                        onChange={(e) => {
                          setEditingValue(e.target.value);
                          if (renameConflictTarget) setRenameConflictTarget(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveRename(cat);
                          } else if (e.key === 'Escape') {
                            clearRowModes();
                          }
                        }}
                        aria-label={isEn ? `Enter new name for ${cat}` : `${cat} 새 이름 입력`}
                        className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] focus:border-[var(--app-accent)] focus:outline-none text-xs text-[var(--app-text)]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(cat)}
                        disabled={!editingValue.trim()}
                        className="h-10 px-3.5 rounded-xl bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-35 text-[var(--app-accent-fg)] font-semibold text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[2]" />
                        <span>{isEn ? 'Save' : '저장'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={clearRowModes}
                        className="h-10 px-3 rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] text-xs cursor-pointer shrink-0"
                      >
                        {isEn ? 'Cancel' : '취소'}
                      </button>
                    </div>

                    {renameConflictTarget && (
                      <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                        <span className="text-[var(--app-text-muted)]">
                          {isEn
                            ? `Merge into '${renameConflictTarget}' instead?`
                            : `'${renameConflictTarget}' 카테고리로 바로 통합할까요?`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleExecuteMerge(cat, renameConflictTarget)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--app-highlight)] hover:opacity-90 text-[var(--app-highlight-fg)] font-medium cursor-pointer shrink-0 inline-flex items-center gap-1"
                        >
                          <GitMerge className="w-3 h-3 stroke-[1.75]" />
                          <span>{isEn ? 'Merge' : '병합하기'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : isMerging ? (
                  /* ================= INLINE MERGE FLOW ================= */
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--app-text)] font-medium">
                        {isEn
                          ? `Select target to merge '${cat}' (${count})`
                          : `'${cat}' (${count}장) 병합 대상 선택`}
                      </span>
                      <span className="text-[var(--app-text-muted)] tabular-nums inline-flex items-center gap-1">
                        <span>{isEn ? `${count}` : `${count}장`}</span>
                        <ArrowRight className="w-3 h-3 stroke-[1.5]" />
                        <span>{isEn ? `Total ${count + targetCount}` : `총 ${count + targetCount}장`}</span>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={mergeTarget}
                        onChange={(e) => setMergeTarget(e.target.value)}
                        aria-label={isEn ? `Merge target for ${cat}` : `${cat} 병합 대상 카테고리`}
                        className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[var(--app-surface-subtle)] border border-[var(--app-border)] focus:border-[var(--app-accent)] focus:outline-none text-xs text-[var(--app-text)] cursor-pointer"
                      >
                        {availableMergeTargets.map((target) => (
                          <option
                            key={target}
                            value={target}
                            className="bg-[var(--app-surface)] text-[var(--app-text)]"
                          >
                            {target} ({isEn ? `${categoryCounts[target] ?? 0}` : `${categoryCounts[target] ?? 0}장`})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleExecuteMerge(cat, mergeTarget)}
                        disabled={!mergeTarget}
                        className="h-10 px-3.5 rounded-xl bg-[var(--app-accent)] hover:opacity-90 disabled:opacity-35 text-[var(--app-accent-fg)] font-semibold text-xs inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <GitMerge className="w-3.5 h-3.5 stroke-[1.75]" />
                        <span>{isEn ? 'Apply Merge' : '병합 적용'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={clearRowModes}
                        className="h-10 px-3 rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] text-xs cursor-pointer shrink-0"
                      >
                        {isEn ? 'Cancel' : '취소'}
                      </button>
                    </div>

                    <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                      {isEn
                        ? count > 0
                          ? `'${cat}' will be removed and its ${count} card${count === 1 ? '' : 's'} will move to '${mergeTarget}'.`
                          : `'${cat}' will be merged into '${mergeTarget}'.`
                        : count > 0
                          ? `'${cat}' 카테고리는 목록에서 통합 제거되며, 소속된 명함 ${count}장이 모두 '${mergeTarget}' 분류로 이동합니다.`
                          : `'${cat}' 카테고리가 '${mergeTarget}' 분류로 통합 제거됩니다.`}
                    </p>
                  </div>
                ) : isConfirmingDelete ? (
                  /* ================= INLINE DELETE CONFIRMATION ================= */
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] text-[var(--app-text)] leading-snug">
                      {isEn
                        ? count > 0
                          ? `Deleting moves ${count} card${count === 1 ? '' : 's'} to '${deleteFallback}'.`
                          : `Delete category '${cat}'?`
                        : count > 0
                          ? `삭제 시 명함 ${count}장이 '${deleteFallback}' 분류로 이동합니다.`
                          : `'${cat}' 카테고리를 삭제할까요?`}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExecuteDelete(cat)}
                        className="h-9 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer"
                      >
                        {isEn ? 'Delete' : '삭제'}
                      </button>
                      <button
                        type="button"
                        onClick={clearRowModes}
                        className="h-9 px-2.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] text-xs cursor-pointer"
                      >
                        {isEn ? 'Cancel' : '취소'}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ================= DEFAULT CATEGORY ROW ================= */
                  <div className="flex items-center justify-between gap-2 min-h-[36px]">
                    <div className="min-w-0 flex items-center gap-2 text-xs">
                      <span className="font-medium text-[var(--app-text)] truncate">{cat}</span>
                      <span className="text-[var(--app-text-muted)] opacity-50" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-[11px] text-[var(--app-text-muted)] font-mono tabular-nums shrink-0">
                        {isEn ? `${count}` : `${count}장`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartRename(cat)}
                        className="h-8 px-2.5 rounded-lg text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                        aria-label={isEn ? `Rename ${cat}` : `${cat} 이름 변경`}
                        title={isEn ? 'Rename' : '이름 변경'}
                      >
                        <Pencil className="w-3 h-3 stroke-[1.5]" />
                        <span>{isEn ? 'Rename' : '이름 변경'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canMergeOrDelete}
                        onClick={() => handleStartMerge(cat)}
                        className="h-8 px-2.5 rounded-lg text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center gap-1 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                        aria-label={isEn ? `Merge ${cat} into another category` : `${cat} 다른 카테고리로 병합`}
                        title={isEn ? 'Merge into another category' : '다른 카테고리로 병합'}
                      >
                        <GitMerge className="w-3 h-3 stroke-[1.5]" />
                        <span>{isEn ? 'Merge' : '병합'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!canMergeOrDelete}
                        onClick={() => handleStartDelete(cat)}
                        className="w-8 h-8 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-surface-subtle)] disabled:opacity-35 disabled:pointer-events-none flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
                        aria-label={isEn ? `Delete ${cat}` : `${cat} 삭제`}
                        title={isEn ? 'Delete' : '삭제'}
                      >
                        <Trash2 className="w-3.5 h-3.5 stroke-[1.5]" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Panel Footer */}
        <div className="px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] border-t border-[var(--app-border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--app-surface)]">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-3 py-2 -ml-2 rounded-xl text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-surface-subtle)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
          >
            <RotateCcw className="w-3.5 h-3.5 stroke-[1.5]" />
            <span>{isEn ? 'Restore Defaults' : '기본값 복원'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-xl bg-[var(--app-accent)] hover:opacity-90 text-[var(--app-accent-fg)] font-semibold text-xs cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--app-accent)]"
          >
            {isEn ? 'Done' : '완료'}
          </button>
        </div>
      </aside>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(panelContent, document.body) : panelContent;
};
