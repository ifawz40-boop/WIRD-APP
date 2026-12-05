import React, { useEffect, useState } from 'react';
import {
  Check,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  WIRD_DESIGNS,
  getActiveVariantSummary,
  type WirdAppearanceMode,
  type WirdCornerStyle,
  type WirdDesignId,
  type WirdLayoutDensity,
  type WirdPaperTone,
  type WirdQuranFontFamily,
  type WirdThemePreferences,
  type WirdVariantPalette,
} from '../../services/themePreferences';
import {
  APP_ZOOM_MAX_PERCENT,
  APP_ZOOM_MIN_PERCENT,
  APP_ZOOM_PRESETS,
  loadAppZoomPercent,
  resetAppZoomPercent,
  saveAppZoomPercent,
  subscribeAppZoom,
} from '../../services/appZoomPreferences';
import { WirdButton } from './WirdPrimitives';

export interface AppearanceSelectorPanelProps {
  mode: WirdAppearanceMode;
  onSetMode: (mode: WirdAppearanceMode) => void;
  preferences: WirdThemePreferences;
  onUpdatePreferences: (
    partial: Partial<Omit<WirdThemePreferences, 'schemaVersion'>>
  ) => void;
  onReset: () => void;
  onOpenShowcase?: () => void;
  /** 'sheet' = visual quick-picker drawer; 'settings' = clean dropdown-based secondary settings layout. */
  layout?: 'sheet' | 'settings';
  /** Hide the Light/Dark axis when the parent view renders a unified Light/Dark control. */
  hideModeAxis?: boolean;
  /** Hide the design system showcase button (e.g. inside the streamlined Settings view). */
  hideShowcaseAction?: boolean;
}

const VariantPreviewThumbnail: React.FC<{
  palette: WirdVariantPalette;
  designCode: 'A' | 'B';
  alt: string;
}> = ({ palette, designCode, alt }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="relative w-full h-24 overflow-hidden rounded-xl border border-black/10 dark:border-white/15"
      style={{ backgroundColor: palette.bg }}
    >
      {!imgFailed ? (
        <img
          src={palette.previewImage}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top select-none"
        />
      ) : (
        <div
          className="w-full h-full p-2.5 flex gap-2"
          style={{ backgroundColor: palette.bg }}
          aria-hidden="true"
        >
          <div
            className="w-10 rounded-lg border border-black/10 flex flex-col gap-1.5 p-1.5"
            style={{ backgroundColor: palette.surfaceMuted }}
          >
            <span className="h-2.5 rounded-sm" style={{ backgroundColor: palette.primary }} />
            <span className="h-1.5 rounded-sm opacity-45" style={{ backgroundColor: palette.ink }} />
            <span className="h-1.5 rounded-sm opacity-30" style={{ backgroundColor: palette.ink }} />
          </div>
          <div className="flex-1 flex flex-col gap-1.5">
            <div
              className="h-7 rounded-lg px-2 flex items-center justify-between"
              style={{ backgroundColor: palette.primary }}
            >
              <span className="w-10 h-1.5 rounded-full" style={{ backgroundColor: palette.accent }} />
              <span className="w-4 h-4 rounded-full bg-white/20" />
            </div>
            <div className="flex-1 grid grid-cols-2 gap-1.5">
              <div
                className="rounded-lg border border-black/10 p-1.5"
                style={{ backgroundColor: palette.surface }}
              >
                <span className="block w-8 h-1.5 rounded-full opacity-70" style={{ backgroundColor: palette.ink }} />
              </div>
              <div
                className="rounded-lg border border-black/10 p-1.5"
                style={{ backgroundColor: palette.surface }}
              >
                <span className="block w-6 h-1.5 rounded-full" style={{ backgroundColor: palette.accent }} />
              </div>
            </div>
          </div>
        </div>
      )}

      <div
        className="absolute bottom-2 inset-inline-end-2 flex items-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-bold shadow-xs backdrop-blur-md border border-white/20"
        style={{
          backgroundColor: `${palette.primary}e6`,
          color: '#F6F0E3',
        }}
      >
        <span>{designCode === 'A' ? 'التصميم A' : 'التصميم B'}</span>
      </div>
    </div>
  );
};

