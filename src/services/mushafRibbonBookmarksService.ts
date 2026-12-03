import { StorageService } from './storageService';
import { scheduleAuxiliaryCloudSync } from './auxiliaryCloudSyncService';
import { recordSyncDeletion, recordSyncUpsert } from './syncTombstoneRegistry';
import { createSecureId } from './secureId';

export type DefaultMushafRibbonId = 'khatma' | 'hifz' | 'murajaah' | 'tadabbur';
export type MushafRibbonId = DefaultMushafRibbonId | string;

export interface MushafRibbonBookmark {
  id: MushafRibbonId;
  labelAr: string;
  colorHex: string;
  page: number | null;
  note?: string;
  isCustom?: boolean;
  updatedAtMs: number;
}

export const MUSHAF_RIBBONS_STORAGE_KEY = 'wird.quran.ribbons.v1';
export const MAX_CUSTOM_MUSHAF_RIBBONS = 20;

export const CUSTOM_RIBBON_COLOR_PALETTE: ReadonlyArray<{ hex: string; labelAr: string }> = [
  { hex: '#0F6A4B', labelAr: 'زمردي' },
  { hex: '#B8862D', labelAr: 'ذهبي' },
  { hex: '#9E2A3B', labelAr: 'عنابي' },
  { hex: '#1D4E89', labelAr: 'أزرق ملكي' },
  { hex: '#6B3FA0', labelAr: 'أرجواني' },
  { hex: '#0E7490', labelAr: 'فيروزي' },
  { hex: '#C2591A', labelAr: 'نحاسي' },
  { hex: '#3F6212', labelAr: 'زيتوني' },
  { hex: '#9D174D', labelAr: 'وردي داكن' },
  { hex: '#334155', labelAr: 'رمادي أردوازي' },
] as const;

export const DEFAULT_MUSHAF_RIBBONS: readonly MushafRibbonBookmark[] = [
  {
    id: 'khatma',
    labelAr: 'فاصل الختمة',
    colorHex: '#0F6A4B',
    page: null,
    isCustom: false,
    updatedAtMs: 0,
  },
  {
    id: 'hifz',
    labelAr: 'فاصل الحفظ',
    colorHex: '#B8862D',
    page: null,
    isCustom: false,
    updatedAtMs: 0,
  },
  {
    id: 'murajaah',
    labelAr: 'فاصل المراجعة',
    colorHex: '#9E2A3B',
    page: null,
    isCustom: false,
    updatedAtMs: 0,
  },
  {
    id: 'tadabbur',
    labelAr: 'فاصل التدبر',
    colorHex: '#1D4E89',
    page: null,
    isCustom: false,
    updatedAtMs: 0,
  },
] as const;

const DEFAULT_RIBBON_ID_SET = new Set<string>(DEFAULT_MUSHAF_RIBBONS.map((r) => r.id));

export function isDefaultMushafRibbonId(id: string): id is DefaultMushafRibbonId {
  return DEFAULT_RIBBON_ID_SET.has(id);
}

export function isValidCustomRibbonId(id: unknown): id is string {
  return typeof id === 'string' && /^custom-ribbon-[a-zA-Z0-9_-]{4,64}$/.test(id.trim());
}

