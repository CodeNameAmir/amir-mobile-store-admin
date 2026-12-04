import { Globe, Share2 } from 'lucide-react';
import { toPersianDigits } from '../../utils/formatters';

interface SocialMetaPreviewProps {
  seoTitle: string;
  seoDescription: string;
  pageUrl: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  siteName?: string;
}

export function SocialMetaPreview({
  seoTitle,
  seoDescription,
  pageUrl,
  ogTitle,
  ogDescription,
  ogImage,
  twitterTitle,
  twitterDescription,
  siteName = 'فروشگاه موبایل امیر',
}: SocialMetaPreviewProps) {
  const displayTitle = seoTitle.trim() || siteName;
  const displayDesc =
    seoDescription.trim() ||
    'خرید گوشی موبایل با گارانتی معتبر ۱۸ ماهه، رجیستری همتا و ارسال سریع از فروشگاه موبایل امیر.';
  const displayOgTitle = (ogTitle || displayTitle).trim();
  const displayOgDesc = (ogDescription || displayDesc).trim();
  const displayTwTitle = (twitterTitle || displayOgTitle).trim();
  const displayTwDesc = (twitterDescription || displayOgDesc).trim();

  let domainLabel = 'amir-mobile-store.codenameamir.ir';
  try {
    domainLabel = new URL(pageUrl).host;
  } catch {
    // Keep fallback domain
  }

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl border border-black/[0.08] bg-white space-y-1.5">
        <div className="flex items-center justify-between gap-2 mb-1">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#7c818c]">
            <Globe className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            پیش‌نمایش نتیجه گوگل (SERP)
          </span>
          <span className="text-[11px] text-[#7c818c] font-mono tabular-nums-fa">
            عنوان: {toPersianDigits(displayTitle.length)} | توضیحات: {toPersianDigits(displayDesc.length)}
          </span>
        </div>
        <p className="text-[11px] font-mono text-[#137333] truncate" dir="ltr">
          {pageUrl}
        </p>
        <p className="text-sm font-medium text-[#0f49bd] leading-snug line-clamp-1">
          {displayTitle}
        </p>
        <p className="text-xs text-[#52565e] leading-5 line-clamp-2">{displayDesc}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl border border-black/[0.08] bg-white overflow-hidden">
          <div className="px-3.5 py-2 border-b border-black/[0.06] flex items-center justify-between text-[11px] text-[#7c818c]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
              کارت Open Graph (تلگرام / واتساپ / لینکدین)
            </span>
            <span className="font-mono" dir="ltr">
              {domainLabel}
            </span>
          </div>
          {ogImage ? (
            <div className="h-32 w-full bg-[#f1f2f4] border-b border-black/[0.06] overflow-hidden">
              <img
                src={ogImage}
                alt={displayOgTitle}
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="h-24 w-full bg-[#f6f6f7] border-b border-black/[0.06] flex items-center justify-center text-[11px] text-[#7c818c]">
              بدون تصویر پیش‌نمایش OG
            </div>
          )}
          <div className="p-3 space-y-1">
            <p className="text-[11px] text-[#7c818c]">{siteName}</p>
            <p className="text-xs font-semibold text-[#111315] line-clamp-1">{displayOgTitle}</p>
            <p className="text-[11px] text-[#52565e] line-clamp-2 leading-4">{displayOgDesc}</p>
          </div>
        </div>

        <div className="rounded-xl border border-black/[0.08] bg-white overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-3.5 py-2 border-b border-black/[0.06] flex items-center justify-between text-[11px] text-[#7c818c]">
              <span className="font-medium">پیش‌نمایش Twitter Card (X)</span>
              <span className="font-mono" dir="ltr">
                summary_large_image
              </span>
            </div>
            {ogImage ? (
              <div className="h-32 w-full bg-[#f1f2f4] border-b border-black/[0.06] overflow-hidden">
                <img
                  src={ogImage}
                  alt={displayTwTitle}
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="h-24 w-full bg-[#f6f6f7] border-b border-black/[0.06] flex items-center justify-center text-[11px] text-[#7c818c]">
                تصویر اختصاصی توییتر تنظیم نشده است
              </div>
            )}
          </div>
          <div className="p-3 space-y-1">
            <p className="text-[11px] font-mono text-[#7c818c]" dir="ltr">
              {domainLabel}
            </p>
            <p className="text-xs font-semibold text-[#111315] line-clamp-1">{displayTwTitle}</p>
            <p className="text-[11px] text-[#52565e] line-clamp-2 leading-4">{displayTwDesc}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