export const AppearanceSelectorPanel: React.FC<AppearanceSelectorPanelProps> = ({
  mode,
  onSetMode,
  preferences,
  onUpdatePreferences,
  onReset,
  onOpenShowcase,
  layout = 'sheet',
  hideModeAxis = false,
  hideShowcaseAction = false,
}) => {
  const activeSummary = getActiveVariantSummary(preferences.design, mode);
  const isSettingsLayout = layout === 'settings';
  const [appZoomPercent, setAppZoomPercent] = useState<number>(() => loadAppZoomPercent());

  useEffect(() => subscribeAppZoom(setAppZoomPercent), []);

  const handleSetAppZoom = (nextPercent: number) => {
    setAppZoomPercent(saveAppZoomPercent(nextPercent));
  };

  const handleSelectDesign = (design: WirdDesignId) => {
    // Changing design NEVER resets the current Light/Dark appearance mode.
    onUpdatePreferences({ design, preset: design });
  };

  const zoomOptions = APP_ZOOM_PRESETS.includes(appZoomPercent)
    ? APP_ZOOM_PRESETS
    : [...APP_ZOOM_PRESETS, appZoomPercent].sort((a, b) => a - b);

  // Streamlined dropdown layout for the Settings secondary tab
  if (isSettingsLayout) {
    return (
      <div className="space-y-4" data-appearance-selector="settings">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Design System Select */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">الهوية والتصميم البصري</span>
            <div className="flex items-center gap-2">
              <select
                aria-label="اختيار التصميم البصري"
                value={preferences.design}
                onChange={(e) => handleSelectDesign(e.target.value as WirdDesignId)}
                className="flex-1 min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
              >
                {WIRD_DESIGNS.map((design) => {
                  const palette = mode === 'dark' ? design.night : design.day;
                  return (
                    <option key={design.id} value={design.id}>
                      {design.nameAr} — {palette.labelAr}
                    </option>
                  );
                })}
              </select>
              <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                {[activeSummary.palette.bg, activeSummary.palette.primary, activeSummary.palette.accent].map(
                  (hex, idx) => (
                    <span
                      key={idx}
                      className="w-4 h-4 rounded border border-black/15 dark:border-white/20"
                      style={{ backgroundColor: hex }}
                    />
                  )
                )}
              </div>
            </div>
          </label>

          {/* Reading Paper Tone Select */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">خامة ورق القراءة (الوضع النهاري)</span>
            <select
              aria-label="خامة ورق القراءة"
              value={preferences.paperTone || 'default'}
              onChange={(e) => onUpdatePreferences({ paperTone: e.target.value as WirdPaperTone })}
              className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
            >
              <option value="default">القياسي</option>
              <option value="madinah-cream">ورق المدينة الكريمي</option>
              <option value="sepia-warm">سيبيا دافئ</option>
            </select>
          </label>

          {/* Quranic Font Select */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">خط الآيات القرآنية (محلي أوفلاين)</span>
            <select
              aria-label="نوع الخط القرآني"
              value={preferences.quranFont || 'amiri-quran'}
              onChange={(e) => onUpdatePreferences({ quranFont: e.target.value as WirdQuranFontFamily })}
              className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
            >
              <option value="amiri-quran">أميري قرآني</option>
              <option value="scheherazade">شهرزاد الفسيح</option>
            </select>
          </label>

          {/* Layout Density Select */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">كثافة المساحات</span>
            <select
              aria-label="كثافة المساحات"
              value={preferences.density}
              onChange={(e) => onUpdatePreferences({ density: e.target.value as WirdLayoutDensity })}
              className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
            >
              <option value="comfortable">مريح وهادئ (مساحات تنفس أوسع)</option>
              <option value="compact">مدمج ومنظم (تمرير أقل)</option>
            </select>
          </label>

          {/* Corner Geometry Select */}
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">هندسة الحواف</span>
            <select
              aria-label="هندسة الحواف"
              value={preferences.corners}
              onChange={(e) => onUpdatePreferences({ corners: e.target.value as WirdCornerStyle })}
              className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
            >
              <option value="refined">متزن دقيق</option>
              <option value="soft">ناعم مستدير</option>
            </select>
          </label>

          {/* App-Wide Page Zoom (Compact select + +/- controls) */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-[var(--wird-text)]">حجم صفحات التطبيق</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleSetAppZoom(appZoomPercent - 10)}
                disabled={appZoomPercent <= APP_ZOOM_MIN_PERCENT}
                aria-label="تصغير صفحات التطبيق"
                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] hover:border-[var(--wird-accent)] disabled:opacity-40"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <select
                aria-label="نسبة تكبير صفحات التطبيق"
                value={appZoomPercent}
                onChange={(e) => handleSetAppZoom(Number(e.target.value))}
                className="flex-1 min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-mono font-bold tabular-nums text-[var(--wird-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wird-ring)]"
              >
                {zoomOptions.map((preset) => (
                  <option key={preset} value={preset}>
                    {preset}%
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleSetAppZoom(appZoomPercent + 10)}
                disabled={appZoomPercent >= APP_ZOOM_MAX_PERCENT}
                aria-label="تكبير صفحات التطبيق"
                className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] text-[var(--wird-text)] hover:border-[var(--wird-accent)] disabled:opacity-40"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer Reset */}
        <div className="pt-3 border-t border-[var(--wird-border)] flex flex-wrap items-center justify-between gap-2.5">
          <WirdButton
            variant="secondary"
            size="sm"
            onClick={() => {
              setAppZoomPercent(resetAppZoomPercent());
              onReset();
            }}
            data-reset-appearance
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة المظهر الافتراضي</span>
          </WirdButton>
          {onOpenShowcase && !hideShowcaseAction && (
            <WirdButton variant="ghost" size="sm" onClick={onOpenShowcase}>
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>دليل الألوان والهوية</span>
            </WirdButton>
          )}
        </div>
      </div>
    );
  }

  // Sheet layout (Quick Header Theme Customizer Drawer)
  return (
    <div className="space-y-4" data-appearance-selector="sheet">
      {/* Active Combination Summary */}
      <div className="p-3 rounded-[var(--wird-radius-card)] bg-[var(--wird-surface-muted)] border border-[var(--wird-border-gold)] flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-bold text-[var(--wird-accent)]">المظهر النشط</div>
          <div
            className="text-xs sm:text-sm font-bold text-[var(--wird-text)] truncate"
            data-active-variant-label
          >
            {activeSummary.combinedLabelAr}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
          {[
            activeSummary.palette.bg,
            activeSummary.palette.surface,
            activeSummary.palette.primary,
            activeSummary.palette.accent,
          ].map((hex, index) => (
            <span
              key={`active-swatch-${index}`}
              className="w-4 h-4 rounded border border-black/15 dark:border-white/20"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Independent Appearance Mode (Light vs Dark) */}
      {!hideModeAxis && (
        <section className="space-y-2" aria-label="وضع الإضاءة">
          <h3 className="text-xs font-bold text-[var(--wird-text)]">وضع الإضاءة</h3>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'light' as WirdAppearanceMode,
                  label: 'نهاري',
                  sublabel: activeSummary.design.day.labelAr,
                  icon: Sun,
                },
                {
                  id: 'dark' as WirdAppearanceMode,
                  label: 'ليلي',
                  sublabel: activeSummary.design.night.labelAr,
                  icon: Moon,
                },
              ] as const
            ).map((option) => {
              const Icon = option.icon;
              const isSelected = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onSetMode(option.id)}
                  aria-pressed={isSelected}
                  data-appearance-mode-option={option.id}
                  className={`min-h-12 p-2.5 rounded-[var(--wird-radius-control)] border text-right flex items-center justify-between gap-2 transition-colors wird-focus-ring ${
                    isSelected
                      ? 'border-[var(--wird-accent)] bg-[var(--wird-primary)] text-[var(--wird-primary-ink)] shadow-xs'
                      : 'border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] hover:border-[var(--wird-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{option.label}</div>
                      <div className={`text-[10px] truncate ${isSelected ? 'opacity-85' : 'text-[var(--wird-muted)]'}`}>
                        {option.sublabel}
                      </div>
                    </div>
                  </div>
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[var(--wird-accent)]" />}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Design System Choice (Design A vs Design B) */}
      <section className="space-y-2.5" aria-label="اختيار التصميم">
        <h3 className="text-xs font-bold text-[var(--wird-text)]">الهوية والتصميم البصري</h3>
        <div className="space-y-2.5">
          {WIRD_DESIGNS.map((design) => {
            const isSelected = preferences.design === design.id;
            const activePalette = mode === 'dark' ? design.night : design.day;

            return (
              <button
                key={design.id}
                type="button"
                onClick={() => handleSelectDesign(design.id)}
                aria-pressed={isSelected}
                data-design-option={design.id}
                className={`w-full text-right p-3 rounded-[var(--wird-radius-card)] border transition-all wird-focus-ring space-y-2.5 ${
                  isSelected
                    ? 'border-[var(--wird-accent)] bg-[var(--wird-surface-muted)] ring-1 ring-[var(--wird-border-gold)]'
                    : 'border-[var(--wird-border)] bg-[var(--wird-surface)] hover:border-[var(--wird-border-strong)]'
                }`}
              >
                <VariantPreviewThumbnail
                  palette={activePalette}
                  designCode={design.code}
                  alt={`معاينة ${design.nameAr} — ${activePalette.labelAr}`}
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--wird-text)]">{design.nameAr}</div>
                    <p className="text-[11px] text-[var(--wird-muted)] truncate">{activePalette.labelAr}</p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[var(--wird-primary)] text-[var(--wird-primary-ink)]'
                        : 'border border-[var(--wird-border-strong)] bg-transparent'
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Compact Dropdowns for Paper Tone & Quran Font */}
      <div className="grid grid-cols-1 gap-3 pt-1">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--wird-text)]">خامة ورق القراءة</span>
          <select
            aria-label="خامة ورق القراءة"
            value={preferences.paperTone || 'default'}
            onChange={(e) => onUpdatePreferences({ paperTone: e.target.value as WirdPaperTone })}
            className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
          >
            <option value="default">القياسي</option>
            <option value="madinah-cream">ورق المدينة</option>
            <option value="sepia-warm">سيبيا دافئ</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-bold text-[var(--wird-text)]">خط الآيات القرآنية</span>
          <select
            aria-label="نوع الخط القرآني"
            value={preferences.quranFont || 'amiri-quran'}
            onChange={(e) => onUpdatePreferences({ quranFont: e.target.value as WirdQuranFontFamily })}
            className="w-full min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-semibold text-[var(--wird-text)]"
          >
            <option value="amiri-quran">أميري قرآني</option>
            <option value="scheherazade">شهرزاد الفسيح</option>
          </select>
        </label>
      </div>

      {/* App-Wide Page Zoom */}
      <section className="space-y-2 pt-3 border-t border-[var(--wird-border)]" aria-label="حجم صفحات التطبيق">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold text-[var(--wird-text)]">حجم صفحات التطبيق</h3>
          <button
            type="button"
            onClick={() => setAppZoomPercent(resetAppZoomPercent())}
            title="إعادة الحجم إلى 100%"
            className="text-xs font-mono font-bold tabular-nums text-[var(--wird-primary)] dark:text-[var(--wird-accent)] hover:underline"
          >
            {appZoomPercent}%
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleSetAppZoom(appZoomPercent - 10)}
            disabled={appZoomPercent <= APP_ZOOM_MIN_PERCENT}
            aria-label="تصغير صفحات التطبيق"
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] disabled:opacity-40"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <select
            aria-label="نسبة تكبير صفحات التطبيق"
            value={appZoomPercent}
            onChange={(e) => handleSetAppZoom(Number(e.target.value))}
            className="flex-1 min-h-11 rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface-muted)] px-3 text-xs font-mono font-bold tabular-nums text-[var(--wird-text)]"
          >
            {zoomOptions.map((preset) => (
              <option key={preset} value={preset}>
                {preset}%
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => handleSetAppZoom(appZoomPercent + 10)}
            disabled={appZoomPercent >= APP_ZOOM_MAX_PERCENT}
            aria-label="تكبير صفحات التطبيق"
            className="min-h-11 min-w-11 inline-flex items-center justify-center rounded-xl border border-[var(--wird-border)] bg-[var(--wird-surface)] text-[var(--wird-text)] disabled:opacity-40"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Footer Actions */}
      <section className="pt-3 border-t border-[var(--wird-border)] flex flex-wrap items-center justify-between gap-2">
        <WirdButton
          variant="secondary"
          size="sm"
          onClick={() => {
            setAppZoomPercent(resetAppZoomPercent());
            onReset();
          }}
          data-reset-appearance
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>استعادة الافتراضي</span>
        </WirdButton>
        {onOpenShowcase && !hideShowcaseAction && (
          <WirdButton variant="ghost" size="sm" onClick={onOpenShowcase}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>دليل الألوان</span>
          </WirdButton>
        )}
      </section>
    </div>
  );
};