export function sanitizeRibbonColorHex(colorHex: unknown, fallback = '#0F6A4B'): string {
  if (typeof colorHex !== 'string') return fallback;
  const trimmed = colorHex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

export function sanitizeRibbonLabel(label: unknown): string {
  if (typeof label !== 'string') return '';
  return label.trim().replace(/\s+/g, ' ').slice(0, 48);
}

export function sanitizeRibbonNote(note: unknown): string | undefined {
  if (typeof note !== 'string') return undefined;
  const trimmed = note.trim().replace(/\s+/g, ' ').slice(0, 160);
  return trimmed || undefined;
}

export function normalizeMushafRibbonsList(raw: unknown): MushafRibbonBookmark[] {
  const defaults = DEFAULT_MUSHAF_RIBBONS.map((r) => ({ ...r }));
  if (!Array.isArray(raw)) return defaults;

  const byId = new Map<string, Record<string, unknown>>();
  for (const item of raw) {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const candidate = item as Record<string, unknown>;
      if (typeof candidate.id === 'string' && candidate.id.trim()) {
        byId.set(candidate.id.trim(), candidate);
      }
    }
  }

  const normalizedDefaults: MushafRibbonBookmark[] = defaults.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return def;
    const rawPage = Number(saved.page);
    const validPage =
      saved.page !== null && Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 604
        ? rawPage
        : null;
    const updatedAtMs =
      typeof saved.updatedAtMs === 'number' && Number.isFinite(saved.updatedAtMs)
        ? Math.max(0, Math.trunc(saved.updatedAtMs))
        : 0;
    const customColor = sanitizeRibbonColorHex(saved.colorHex, def.colorHex);
    return {
      ...def,
      colorHex: customColor,
      page: validPage,
      note: sanitizeRibbonNote(saved.note),
      isCustom: false,
      updatedAtMs,
    };
  });

  const customRibbons: MushafRibbonBookmark[] = [];
  for (const [id, saved] of byId.entries()) {
    if (DEFAULT_RIBBON_ID_SET.has(id)) continue;
    if (!isValidCustomRibbonId(id)) continue;
    const labelAr = sanitizeRibbonLabel(saved.labelAr);
    if (labelAr.length < 1) continue;
    const rawPage = Number(saved.page);
    const validPage =
      saved.page !== null && Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 604
        ? rawPage
        : null;
    const updatedAtMs =
      typeof saved.updatedAtMs === 'number' && Number.isFinite(saved.updatedAtMs)
        ? Math.max(0, Math.trunc(saved.updatedAtMs))
        : 0;
    customRibbons.push({
      id,
      labelAr,
      colorHex: sanitizeRibbonColorHex(saved.colorHex, CUSTOM_RIBBON_COLOR_PALETTE[4].hex),
      page: validPage,
      note: sanitizeRibbonNote(saved.note),
      isCustom: true,
      updatedAtMs,
    });
  }

  customRibbons.sort((a, b) => a.updatedAtMs - b.updatedAtMs || a.id.localeCompare(b.id));
  return [...normalizedDefaults, ...customRibbons.slice(-MAX_CUSTOM_MUSHAF_RIBBONS)];
}

export function readMushafRibbons(): MushafRibbonBookmark[] {
  try {
    const raw = StorageService.getRawItem(MUSHAF_RIBBONS_STORAGE_KEY);
    if (!raw) return DEFAULT_MUSHAF_RIBBONS.map((r) => ({ ...r }));
    return normalizeMushafRibbonsList(JSON.parse(raw));
  } catch {
    return DEFAULT_MUSHAF_RIBBONS.map((r) => ({ ...r }));
  }
}

export function saveMushafRibbons(ribbons: MushafRibbonBookmark[]): MushafRibbonBookmark[] {
  const normalized = normalizeMushafRibbonsList(ribbons);
  try {
    StorageService.setRawItem(MUSHAF_RIBBONS_STORAGE_KEY, JSON.stringify(normalized));
    scheduleAuxiliaryCloudSync();
  } catch {
    // Graceful degradation when storage is restricted.
  }
  return normalized;
}

export function placeMushafRibbon(
  ribbonId: MushafRibbonId,
  page: number | null,
  note?: string
): MushafRibbonBookmark[] {
  const validPage =
    page !== null && Number.isInteger(page) && page >= 1 && page <= 604 ? page : null;
  const nowMs = Date.now();
  const isDefault = isDefaultMushafRibbonId(ribbonId);
  if (validPage === null && isDefault) {
    recordSyncDeletion('ribbons', ribbonId, nowMs);
  } else {
    recordSyncUpsert('ribbons', ribbonId, nowMs);
  }
  const current = readMushafRibbons();
  const next = current.map((item) =>
    item.id === ribbonId
      ? {
          ...item,
          page: validPage,
          note: note !== undefined ? sanitizeRibbonNote(note) : item.note,
          updatedAtMs: nowMs,
        }
      : item
  );
  return saveMushafRibbons(next);
}

