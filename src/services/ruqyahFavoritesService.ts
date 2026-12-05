import { scheduleAuxiliaryCloudSync } from './auxiliaryCloudSyncService';
import { StorageService } from './storageService';
import { recordSyncDeletion, recordSyncUpsert } from './syncTombstoneRegistry';

export const RUQYAH_FAVORITES_STORAGE_KEY = 'wird.ruqyah.favorites.v1';
export const MAX_RUQYAH_FAVORITES = 200;

export function normalizeRuqyahFavoriteIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && trimmed.length <= 80) {
        seen.add(trimmed);
      }
    }
    if (seen.size >= MAX_RUQYAH_FAVORITES) break;
  }
  return Array.from(seen);
}

export function readRuqyahFavorites(): string[] {
  try {
    const raw = StorageService.getRawItem(RUQYAH_FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    return normalizeRuqyahFavoriteIds(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function toggleRuqyahFavorite(itemId: string): { favorites: string[]; added: boolean } {
  const trimmed = itemId.trim();
  const current = readRuqyahFavorites();
  if (!trimmed || trimmed.length > 80) {
    return { favorites: current, added: false };
  }

  const exists = current.includes(trimmed);
  let next: string[];
  if (exists) {
    next = current.filter((id) => id !== trimmed);
    recordSyncDeletion('ruqyahFavorites', trimmed);
  } else {
    next = [trimmed, ...current].slice(0, MAX_RUQYAH_FAVORITES);
    recordSyncUpsert('ruqyahFavorites', trimmed);
  }

  StorageService.setRawItem(RUQYAH_FAVORITES_STORAGE_KEY, JSON.stringify(next));
  scheduleAuxiliaryCloudSync();
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('wird:ruqyah-favorites-changed', { detail: { favorites: next } })
    );
  }
  return { favorites: next, added: !exists };
}
