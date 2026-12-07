import { useRef, useState, type ChangeEvent } from 'react';
import { Image as ImageIcon, Trash2, Upload } from 'lucide-react';
import type { StoreIdentitySettings } from '../../../types/admin';
import {
  compressLogoFileToDataUrl,
  readFaviconFileToDataUrl,
} from '../../../utils/storeSettings';
import { Input } from '../../ui/Input';
import { Button } from '../../ui/Button';

interface IdentityBrandingTabProps {
  identity: StoreIdentitySettings;
  errors: Record<string, string>;
  onChange: (next: StoreIdentitySettings) => void;
}

export function IdentityBrandingTab({
  identity,
  errors,
  onChange,
}: IdentityBrandingTabProps) {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const faviconInputRef = useRef<HTMLInputElement | null>(null);
  const [logoUploadError, setLogoUploadError] = useState<string | null>(null);
  const [faviconUploadError, setFaviconUploadError] = useState<string | null>(null);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingFavicon, setUploadingFavicon] = useState(false);

  const updateField = <K extends keyof StoreIdentitySettings>(
    key: K,
    value: StoreIdentitySettings[K]
  ) => {
    onChange({ ...identity, [key]: value });
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setLogoUploadError(null);
    setUploadingLogo(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 512);
      updateField('logoUrl', dataUrl);
    } catch (err) {
      setLogoUploadError(
        err instanceof Error ? err.message : 'خطا در پردازش تصویر لوگو.'
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleFaviconUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFaviconUploadError(null);
    setUploadingFavicon(true);
    try {
      const dataUrl = await readFaviconFileToDataUrl(file);
      updateField('faviconUrl', dataUrl);
    } catch (err) {
      setFaviconUploadError(
        err instanceof Error ? err.message : 'خطا در خواندن فایل فاوآیکون.'
      );
    } finally {
      setUploadingFavicon(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h3 className="text-sm font-semibold text-[#111315]">هویت و برندینگ فروشگاه</h3>
        <p className="text-xs text-[#52565e]">
          نام فارسی و انگلیسی، شعار اصلی، لوگوی هدر و فاوآیکون نمایش‌داده‌شده در تب مرورگر
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Input
          label="نام فارسی فروشگاه"
          value={identity.storeName}
          onChange={(e) => updateField('storeName', e.target.value)}
          placeholder="فروشگاه موبایل امیر"
          error={errors['identity.storeName']}
          required
        />

        <Input
          label="نام انگلیسی فروشگاه"
          dir="ltr"
          value={identity.storeNameEn}
          onChange={(e) => updateField('storeNameEn', e.target.value)}
          placeholder="Amir Mobile Store"
          className="font-mono"
        />

        <div className="md:col-span-2">
          <Input
            label="شعار فروشگاه (Tagline)"
            value={identity.tagline}
            onChange={(e) => updateField('tagline', e.target.value)}
            placeholder="تضمین اصالت، رجیستری رسمی همتا و گارانتی معتبر ۱۸ ماهه"
          />
        </div>
      </div>

      {/* Logo Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-4 border-t border-black/[0.06]">
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#111315]">لوگوی فروشگاه</h4>
              <p className="text-[11px] text-[#52565e]">
                آپلود تصویر PNG، JPEG یا WebP (فشرده‌سازی خودکار به DataURL) یا وارد کردن نشانی
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleLogoUpload(e)}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={uploadingLogo}
                onClick={() => logoInputRef.current?.click()}
                icon={<Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                آپلود لوگو
              </Button>
              {identity.logoUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => updateField('logoUrl', '')}
                  aria-label="پاک کردن لوگو"
                  icon={<Trash2 className="h-3.5 w-3.5 text-[#b42318]" strokeWidth={1.5} aria-hidden="true" />}
                >
                  حذف
                </Button>
              )}
            </div>
          </div>

          <Input
            label="نشانی یا مسیر لوگو"
            dir="ltr"
            value={identity.logoUrl}
            onChange={(e) => updateField('logoUrl', e.target.value)}
            placeholder="/logo.png یا https://..."
            error={errors['identity.logoUrl'] || logoUploadError || undefined}
            className="font-mono"
          />

          <div className="flex items-center gap-3 p-3 rounded-lg bg-white border border-black/[0.08]">
            <div className="h-14 w-28 rounded-lg bg-[#f6f6f7] border border-black/[0.06] flex items-center justify-center overflow-hidden shrink-0">
              {identity.logoUrl ? (
                <img
                  src={identity.logoUrl}
                  alt={identity.storeName || 'لوگوی فروشگاه'}
                  className="max-h-12 max-w-full object-contain"
                />
              ) : (
                <ImageIcon className="h-5 w-5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#111315] truncate">
                {identity.storeName || 'نام فروشگاه'}
              </p>
              <p className="text-[11px] text-[#52565e] truncate">
                {identity.tagline || 'پیش‌نمایش نمایش لوگو در هدر ویترین'}
              </p>
            </div>
          </div>
        </div>

        {/* Favicon Section */}
        <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[#111315]">فاوآیکون (Favicon)</h4>
              <p className="text-[11px] text-[#52565e]">
                فایل PNG یا ICO تا حداکثر ۲۵۶ کیلوبایت همراه با پیش‌نمایش ۱۶×۱۶ و ۳۲×۳۲
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <input
                ref={faviconInputRef}
                type="file"
                accept="image/png,image/x-icon,.ico"
                onChange={(e) => void handleFaviconUpload(e)}
                className="hidden"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={uploadingFavicon}
                onClick={() => faviconInputRef.current?.click()}
                icon={<Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                آپلود فاوآیکون
              </Button>
              {identity.faviconUrl && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => updateField('faviconUrl', '')}
                  aria-label="پاک کردن فاوآیکون"
                  icon={<Trash2 className="h-3.5 w-3.5 text-[#b42318]" strokeWidth={1.5} aria-hidden="true" />}
                >
                  حذف
                </Button>
              )}
            </div>
          </div>

          <Input
            label="نشانی یا مسیر فاوآیکون"
            dir="ltr"
            value={identity.faviconUrl}
            onChange={(e) => updateField('faviconUrl', e.target.value)}
            placeholder="/favicon.ico"
            error={errors['identity.faviconUrl'] || faviconUploadError || undefined}
            className="font-mono"
          />

          <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-white border border-black/[0.08]">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-md bg-[#f6f6f7] border border-black/[0.08] flex items-center justify-center overflow-hidden">
                {identity.faviconUrl ? (
                  <img
                    src={identity.faviconUrl}
                    alt="پیش‌نمایش ۳۲ در ۳۲ فاوآیکون"
                    width={32}
                    height={32}
                    className="h-8 w-8 object-contain"
                  />
                ) : (
                  <ImageIcon className="h-4 w-4 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                )}
              </div>
              <span className="text-[11px] font-mono text-[#52565e] tabular-nums-fa">۳۲×۳۲</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="h-6 w-6 rounded bg-[#f6f6f7] border border-black/[0.08] flex items-center justify-center overflow-hidden">
                {identity.faviconUrl ? (
                  <img
                    src={identity.faviconUrl}
                    alt="پیش‌نمایش ۱۶ در ۱۶ فاوآیکون"
                    width={16}
                    height={16}
                    className="h-4 w-4 object-contain"
                  />
                ) : (
                  <ImageIcon className="h-3 w-3 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                )}
              </div>
              <span className="text-[11px] font-mono text-[#52565e] tabular-nums-fa">۱۶×۱۶</span>
            </div>

            <div className="text-[11px] text-[#52565e] truncate">
              {identity.storeName || 'فروشگاه موبایل امیر'} — تب مرورگر
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
