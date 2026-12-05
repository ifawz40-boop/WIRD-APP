import React, { useEffect, useRef, useState } from 'react';
import { BookMarked, ChevronDown, Loader2, RotateCw, ShieldCheck, Sparkles } from 'lucide-react';
import type { Ayah } from '../../types/quran';
import {
  getRelatedSahihHadiths,
  MAX_RELATED_HADITHS_PER_AYAH,
  type RelatedHadith
} from '../../services/hadithReferencesService';
import { findVerifiedThematicHadiths } from '../../data/verifiedThematicHadiths';
import {
  sanitizeHadithHtmlToPlainText,
  splitHadithSanadAndMatn
} from '../../utils/hadithSanitizer';
import { HadithMatn } from './HadithMatn';

const getHadithIdentity = (item: RelatedHadith) =>
  item.referenceUrn
    ? `${item.collection}:reference:${item.referenceUrn}`
    : `${item.collection}:${item.bookNumber ?? ''}:${item.chapterId ?? ''}:${item.hadithNumber}:${item.urn ?? ''}`;

const mergeUniqueHadiths = (current: RelatedHadith[], incoming: RelatedHadith[]) => {
  const seen = new Set(current.map(getHadithIdentity));
  const additions = incoming.filter(item => {
    const identity = getHadithIdentity(item);
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
  return [...current, ...additions];
};

function getPrimaryGradeBadge(item: RelatedHadith): { label: string; tone: 'strong' | 'hasan' } {
  const explicitGrade = item.grades[0]?.grade?.trim();
  if (explicitGrade) {
    const isHasanOnly = /حسن|hasan/i.test(explicitGrade) && !/متفق|صحيح|sahih/i.test(explicitGrade);
    return { label: explicitGrade, tone: isHasanOnly ? 'hasan' : 'strong' };
  }
  if (item.collection === 'muttafaq') return { label: 'متفق عليه', tone: 'strong' };
  if (item.collection === 'bukhari' || item.collection === 'muslim') return { label: 'صحيح', tone: 'strong' };
  return { label: 'موثق', tone: 'strong' };
}

export const RelatedHadithPanel: React.FC<{ ayah: Ayah }> = ({ ayah }) => {
  const [expanded, setExpanded] = useState(false);
  const [items, setItems] = useState<RelatedHadith[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const lastVerseKey = useRef(`${ayah.surahNumber}:${ayah.numberInSurah}`);

  useEffect(() => {
    const verseKey = `${ayah.surahNumber}:${ayah.numberInSurah}`;
    const requestPage = lastVerseKey.current === verseKey ? page : 1;
    if (lastVerseKey.current !== verseKey) {
      lastVerseKey.current = verseKey;
      setPage(1);
      setItems([]);
      setHasMore(false);
    }
    if (!expanded) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    getRelatedSahihHadiths(ayah.surahNumber, ayah.numberInSurah, requestPage, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setItems(current => {
            if (requestPage === 1) {
              return mergeUniqueHadiths([], result.hadiths).slice(0, MAX_RELATED_HADITHS_PER_AYAH);
            }
            return mergeUniqueHadiths(current, result.hadiths);
          });
          setHasMore(result.hasMore);
        }
      })
      .catch(reason => {
        if (!controller.signal.aborted) {
          if (requestPage === 1) {
            const offlineFallback = findVerifiedThematicHadiths(ayah.surahNumber, ayah.numberInSurah, ayah.text, 4);
            if (offlineFallback.length > 0) {
              setItems(offlineFallback);
              setHasMore(false);
              setError('');
              return;
            }
          }
          setError(reason instanceof Error ? reason.message : 'تعذر تحميل الأحاديث.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [ayah.surahNumber, ayah.numberInSurah, ayah.text, expanded, page, retry]);

  return (
    <section className="mt-4 border-t border-[var(--wird-border)] pt-3">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(value => !value)}
        className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl px-2.5 text-right text-sm font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:bg-[var(--wird-surface-muted)] transition-colors"
      >
        <span className="flex items-center gap-2">
          <BookMarked className="h-4 w-4 shrink-0 text-[var(--wird-accent)]" />
          <span>أحاديث موثقة مرتبطة بالآية</span>
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
      </button>

      {expanded && (
        <div className="mt-3 space-y-3.5">
          {loading && (
            <p role="status" className="flex items-center gap-2 px-1 text-xs text-[var(--wird-muted)]">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--wird-primary)] dark:text-[var(--wird-accent)]" />
              جارٍ البحث في المراجع الحديثية الموثقة…
            </p>
          )}

          {!loading && error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300/60 bg-rose-50/70 px-3 py-2.5 text-xs text-rose-700 dark:border-rose-700/60 dark:bg-rose-950/30 dark:text-rose-300">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setRetry(value => value + 1)}
                className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-rose-300 dark:border-rose-700 px-3 font-semibold"
              >
                <RotateCw className="h-4 w-4" />
                إعادة المحاولة
              </button>
            </div>
          )}

          {!loading && !error && items.length === 0 && !hasMore && (
            <p role="status" className="rounded-xl bg-[var(--wird-surface-muted)] px-3 py-2.5 text-xs text-[var(--wird-muted)]">
              لا توجد في هذه الصفحة أحاديث موثقة مرتبطة بهذه الآية.
            </p>
          )}

          {!loading && !error && items.length === 0 && hasMore && (
            <p role="status" className="rounded-xl bg-[var(--wird-surface-muted)] px-3 py-2.5 text-xs text-[var(--wird-muted)]">
              لا توجد في هذه الصفحة أحاديث مطابقة؛ توجد مراجع أخرى متاحة.
            </p>
          )}

          {!loading && items.length > 0 && (
            <p className="px-1 text-[11px] leading-5 text-[var(--wird-muted)]">
              مختارات موثقة ({items.length}) مرتبطة بالآية أو معناها من كتب السنة المعتمدة مع بيان درجة كل حديث.
            </p>
          )}

          {!loading && items.map(item => {
            const cleanBody = sanitizeHadithHtmlToPlainText(item.body);
            const cleanIntro = item.intro ? sanitizeHadithHtmlToPlainText(item.intro) : undefined;
            const cleanMatn = item.matn ? sanitizeHadithHtmlToPlainText(item.matn) : undefined;
            const parts = splitHadithSanadAndMatn(cleanBody, cleanIntro, cleanMatn);
            const gradeBadge = getPrimaryGradeBadge(item);
            const isThematic = item.matchType === 'thematic_meaning';

            return (
              <article
                key={getHadithIdentity(item)}
                className="rounded-2xl border border-[var(--wird-border)] bg-[var(--wird-surface)] p-4 shadow-xs sm:p-5"
              >
                {/* Scannable Header: Source + Grade + Relevance */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs sm:text-sm font-bold text-[var(--wird-text)]">
                      {item.name} · رقم الحديث {item.hadithNumber}
                    </h3>
                    {(item.chapterTitle || item.bookNumber || item.chapterNumber) && (
                      <p className="mt-0.5 text-[11px] leading-5 text-[var(--wird-muted)]">
                        {item.chapterTitle ? `الباب: ${item.chapterTitle}` : ''}
                        {item.chapterNumber ? ` · رقم الباب: ${item.chapterNumber}` : ''}
                        {item.bookNumber ? ` · رقم الكتاب: ${item.bookNumber}` : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold border ${
                        gradeBadge.tone === 'hasan'
                          ? 'bg-[var(--wird-accent)]/12 text-[var(--wird-primary)] dark:text-[var(--wird-accent)] border-[var(--wird-accent)]/40'
                          : 'bg-[var(--wird-primary)]/10 text-[var(--wird-primary)] dark:bg-[var(--wird-accent)]/15 dark:text-[var(--wird-accent)] border-[var(--wird-primary)]/25 dark:border-[var(--wird-accent)]/35'
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>{gradeBadge.label}</span>
                    </span>

                    {item.matchType && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--wird-muted)]">
                        {isThematic && <Sparkles className="h-3 w-3 shrink-0 text-[var(--wird-accent)]" />}
                        <span>{isThematic ? 'مرتبط بالمعنى' : 'مرتبط بالآية'}</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Narrator / Sanad Intro quietly separated above the Matn */}
                {parts.intro && (
                  <p dir="rtl" lang="ar" className="mt-3 mb-1.5 text-xs leading-6 text-[var(--wird-muted)]">
                    {parts.intro}
                  </p>
                )}

                {/* Highlighted Prophetic Matn Block: visually distinct & unmistakable */}
                <div
                  className={`${parts.intro ? 'mt-1.5' : 'mt-3.5'} mb-3.5 rounded-xl border border-[var(--wird-accent)]/30 border-r-4 border-r-[var(--wird-accent)] bg-[var(--wird-accent)]/[0.06] dark:bg-[var(--wird-accent)]/[0.09] px-4 py-3.5 sm:px-5 sm:py-4`}
                >
                  <p
                    dir="rtl"
                    lang="ar"
                    className="hadith-matn font-quran text-[1.0625rem] sm:text-[1.15rem] leading-[2.15] font-medium whitespace-pre-wrap break-words text-[var(--wird-text)]"
                  >
                    <HadithMatn text={parts.matn} />
                  </p>
                </div>

                {/* Compact Scholarly Grading & Attribution Footer */}
                <div className="rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)]/75 px-3.5 py-2.5 text-[11px] leading-6 text-[var(--wird-muted)]">
                  <div>
                    {item.authenticityBasis === 'explicit_grade' ? (
                      <>
                        <span className="font-bold text-[var(--wird-text)]">أحكام المحدثين في المصدر: </span>
                        {item.grades.map(grade => `${grade.grade} — ${grade.graded_by}`).join('؛ ')}
                      </>
                    ) : (
                      <>
                        <span className="font-bold text-[var(--wird-text)]">أساس الإدراج: </span>
                        الحديث من صحيح {item.collection === 'bukhari' ? 'البخاري' : 'مسلم'}؛ ولم يورد المصدر حكمًا فرديًا إضافيًا لهذا الحديث.
                      </>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--wird-muted)]">
                    <span>المصدر: {item.sourceLabel || 'Quran Foundation'}</span>
                    {item.referenceUrn ? <span>· معرّف إحالة المصدر: {item.referenceUrn}</span> : null}
                    {item.urn ? <span>· معرّف نص الحديث: {item.urn}</span> : null}
                    <span>· الآية {ayah.surahNumber}:{ayah.numberInSurah}</span>
                  </div>
                </div>
              </article>
            );
          })}

          {hasMore && !loading && !error && (
            <button
              type="button"
              disabled={page >= 100}
              onClick={() => setPage(value => Math.min(100, value + 1))}
              className="min-h-11 w-full rounded-xl border border-[var(--wird-border-strong)] dark:border-[var(--wird-border)] px-3 text-xs font-bold text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:bg-[var(--wird-primary)] hover:text-[var(--wird-primary-ink)] disabled:opacity-50 dark:hover:bg-[var(--wird-primary-hover)] dark:hover:text-white transition-colors"
            >
              {page >= 100 ? 'اكتمل حد الصفحات' : 'تحميل مراجع إضافية'}
            </button>
          )}
        </div>
      )}
    </section>
  );
};
