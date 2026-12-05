import React, { useEffect, useState } from 'react';
import { ChevronDown, ScrollText } from 'lucide-react';
import type { Ayah } from '../../types/quran';
import { getAsbabAlNuzul, type AsbabAlNuzulResult } from '../../services/asbabAlNuzulService';

const COLLAPSE_THRESHOLD_CHARS = 720;

function truncateAtWordBoundary(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const slice = text.slice(0, maxChars);
  const lastSpace = slice.lastIndexOf(' ');
  const cleanCut = lastSpace > maxChars * 0.65 ? slice.slice(0, lastSpace) : slice;
  return `${cleanCut.trim()}…`;
}

export const AsbabAlNuzulSection: React.FC<{ ayah: Ayah }> = ({ ayah }) => {
  const [data, setData] = useState<AsbabAlNuzulResult | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setData(null);
    setExpanded(false);

    getAsbabAlNuzul(ayah.surahNumber, ayah.numberInSurah, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
        }
      });

    return () => controller.abort();
  }, [ayah.surahNumber, ayah.numberInSurah]);

  if (!data?.available || !data.text) return null;

  const paragraphs = data.text
    .split(/\n{2,}|\n/)
    .map(line => line.trim())
    .filter(Boolean);
  const isLong = data.text.length > COLLAPSE_THRESHOLD_CHARS;
  const visibleText = !isLong || expanded ? null : truncateAtWordBoundary(data.text, COLLAPSE_THRESHOLD_CHARS);

  return (
    <section
      aria-label="سبب النزول"
      className="rounded-2xl border border-[var(--wird-border-gold)] bg-[var(--wird-accent)]/[0.05] dark:bg-[var(--wird-accent)]/[0.08] p-3.5 sm:p-4 space-y-2.5 text-right"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--wird-border)] pb-2">
        <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)]">
          <ScrollText className="w-4 h-4 shrink-0 text-[var(--wird-accent)]" />
          <span>سبب النزول</span>
        </div>
        {data.bookName && (
          <span className="text-[11px] font-medium text-[var(--wird-muted)]">
            {data.bookName}
            {data.author ? ` · ${data.author}` : ''}
          </span>
        )}
      </div>

      {visibleText ? (
        <p dir="rtl" lang="ar" className="text-sm leading-[2.05] text-[var(--wird-text)] whitespace-pre-wrap break-words">
          {visibleText}
        </p>
      ) : (
        <div dir="rtl" lang="ar" className="space-y-2 text-sm leading-[2.05] text-[var(--wird-text)]">
          {paragraphs.map((paragraph, index) => (
            <p key={index} className="whitespace-pre-wrap break-words">
              {paragraph}
            </p>
          ))}
        </div>
      )}

      {isLong && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(prev => !prev)}
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:bg-[var(--wird-surface-muted)] transition-colors"
        >
          <span>{expanded ? 'عرض مختصر لقصة النزول' : 'قراءة قصة النزول كاملة'}</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      )}
    </section>
  );
};
