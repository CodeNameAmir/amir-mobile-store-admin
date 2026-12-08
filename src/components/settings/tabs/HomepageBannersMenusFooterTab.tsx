import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Image as ImageIcon,
  Layers,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { Link } from '../../../router';
import { adminApi } from '../../../services/adminApi';
import { ApiError } from '../../../services/apiClient';
import { useToast } from '../../../context/ToastContext';
import type {
  StoreBannerInput,
  StoreBannerItem,
  StoreBannerPlacement,
  StoreFooterLinkItem,
  StoreFooterSettings,
  StoreHomepageSettings,
  StoreMenuLinkItem,
  StoreMenusSettings,
} from '../../../types/admin';
import {
  BANNER_PLACEMENT_LABELS,
  compressLogoFileToDataUrl,
  HOMEPAGE_SECTION_TOGGLES,
  validateStoreBannerInput,
} from '../../../utils/storeSettings';
import { toPersianDigits } from '../../../utils/formatters';
import { Input } from '../../ui/Input';
import { Select } from '../../ui/Select';
import { Textarea } from '../../ui/Textarea';
import { Button } from '../../ui/Button';
import { SwitchToggle } from '../../ui/SwitchToggle';
import { Modal } from '../../ui/Modal';
import { ConfirmDialog } from '../../ui/ConfirmDialog';

interface HomepageBannersMenusFooterTabProps {
  homepage: StoreHomepageSettings;
  menus: StoreMenusSettings;
  footer: StoreFooterSettings;
  banners: StoreBannerItem[];
  bannersLoading: boolean;
  bannersUnsupported: boolean;
  errors: Record<string, string>;
  onHomepageChange: (next: StoreHomepageSettings) => void;
  onMenusChange: (next: StoreMenusSettings) => void;
  onFooterChange: (next: StoreFooterSettings) => void;
  onBannersChange: (next: StoreBannerItem[]) => void;
}

function emptyBannerForm(nextOrder: number): StoreBannerInput {
  return {
    title: '',
    subtitle: '',
    imageUrl: '',
    linkUrl: '/catalog',
    ctaLabel: 'مشاهده و خرید',
    placement: 'home_middle',
    sortOrder: nextOrder,
    isActive: true,
    badgeText: '',
  };
}

