import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  EyeOff,
  Image as ImageIcon,
  Link2,
} from 'lucide-react';
import type { HomeHeroSlideDTO, Product } from '../../types/admin';
import { resolveSlidePreviewDisplay } from '../../utils/homeSlides';
import { toPersianDigits } from '../../utils/formatters';

interface HeroSlidePreviewProps {
  slides: HomeHeroSlideDTO[];
  selectedSlideId: string | null;
  onSelectSlide: (slideId: string) => void;
  productsById: Map<string, Product>;
  onEditSlide?: (slide: HomeHeroSlideDTO) => void;
}

export function HeroSlidePreview({
  slides,
  selectedSlideId,
  onSelectSlide,
  productsById,
  onEditSlide,
}: HeroSlidePreviewProps) {
  if (slides.length === 0) return null;

  const selectedIndex = Math.max(
    0,
    slides.findIndex((s) => s.id === selectedSlideId)
  );
  const current = slides[selectedIndex] ?? slides[0];
  const resolved = resolveSlidePreviewDisplay(current, productsById);

  const handlePrev = () => {
    const prevIdx = (selectedIndex - 1 + slides.length) % slides.length;
    onSelectSlide(slides[prevIdx].id);
  };

  const handleNext = () => {
    const nextIdx = (selectedIndex + 1) % slides.length;
    onSelectSlide(slides[nextIdx].id);
  };

  return (
    <section
      aria-label="پیش‌نمایش زنده اسلایدر صفحه اصلی"
      className="rounded-xl border border-black/[0.08] bg-white shadow-[0_1px_2px_rgba(17,19,21,0.03)] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-black/[0.08] bg-[#f6f6f7]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-xs font-semibold text-[#111315]">
            پیش‌نمایش زنده بنر صفحه اصلی فروشگاه
          </span>
          <span className="text-[11px] text-[#52565e] tabular-nums-fa">
            اسلاید {toPersianDigits(selectedIndex + 1)} از {toPersianDigits(slides.length)}
          </span>
          {!current.isActive && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#fffbeb] border border-[#fde68a] text-[11px] font-medium text-[#9a4a06]">
              <EyeOff className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              مخفی در فروشگاه
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {onEditSlide && (
            <button
              type="button"
              onClick={() => onEditSlide(current)}
              className="h-7 px-2.5 rounded-md border border-black/[0.1] bg-white text-[11px] font-medium text-[#111315] hover:bg-[#f1f2f4] transition-colors duration-150"
            >
              ویرایش این اسلاید
            </button>
          )}
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrev}
              disabled={slides.length <= 1}
              aria-label="اسلاید قبلی در پیش‌نمایش"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-black/[0.1] bg-white text-[#52565e] hover:text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-40 transition-colors duration-150"
            >
              <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              disabled={slides.length <= 1}
              aria-label="اسلاید بعدی در پیش‌نمایش"
              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-black/[0.1] bg-white text-[#52565e] hover:text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-40 transition-colors duration-150"
            >
              <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Storefront Hero Canvas */}
      <div className="p-4 sm:p-6">
        <div
          className={`relative rounded-2xl border border-black/[0.12] bg-[#14171d] text-white overflow-hidden transition-opacity duration-200 ${
            current.isActive ? 'opacity-100' : 'opacity-80'
          }`}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center p-6 sm:p-8">
            {/* Editorial Copy Side */}
            <div className="lg:col-span-7 w-full space-y-4 text-right">
              {current.badge.trim() ? (
                <div className="inline-flex items-center px-2.5 py-1 rounded-md bg-white/[0.08] border border-white/[0.14] text-[11px] font-medium text-[#e2e8f0]">
                  <span>{current.badge}</span>
                </div>
              ) : (
                <div className="inline-flex items-center px-2.5 py-1 rounded-md border border-dashed border-white/15 text-[11px] text-white/40">
                  بدون برچسب بالای تیتر
                </div>
              )}

              <h2 className="text-xl sm:text-2xl font-semibold text-white leading-snug">
                {current.title.trim() || 'تیتر اصلی اسلاید'}
              </h2>

              {current.subtitle.trim() ? (
                <p className="text-xs sm:text-sm text-[#b4bcc9] leading-6 max-w-xl">
                  {current.subtitle}
                </p>
              ) : null}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {current.ctaLabel.trim() && (
                  <span
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#0f49bd] text-white text-xs font-medium"
                    title={current.ctaHref || undefined}
                  >
                    <span>{current.ctaLabel}</span>
                    {current.ctaHref && (
                      <ExternalLink className="h-3 w-3 opacity-80" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </span>
                )}
                {current.secondaryLabel.trim() && (
                  <span
                    className="inline-flex items-center h-9 px-4 rounded-lg border border-white/20 bg-white/[0.04] text-white/90 text-xs font-medium"
                    title={current.secondaryHref || undefined}
                  >
                    {current.secondaryLabel}
                  </span>
                )}
              </div>

              {(current.ctaHref || current.secondaryHref) && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#8f97a6]">
                  {current.ctaHref && (
                    <span className="inline-flex items-center gap-1 font-mono" dir="ltr">
                      <Link2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                      {current.ctaHref}
                    </span>
                  )}
                  {current.secondaryHref && (
                    <span className="inline-flex items-center gap-1 font-mono opacity-80" dir="ltr">
                      {current.secondaryHref}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Product / Visual Showcase Card */}
            <div className="lg:col-span-5">
              <div className="relative rounded-xl border border-white/[0.12] bg-[#1c2028] p-4 space-y-3">
                <div className="relative h-44 sm:h-48 rounded-lg bg-[#111318] border border-white/[0.08] overflow-hidden flex items-center justify-center">
                  {resolved.resolvedImage ? (
                    <img
                      src={resolved.resolvedImage}
                      alt={resolved.resolvedCaptionTitle}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-contain p-2"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-white/40">
                      <ImageIcon className="h-8 w-8" strokeWidth={1.5} aria-hidden="true" />
                      <span className="text-[11px]">بدون تصویر (یا محصول متصل)</span>
                    </div>
                  )}

                  {resolved.resolvedDiscountBadge && (
                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#b42318] text-white text-[11px] font-medium tabular-nums-fa">
                      {resolved.resolvedDiscountBadge}
                    </span>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2 pt-0.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">
                      {resolved.resolvedCaptionTitle}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#93c5fd] tabular-nums-fa truncate">
                      {resolved.resolvedCaptionSub || 'بدون زیرعنوان'}
                    </p>
                  </div>

                  {resolved.linkedProduct && (
                    <span className="shrink-0 text-[10px] px-2 py-0.5 rounded bg-white/[0.08] text-[#cbd5e1] border border-white/[0.1]">
                      متصل به کالا
                    </span>
                  )}
                </div>

                {(resolved.isImageInherited ||
                  resolved.isDiscountInherited ||
                  resolved.isCaptionSubAutoPrice) && (
                  <p className="text-[10px] text-[#8f97a6] border-t border-white/[0.08] pt-2">
                    خوانده‌شده از محصول متصل:{' '}
                    {[
                      resolved.isImageInherited ? 'تصویر' : null,
                      resolved.isDiscountInherited ? 'نشان تخفیف' : null,
                      resolved.isCaptionSubAutoPrice ? 'قیمت زنده' : null,
                    ]
                      .filter(Boolean)
                      .join('، ')}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Slide Navigation Dots */}
          {slides.length > 1 && (
            <div className="flex items-center justify-center gap-1.5 pb-4 px-4">
              {slides.map((s, idx) => {
                const isSelected = s.id === current.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSlide(s.id)}
                    aria-label={`انتخاب اسلاید ${toPersianDigits(idx + 1)}: ${s.title}`}
                    className={`h-2 rounded-full transition-[width,background-color] duration-200 ${
                      isSelected
                        ? 'w-6 bg-white'
                        : s.isActive
                          ? 'w-2 bg-white/35 hover:bg-white/60'
                          : 'w-2 bg-amber-400/45 hover:bg-amber-400/75'
                    }`}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
