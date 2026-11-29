/**
 * Pure helper utilities for mutually exclusive compact toolbar dropdown menus
 * across WIRD views (Mushaf, Library, Ruqyah, Adhkar, Tests, Revision, Progress, Seerah, Advisor).
 */

export function toggleExclusiveToolbarMenu<T extends string>(
  current: T | null,
  target: T
): T | null {
  return current === target ? null : target;
}

export function formatCompactDisplaySummary(uiScale: number, fontSize: number): string {
  return `${uiScale}% · ${fontSize}px`;
}

export function formatCompactCompletionText(completed: number, total: number): {
  percent: number;
  ratioText: string;
} {
  const safeTotal = Math.max(0, total);
  const safeCompleted = Math.max(0, Math.min(completed, safeTotal));
  const percent = safeTotal > 0 ? Math.round((safeCompleted / safeTotal) * 100) : 0;
  return {
    percent,
    ratioText: `${safeCompleted}/${safeTotal}`,
  };
}