export function HomepageBannersMenusFooterTab({
  homepage,
  menus,
  footer,
  banners,
  bannersLoading,
  bannersUnsupported,
  errors,
  onHomepageChange,
  onMenusChange,
  onFooterChange,
  onBannersChange,
}: HomepageBannersMenusFooterTabProps) {
  const { pushToast } = useToast();
  const bannerImgInputRef = useRef<HTMLInputElement | null>(null);

  const [bannerFilter, setBannerFilter] = useState<'all' | StoreBannerPlacement>('all');
  const [bannerModalOpen, setBannerModalOpen] = useState(false);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerForm, setBannerForm] = useState<StoreBannerInput>(() =>
    emptyBannerForm(banners.length + 1)
  );
  const [bannerErrors, setBannerErrors] = useState<Record<string, string>>({});
  const [savingBanner, setSavingBanner] = useState(false);
  const [uploadingBannerImg, setUploadingBannerImg] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<StoreBannerItem | null>(null);
  const [deletingBanner, setDeletingBanner] = useState(false);

  const updateHomepage = <K extends keyof StoreHomepageSettings>(
    key: K,
    value: StoreHomepageSettings[K]
  ) => {
    onHomepageChange({ ...homepage, [key]: value });
  };

  const updateFooter = <K extends keyof StoreFooterSettings>(
    key: K,
    value: StoreFooterSettings[K]
  ) => {
    onFooterChange({ ...footer, [key]: value });
  };

  // Header Menu CRUD & Reorder
  const moveHeaderLink = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= menus.headerLinks.length) return;
    const copy = [...menus.headerLinks];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onMenusChange({
      headerLinks: copy.map((link, idx) => ({ ...link, sortOrder: idx + 1 })),
    });
  };

  const addHeaderLink = () => {
    const nextSort = menus.headerLinks.length + 1;
    const item: StoreMenuLinkItem = {
      id: `menu-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      label: '',
      href: '/catalog',
      accent: false,
      isActive: true,
      sortOrder: nextSort,
      openInNewTab: false,
    };
    onMenusChange({ headerLinks: [...menus.headerLinks, item] });
  };

  const updateHeaderLink = (index: number, patch: Partial<StoreMenuLinkItem>) => {
    onMenusChange({
      headerLinks: menus.headerLinks.map((link, idx) =>
        idx === index ? { ...link, ...patch } : link
      ),
    });
  };

  const removeHeaderLink = (index: number) => {
    onMenusChange({
      headerLinks: menus.headerLinks
        .filter((_, idx) => idx !== index)
        .map((link, idx) => ({ ...link, sortOrder: idx + 1 })),
    });
  };

  // Footer Link CRUD
  const addFooterLink = (listKey: 'quickLinks' | 'customerServiceLinks') => {
    const nextItem: StoreFooterLinkItem = {
      id: `${listKey === 'quickLinks' ? 'fql' : 'fcs'}-${Date.now().toString(36)}`,
      label: '',
      href: '/',
      isActive: true,
    };
    updateFooter(listKey, [...footer[listKey], nextItem]);
  };

  const updateFooterLink = (
    listKey: 'quickLinks' | 'customerServiceLinks',
    index: number,
    patch: Partial<StoreFooterLinkItem>
  ) => {
    updateFooter(
      listKey,
      footer[listKey].map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const removeFooterLink = (
    listKey: 'quickLinks' | 'customerServiceLinks',
    index: number
  ) => {
    updateFooter(
      listKey,
      footer[listKey].filter((_, idx) => idx !== index)
    );
  };

  // Banners CRUD Handlers
  const openCreateBanner = () => {
    setEditingBannerId(null);
    setBannerForm(emptyBannerForm(banners.length + 1));
    setBannerErrors({});
    setBannerModalOpen(true);
  };

  const openEditBanner = (banner: StoreBannerItem) => {
    setEditingBannerId(banner.id);
    setBannerForm({
      title: banner.title,
      subtitle: banner.subtitle,
      imageUrl: banner.imageUrl,
      linkUrl: banner.linkUrl,
      ctaLabel: banner.ctaLabel,
      placement: banner.placement,
      sortOrder: banner.sortOrder,
      isActive: banner.isActive,
      badgeText: banner.badgeText,
    });
    setBannerErrors({});
    setBannerModalOpen(true);
  };

  const handleBannerImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBannerImg(true);
    try {
      const dataUrl = await compressLogoFileToDataUrl(file, 1280);
      setBannerForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      setBannerErrors((prev) => {
        const copy = { ...prev };
        delete copy.imageUrl;
        return copy;
      });
    } catch (err) {
      setBannerErrors((prev) => ({
        ...prev,
        imageUrl: err instanceof Error ? err.message : 'خطا در پردازش تصویر بنر.',
      }));
    } finally {
      setUploadingBannerImg(false);
    }
  };

  const handleSaveBanner = async () => {
    const errs = validateStoreBannerInput(bannerForm);
    setBannerErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingBanner(true);
    try {
      if (editingBannerId) {
        const res = await adminApi.updateStoreBanner(editingBannerId, bannerForm);
        const nextList =
          res.banners.length > 1 || banners.length <= 1
            ? res.banners
            : banners.map((b) => (b.id === editingBannerId ? res.banner : b));
        onBannersChange(nextList.sort((a, b) => a.sortOrder - b.sortOrder));
        pushToast({ tone: 'success', title: 'بنر تبلیغاتی ویرایش شد' });
      } else {
        const res = await adminApi.createStoreBanner(bannerForm);
        const nextList =
          res.banners.length > banners.length
            ? res.banners
            : [...banners, res.banner];
        onBannersChange(nextList.sort((a, b) => a.sortOrder - b.sortOrder));
        pushToast({ tone: 'success', title: 'بنر تبلیغاتی جدید ایجاد شد' });
      }
      setBannerModalOpen(false);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در ذخیره بنر تبلیغاتی',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setSavingBanner(false);
    }
  };

  const handleToggleBannerActive = async (banner: StoreBannerItem) => {
    try {
      const res = await adminApi.updateStoreBanner(banner.id, {
        isActive: !banner.isActive,
      });
      const nextList =
        res.banners.length >= banners.length
          ? res.banners
          : banners.map((b) => (b.id === banner.id ? res.banner : b));
      onBannersChange(nextList.sort((a, b) => a.sortOrder - b.sortOrder));
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در تغییر وضعیت بنر',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    }
  };

  const handleConfirmDeleteBanner = async () => {
    if (!deleteTarget) return;
    setDeletingBanner(true);
    try {
      const res = await adminApi.deleteStoreBanner(deleteTarget.id);
      const nextList = res.banners ?? banners.filter((b) => b.id !== deleteTarget.id);
      onBannersChange(nextList);
      pushToast({ tone: 'success', title: 'بنر تبلیغاتی حذف شد' });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف بنر تبلیغاتی',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setDeletingBanner(false);
    }
  };

  const filteredBanners =
    bannerFilter === 'all'
      ? banners
      : banners.filter((b) => b.placement === bannerFilter);

  return (
    <div className="space-y-8">
      {/* 1. Homepage Layout & Copy */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[#111315]">چیدمان و عناوین صفحه اصلی</h3>
            <p className="text-xs text-[#52565e]">
              کنترل نمایش بخش‌های صفحه نخست، سرعت اسلایدر هیرو و عناوین اختصاصی ویترین
            </p>
          </div>
          <Link
            to="/home-slides"
            className="h-8 px-3 rounded-lg border border-black/[0.1] bg-white hover:bg-[#f6f6f7] text-xs font-medium text-[#0f49bd] inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            <Layers className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            <span>مدیریت اسلایدر اصلی (Hero Slides)</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Input
            label="زمان تعویض خودکار اسلایدر هیرو (۲ تا ۲۰ ثانیه)"
            type="number"
            min={2}
            max={20}
            dir="ltr"
            value={homepage.heroAutoplaySeconds}
            onChange={(e) =>
              updateHomepage(
                'heroAutoplaySeconds',
                Math.floor(Number(e.target.value) || 0)
              )
            }
            error={errors['homepage.heroAutoplaySeconds']}
            className="font-mono tabular-nums-fa"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {HOMEPAGE_SECTION_TOGGLES.map((sec) => (
            <div
              key={sec.key}
              className="p-3 rounded-xl border border-black/[0.08] bg-[#f6f6f7]"
            >
              <SwitchToggle
                id={`hp-toggle-${sec.key}`}
                checked={homepage[sec.key]}
                onChange={(checked) => updateHomepage(sec.key, checked)}
                label={sec.label}
                description={sec.description}
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <Input
            label="عنوان بخش پیشنهادهای شگفت‌انگیز"
            value={homepage.featuredDealsTitle}
            onChange={(e) => updateHomepage('featuredDealsTitle', e.target.value)}
          />
          <Input
            label="زیرعنوان پیشنهادهای شگفت‌انگیز"
            value={homepage.featuredDealsSubtitle}
            onChange={(e) => updateHomepage('featuredDealsSubtitle', e.target.value)}
          />
          <Input
            label="برچسب بنر تخفیف ویژه"
            value={homepage.specialDiscountBannerBadge}
            onChange={(e) => updateHomepage('specialDiscountBannerBadge', e.target.value)}
          />
          <Input
            label="عنوان بنر تخفیف ویژه"
            value={homepage.specialDiscountBannerTitle}
            onChange={(e) => updateHomepage('specialDiscountBannerTitle', e.target.value)}
          />
          <div className="md:col-span-2">
            <Input
              label="متن توضیحی بنر تخفیف ویژه"
              value={homepage.specialDiscountBannerBody}
              onChange={(e) => updateHomepage('specialDiscountBannerBody', e.target.value)}
            />
          </div>
          <Input
            label="عنوان بخش محصولات پرفروش"
            value={homepage.popularProductsTitle}
            onChange={(e) => updateHomepage('popularProductsTitle', e.target.value)}
          />
          <Input
            label="عنوان بخش برندهای رسمی"
            value={homepage.brandsTitle}
            onChange={(e) => updateHomepage('brandsTitle', e.target.value)}
          />
          <div className="md:col-span-2">
            <Input
              label="عنوان بخش مقالات و وبلاگ"
              value={homepage.blogTitle}
              onChange={(e) => updateHomepage('blogTitle', e.target.value)}
            />
          </div>
        </div>
      </div>

      {/* 2. Promotional CMS Banners */}
      <div className="pt-6 border-t border-black/[0.06] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#111315]">
              بنرهای تبلیغاتی فروشگاه ({toPersianDigits(banners.length)})
            </h3>
            <p className="mt-0.5 text-xs text-[#52565e]">
              مدیریت بنرهای جایگاه‌های نوار بالا، میانه و انتهای صفحه اصلی و بالای کاتالوگ (متصل به /api/admin/banners)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="فیلتر جایگاه بنر"
              value={bannerFilter}
              onChange={(e) =>
                setBannerFilter(e.target.value as 'all' | StoreBannerPlacement)
              }
              className="h-8 px-2.5 rounded-lg border border-black/[0.12] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه جایگاه‌ها</option>
              <option value="top_bar">{BANNER_PLACEMENT_LABELS.top_bar}</option>
              <option value="home_middle">{BANNER_PLACEMENT_LABELS.home_middle}</option>
              <option value="home_bottom">{BANNER_PLACEMENT_LABELS.home_bottom}</option>
              <option value="catalog_top">{BANNER_PLACEMENT_LABELS.catalog_top}</option>
            </select>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={bannersUnsupported}
              onClick={openCreateBanner}
              icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              بنر جدید
            </Button>
          </div>
        </div>

        {bannersUnsupported ? (
          <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-xs text-[#52565e]">
            مسیر <span className="font-mono text-[#111315]">/api/admin/banners</span> هنوز روی سرور فعال نشده است. پس از اجرای فایل مهاجرت و مسیرهای Express، مدیریت بنرها در این بخش در دسترس خواهد بود.
          </div>
        ) : bannersLoading ? (
          <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-xs text-[#52565e]">
            در حال دریافت فهرست بنرهای تبلیغاتی...
          </div>
        ) : filteredBanners.length === 0 ? (
          <div className="p-5 rounded-xl bg-[#f6f6f7] border border-black/[0.08] text-center text-xs text-[#52565e]">
            بنر تبلیغاتی برای این جایگاه ثبت نشده است.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredBanners.map((banner) => (
              <div
                key={banner.id}
                className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] flex gap-3 items-start"
              >
                <div className="h-20 w-28 rounded-lg bg-white border border-black/[0.08] overflow-hidden flex items-center justify-center shrink-0">
                  {banner.imageUrl ? (
                    <img
                      src={banner.imageUrl}
                      alt={banner.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-[#7c818c]" strokeWidth={1.5} aria-hidden="true" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#111315] truncate">
                        {banner.title}
                      </p>
                      {banner.subtitle && (
                        <p className="text-[11px] text-[#52565e] truncate">
                          {banner.subtitle}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] font-mono text-[#52565e] tabular-nums-fa shrink-0">
                      ترتیب {toPersianDigits(banner.sortOrder)}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#52565e]">
                    جایگاه: <span className="text-[#111315] font-medium">{BANNER_PLACEMENT_LABELS[banner.placement]}</span>
                    {banner.badgeText ? ` · برچسب: ${banner.badgeText}` : ''}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <SwitchToggle
                      id={`banner-active-${banner.id}`}
                      checked={banner.isActive}
                      onChange={() => void handleToggleBannerActive(banner)}
                      label={banner.isActive ? 'فعال' : 'غیرفعال'}
                    />

                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openEditBanner(banner)}
                        icon={<Pencil className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />}
                      >
                        ویرایش
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(banner)}
                        aria-label={`حذف بنر ${banner.title}`}
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Header Menus (Sortable) */}
      <div className="pt-6 border-t border-black/[0.06] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#111315]">
              منوی ناوبری هدر سایت ({toPersianDigits(menus.headerLinks.length)})
            </h3>
            <p className="mt-0.5 text-xs text-[#52565e]">
              لینک‌های نوار ناوبری بالای سایت با قابلیت مرتب‌سازی بالا/پایین، اتصال به دسته‌بندی و بازشدن در تب جدید
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={addHeaderLink}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            افزودن آیتم منو
          </Button>
        </div>

        <div className="space-y-2.5">
          {menus.headerLinks.map((link, idx) => (
            <div
              key={`${link.id}-${idx}`}
              className="p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-3">
                  <Input
                    label="عنوان لینک"
                    value={link.label}
                    onChange={(e) => updateHeaderLink(idx, { label: e.target.value })}
                    placeholder="گوشی موبایل"
                    error={errors[`menus.headerLinks.${idx}.label`]}
                  />
                </div>
                <div className="md:col-span-4">
                  <Input
                    label="مسیر / URL"
                    dir="ltr"
                    value={link.href}
                    onChange={(e) => updateHeaderLink(idx, { href: e.target.value })}
                    placeholder="/catalog?category=phones"
                    error={errors[`menus.headerLinks.${idx}.href`]}
                    className="font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <Input
                    label="شناسه دسته (اختیاری)"
                    dir="ltr"
                    value={link.categoryId ?? ''}
                    onChange={(e) =>
                      updateHeaderLink(idx, { categoryId: e.target.value || undefined })
                    }
                    placeholder="phones"
                    className="font-mono"
                  />
                </div>
                <div className="md:col-span-3">
                  <Select
                    label="تاکید بصری (Accent)"
                    value={link.accent ? 'true' : 'false'}
                    onChange={(e) =>
                      updateHeaderLink(idx, { accent: e.target.value === 'true' })
                    }
                    options={[
                      { value: 'false', label: 'عادی (پیش‌فرض)' },
                      { value: 'true', label: 'برجسته و متمایز (فعال)' },
                    ]}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.06]">
                <div className="flex flex-wrap items-center gap-4">
                  <SwitchToggle
                    id={`menu-active-${link.id}-${idx}`}
                    checked={link.isActive}
                    onChange={(checked) => updateHeaderLink(idx, { isActive: checked })}
                    label="فعال"
                  />
                  <SwitchToggle
                    id={`menu-tab-${link.id}-${idx}`}
                    checked={Boolean(link.openInNewTab)}
                    onChange={(checked) => updateHeaderLink(idx, { openInNewTab: checked })}
                    label="باز شدن در تب جدید"
                  />
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-[#52565e] tabular-nums-fa ml-1">
                    ردیف {toPersianDigits(idx + 1)}
                  </span>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveHeaderLink(idx, -1)}
                    aria-label="انتقال به بالا"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-black/[0.1] bg-white text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                  >
                    <ArrowUp className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === menus.headerLinks.length - 1}
                    onClick={() => moveHeaderLink(idx, 1)}
                    aria-label="انتقال به پایین"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-black/[0.1] bg-white text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-40 disabled:cursor-not-allowed transition-colors duration-150"
                  >
                    <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeHeaderLink(idx)}
                    aria-label="حذف آیتم منو"
                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Footer Settings & Links */}
      <div className="pt-6 border-t border-black/[0.06] space-y-4">
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#111315]">پیکربندی فوتر (پاورقی) سایت</h3>
          <p className="text-xs text-[#52565e]">
            متن معرفی، کپی‌رایت، باکس خبرنامه، ستون‌های اعتماد و لینک‌های ستون‌های فوتر
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="عنوان درباره فروشگاه در فوتر"
            value={footer.aboutTitle}
            onChange={(e) => updateFooter('aboutTitle', e.target.value)}
          />
          <Input
            label="شعار کوتاه سمت راست فوتر"
            value={footer.rightTagline}
            onChange={(e) => updateFooter('rightTagline', e.target.value)}
          />
          <div className="md:col-span-2">
            <Textarea
              label="متن معرفی فروشگاه در فوتر"
              rows={2}
              value={footer.aboutText}
              onChange={(e) => updateFooter('aboutText', e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <Input
              label="متن کپی‌رایت (Copyright)"
              value={footer.copyrightText}
              onChange={(e) => updateFooter('copyrightText', e.target.value)}
            />
          </div>
          <div className="p-3 rounded-xl border border-black/[0.08] bg-[#f6f6f7]">
            <SwitchToggle
              id="footer-trust-pillars"
              checked={footer.showTrustPillars}
              onChange={(checked) => updateFooter('showTrustPillars', checked)}
              label="نمایش ستون‌های اعتماد و نمادها در فوتر"
            />
          </div>
          <div className="p-3 rounded-xl border border-black/[0.08] bg-[#f6f6f7]">
            <SwitchToggle
              id="footer-newsletter"
              checked={footer.showNewsletter}
              onChange={(checked) => updateFooter('showNewsletter', checked)}
              label="نمایش فرم عضویت در خبرنامه"
            />
          </div>
          <Input
            label="عنوان فرم خبرنامه"
            value={footer.newsletterTitle}
            onChange={(e) => updateFooter('newsletterTitle', e.target.value)}
          />
          <Input
            label="توضیح فرم خبرنامه"
            value={footer.newsletterDescription}
            onChange={(e) => updateFooter('newsletterDescription', e.target.value)}
          />
        </div>

        {/* Footer Quick Links & Customer Service Links */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          {/* Quick Links */}
          <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#111315]">
                لینک‌های دسترسی سریع ({toPersianDigits(footer.quickLinks.length)})
              </h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addFooterLink('quickLinks')}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                افزودن لینک
              </Button>
            </div>
            <div className="space-y-2">
              {footer.quickLinks.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg bg-white border border-black/[0.08] space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      placeholder="عنوان لینک"
                      value={item.label}
                      onChange={(e) =>
                        updateFooterLink('quickLinks', idx, { label: e.target.value })
                      }
                      error={errors[`footer.quickLinks.${idx}.label`]}
                    />
                    <Input
                      dir="ltr"
                      placeholder="/catalog"
                      value={item.href}
                      onChange={(e) =>
                        updateFooterLink('quickLinks', idx, { href: e.target.value })
                      }
                      error={errors[`footer.quickLinks.${idx}.href`]}
                      className="font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <SwitchToggle
                      id={`fql-active-${item.id}`}
                      checked={item.isActive}
                      onChange={(checked) =>
                        updateFooterLink('quickLinks', idx, { isActive: checked })
                      }
                      label="فعال"
                    />
                    <button
                      type="button"
                      onClick={() => removeFooterLink('quickLinks', idx)}
                      aria-label="حذف لینک سریع"
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Customer Service Links */}
          <div className="p-4 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-semibold text-[#111315]">
                لینک‌های خدمات مشتریان ({toPersianDigits(footer.customerServiceLinks.length)})
              </h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addFooterLink('customerServiceLinks')}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                افزودن لینک
              </Button>
            </div>
            <div className="space-y-2">
              {footer.customerServiceLinks.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg bg-white border border-black/[0.08] space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Input
                      placeholder="عنوان لینک"
                      value={item.label}
                      onChange={(e) =>
                        updateFooterLink('customerServiceLinks', idx, {
                          label: e.target.value,
                        })
                      }
                      error={errors[`footer.customerServiceLinks.${idx}.label`]}
                    />
                    <Input
                      dir="ltr"
                      placeholder="/track-order"
                      value={item.href}
                      onChange={(e) =>
                        updateFooterLink('customerServiceLinks', idx, {
                          href: e.target.value,
                        })
                      }
                      error={errors[`footer.customerServiceLinks.${idx}.href`]}
                      className="font-mono"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <SwitchToggle
                      id={`fcs-active-${item.id}`}
                      checked={item.isActive}
                      onChange={(checked) =>
                        updateFooterLink('customerServiceLinks', idx, {
                          isActive: checked,
                        })
                      }
                      label="فعال"
                    />
                    <button
                      type="button"
                      onClick={() => removeFooterLink('customerServiceLinks', idx)}
                      aria-label="حذف لینک خدمات مشتریان"
                      className="h-7 w-7 inline-flex items-center justify-center rounded-md text-[#b42318] hover:bg-[#fef3f2] transition-colors duration-150"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Create / Edit Banner Modal */}
      <Modal
        open={bannerModalOpen}
        onClose={() => !savingBanner && setBannerModalOpen(false)}
        title={editingBannerId ? 'ویرایش بنر تبلیغاتی' : 'ایجاد بنر تبلیغاتی جدید'}
        subtitle="تصویر بنر می‌تواند از طریق URL مستقیم یا آپلود تصویر فشرده‌شده تنظیم شود"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBannerModalOpen(false)}
              disabled={savingBanner}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={savingBanner}
              onClick={() => void handleSaveBanner()}
            >
              {editingBannerId ? 'ذخیره تغییرات بنر' : 'ثبت بنر جدید'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="عنوان اصلی بنر"
              value={bannerForm.title}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, title: e.target.value }))
              }
              error={bannerErrors.title}
              required
            />
            <Input
              label="زیرعنوان (اختیاری)"
              value={bannerForm.subtitle}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, subtitle: e.target.value }))
              }
            />
            <Select
              label="جایگاه نمایش بنر"
              value={bannerForm.placement}
              onChange={(e) =>
                setBannerForm((prev) => ({
                  ...prev,
                  placement: e.target.value as StoreBannerPlacement,
                }))
              }
              options={[
                { value: 'top_bar', label: BANNER_PLACEMENT_LABELS.top_bar },
                { value: 'home_middle', label: BANNER_PLACEMENT_LABELS.home_middle },
                { value: 'home_bottom', label: BANNER_PLACEMENT_LABELS.home_bottom },
                { value: 'catalog_top', label: BANNER_PLACEMENT_LABELS.catalog_top },
              ]}
            />
            <Input
              label="ترتیب نمایش"
              type="number"
              min={0}
              dir="ltr"
              value={bannerForm.sortOrder}
              onChange={(e) =>
                setBannerForm((prev) => ({
                  ...prev,
                  sortOrder: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                }))
              }
              error={bannerErrors.sortOrder}
              className="font-mono tabular-nums-fa"
            />
          </div>

          <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#111315]">تصویر بنر</span>
              <div>
                <input
                  ref={bannerImgInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => void handleBannerImageUpload(e)}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  loading={uploadingBannerImg}
                  onClick={() => bannerImgInputRef.current?.click()}
                  icon={<Upload className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  آپلود تصویر بنر
                </Button>
              </div>
            </div>

            <Input
              dir="ltr"
              placeholder="https://... یا /banners/promo.webp"
              value={bannerForm.imageUrl}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, imageUrl: e.target.value }))
              }
              error={bannerErrors.imageUrl}
              className="font-mono"
            />

            {bannerForm.imageUrl && (
              <div className="h-28 rounded-lg bg-white border border-black/[0.08] overflow-hidden flex items-center justify-center">
                <img
                  src={bannerForm.imageUrl}
                  alt={bannerForm.title || 'پیش‌نمایش بنر'}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              label="لینک هدف (URL)"
              dir="ltr"
              value={bannerForm.linkUrl}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, linkUrl: e.target.value }))
              }
              placeholder="/catalog?deals=true"
              error={bannerErrors.linkUrl}
              className="font-mono"
            />
            <Input
              label="متن دکمه اقدام (CTA)"
              value={bannerForm.ctaLabel}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, ctaLabel: e.target.value }))
              }
              placeholder="مشاهده و خرید"
            />
            <Input
              label="برچسب کوچک (Badge)"
              value={bannerForm.badgeText}
              onChange={(e) =>
                setBannerForm((prev) => ({ ...prev, badgeText: e.target.value }))
              }
              placeholder="پیشنهاد ویژه"
            />
          </div>

          <div className="p-3 rounded-lg bg-[#f6f6f7] border border-black/[0.08]">
            <SwitchToggle
              id="modal-banner-active"
              checked={bannerForm.isActive}
              onChange={(checked) =>
                setBannerForm((prev) => ({ ...prev, isActive: checked }))
              }
              label="بنر در ویترین فعال و قابل نمایش باشد"
            />
          </div>

          {bannerForm.linkUrl && (
            <div className="flex items-center gap-1.5 text-[11px] text-[#52565e]">
              <ExternalLink className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
              <span>مسیر مقصد: </span>
              <span className="font-mono text-[#111315]" dir="ltr">
                {bannerForm.linkUrl}
              </span>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => !deletingBanner && setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDeleteBanner()}
        loading={deletingBanner}
        title="حذف بنر تبلیغاتی"
        description={
          deleteTarget
            ? `آیا از حذف بنر «${deleteTarget.title}» اطمینان دارید؟ این عملیات قابل بازگشت نیست.`
            : ''
        }
        confirmLabel="حذف بنر"
      />
    </div>
  );
}