export function createCustomMushafRibbon(params: {
  labelAr: string;
  colorHex: string;
  page?: number | null;
  note?: string;
}): { ribbons: MushafRibbonBookmark[]; created: MushafRibbonBookmark | null; errorAr?: string } {
  const labelAr = sanitizeRibbonLabel(params.labelAr);
  if (labelAr.length < 1) {
    return { ribbons: readMushafRibbons(), created: null, errorAr: 'يرجى إدخال اسم للفاصل الجديد.' };
  }
  const current = readMushafRibbons();
  const customCount = current.filter((item) => item.isCustom || !isDefaultMushafRibbonId(item.id)).length;
  if (customCount >= MAX_CUSTOM_MUSHAF_RIBBONS) {
    return {
      ribbons: current,
      created: null,
      errorAr: `الحد الأقصى للفواصل المخصصة هو ${MAX_CUSTOM_MUSHAF_RIBBONS} فاصلاً. احذف فاصلاً غير مستخدم أولاً.`,
    };
  }
  const validPage =
    params.page !== undefined &&
    params.page !== null &&
    Number.isInteger(params.page) &&
    params.page >= 1 &&
    params.page <= 604
      ? params.page
      : null;
  const nowMs = Date.now();
  const id = `custom-ribbon-${createSecureId().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`;
  const created: MushafRibbonBookmark = {
    id,
    labelAr,
    colorHex: sanitizeRibbonColorHex(params.colorHex, CUSTOM_RIBBON_COLOR_PALETTE[4].hex),
    page: validPage,
    note: sanitizeRibbonNote(params.note),
    isCustom: true,
    updatedAtMs: nowMs,
  };
  recordSyncUpsert('ribbons', id, nowMs);
  const ribbons = saveMushafRibbons([...current, created]);
  return { ribbons, created };
}

export function updateCustomMushafRibbon(
  ribbonId: MushafRibbonId,
  updates: { labelAr?: string; colorHex?: string; note?: string }
): MushafRibbonBookmark[] {
  const current = readMushafRibbons();
  const target = current.find((item) => item.id === ribbonId);
  if (!target) return current;
  const nowMs = Date.now();
  const isCustom = !isDefaultMushafRibbonId(ribbonId);
  const nextLabel =
    isCustom && updates.labelAr !== undefined
      ? sanitizeRibbonLabel(updates.labelAr) || target.labelAr
      : target.labelAr;
  const nextColor =
    updates.colorHex !== undefined
      ? sanitizeRibbonColorHex(updates.colorHex, target.colorHex)
      : target.colorHex;
  const nextNote = updates.note !== undefined ? sanitizeRibbonNote(updates.note) : target.note;

  recordSyncUpsert('ribbons', ribbonId, nowMs);
  const next = current.map((item) =>
    item.id === ribbonId
      ? {
          ...item,
          labelAr: nextLabel,
          colorHex: nextColor,
          note: nextNote,
          updatedAtMs: nowMs,
        }
      : item
  );
  return saveMushafRibbons(next);
}

export function deleteCustomMushafRibbon(ribbonId: MushafRibbonId): MushafRibbonBookmark[] {
  if (isDefaultMushafRibbonId(ribbonId)) {
    // Default ribbons cannot be deleted permanently; clear their page placement instead.
    return placeMushafRibbon(ribbonId, null);
  }
  const nowMs = Date.now();
  recordSyncDeletion('ribbons', ribbonId, nowMs);
  const current = readMushafRibbons();
  const next = current.filter((item) => item.id !== ribbonId);
  return saveMushafRibbons(next);
}

export function getRibbonsOnPage(
  ribbons: MushafRibbonBookmark[],
  page: number
): MushafRibbonBookmark[] {
  return ribbons.filter((r) => r.page === page);
}
