import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  GalleryHorizontalEnd,
  GripVertical,
  Link2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { HomeHeroSlideDTO, HomeHeroSlideInput, Product } from '../types/admin';
import { adminApi } from '../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useToast } from '../context/ToastContext';
import { formatToman, toPersianDigits } from '../utils/formatters';
import {
  hasSlideOrderChanged,
  moveHomeSlideByStep,
  reorderHomeSlides,
  resolveSlidePreviewDisplay,
  sortHomeSlides,
} from '../utils/homeSlides';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusTag } from '../components/ui/StatusBadge';
import { ProductThumb } from '../components/ui/ProductThumb';
import {
  EmptyState,
  EndpointUnsupportedState,
  ErrorState,
  LoadingSkeleton,
} from '../components/ui/StateViews';
import { HeroSlidePreview } from '../components/homeSlides/HeroSlidePreview';
import { HomeSlideEditorModal } from '../components/homeSlides/HomeSlideEditorModal';

export function HomeSlidesPage() {
  const { pushToast } = useToast();

  const [savedSlides, setSavedSlides] = useState<HomeHeroSlideDTO[]>([]);
  const [draftSlides, setDraftSlides] = useState<HomeHeroSlideDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);

  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSlide, setEditingSlide] = useState<HomeHeroSlideDTO | null>(null);

  const [savingOrder, setSavingOrder] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HomeHeroSlideDTO | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [draggedSlideId, setDraggedSlideId] = useState<string | null>(null);
  const [dragOverSlideId, setDragOverSlideId] = useState<string | null>(null);

  const productsById = useMemo(() => {
    const map = new Map<string, Product>();
    for (const p of products) {
      map.set(p.id, p);
    }
    return map;
  }, [products]);

  const applyServerSlides = useCallback((nextSlides: HomeHeroSlideDTO[]) => {
    const sorted = sortHomeSlides(nextSlides);
    setSavedSlides(sorted);
    setDraftSlides(sorted);
    setSelectedPreviewId((prev) => {
      if (prev && sorted.some((s) => s.id === prev)) return prev;
      return sorted.find((s) => s.isActive)?.id ?? sorted[0]?.id ?? null;
    });
  }, []);

  const loadSlides = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnsupported(false);
    try {
      const res = await adminApi.listHomeSlides();
      applyServerSlides(res.slides);
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setUnsupported(true);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'خطا در دریافت فهرست اسلایدهای صفحه اصلی.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [applyServerSlides]);

  const loadProducts = useCallback(async () => {
    setProductsLoading(true);
    try {
      const firstPage = await adminApi.listProducts({ page: 1, pageSize: 100 });
      let allItems = [...firstPage.items];
      const maxPages = Math.min(firstPage.totalPages, 5);
      if (maxPages > 1) {
        const restPages = await Promise.all(
          Array.from({ length: maxPages - 1 }, (_, i) =>
            adminApi.listProducts({ page: i + 2, pageSize: 100 }).catch(() => null)
          )
        );
        for (const res of restPages) {
          if (res?.items?.length) {
            allItems = [...allItems, ...res.items];
          }
        }
      }
      setProducts(allItems);
    } catch {
      // Non-fatal: product linking remains optional even if products list fails
    } finally {
      setProductsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlides();
    void loadProducts();
  }, [loadSlides, loadProducts]);

  const orderChanged = useMemo(
    () => hasSlideOrderChanged(savedSlides, draftSlides),
    [savedSlides, draftSlides]
  );

  const stats = useMemo(() => {
    const total = draftSlides.length;
    const active = draftSlides.filter((s) => s.isActive).length;
    const inactive = total - active;
    const linked = draftSlides.filter((s) => Boolean(s.productId?.trim())).length;
    return { total, active, inactive, linked };
  }, [draftSlides]);

  const handleOpenCreate = () => {
    setEditingSlide(null);
    setEditorOpen(true);
  };

  const handleOpenEdit = (slide: HomeHeroSlideDTO) => {
    setEditingSlide(slide);
    setEditorOpen(true);
  };

  const handleSaveModalSlide = async (
    payload: HomeHeroSlideInput,
    editingId?: string
  ) => {
    try {
      if (editingId) {
        const res = await adminApi.updateHomeSlide(editingId, payload);
        const nextList =
          res.slides.length > 1 || savedSlides.length <= 1
            ? res.slides
            : savedSlides.map((s) => (s.id === editingId ? res.slide : s));
        applyServerSlides(nextList);
        setSelectedPreviewId(res.slide.id);
        pushToast({ tone: 'success', title: 'تغییرات اسلاید ذخیره شد' });
      } else {
        const res = await adminApi.createHomeSlide(payload);
        const nextList =
          res.slides.length > 1 || savedSlides.length === 0
            ? res.slides
            : [...savedSlides, res.slide];
        applyServerSlides(nextList);
        setSelectedPreviewId(res.slide.id);
        pushToast({ tone: 'success', title: 'اسلاید جدید ایجاد شد' });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: editingId ? 'خطا در ویرایش اسلاید' : 'خطا در ایجاد اسلاید',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
      throw err;
    }
  };

  const handleToggleActive = async (slide: HomeHeroSlideDTO) => {
    setTogglingId(slide.id);
    try {
      const nextActive = !slide.isActive;
      const res = await adminApi.updateHomeSlide(slide.id, { isActive: nextActive });
      const nextList =
        res.slides.length > 1 || savedSlides.length <= 1
          ? res.slides
          : savedSlides.map((s) => (s.id === slide.id ? res.slide : s));
      applyServerSlides(nextList);
      pushToast({
        tone: 'info',
        title: nextActive ? 'اسلاید فعال شد' : 'اسلاید مخفی شد',
        description: res.slide.title,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در تغییر وضعیت اسلاید',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleMoveStep = (slideId: string, direction: 'up' | 'down') => {
    setDraftSlides((prev) => moveHomeSlideByStep(prev, slideId, direction));
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, slideId: string) => {
    setDraggedSlideId(slideId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', slideId);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverSlideId !== targetId) {
      setDragOverSlideId(targetId);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    const sourceId = draggedSlideId || e.dataTransfer.getData('text/plain');
    setDraggedSlideId(null);
    setDragOverSlideId(null);
    if (!sourceId || sourceId === targetId) return;

    setDraftSlides((prev) => {
      const fromIndex = prev.findIndex((s) => s.id === sourceId);
      const toIndex = prev.findIndex((s) => s.id === targetId);
      if (fromIndex === -1 || toIndex === -1) return prev;
      return reorderHomeSlides(prev, fromIndex, toIndex);
    });
  };

  const handleDragEnd = () => {
    setDraggedSlideId(null);
    setDragOverSlideId(null);
  };

  const handleSaveOrder = async () => {
    setSavingOrder(true);
    try {
      const res = await adminApi.replaceHomeSlides(draftSlides);
      applyServerSlides(res.slides);
      pushToast({ tone: 'success', title: 'ترتیب جدید اسلایدها ذخیره شد' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در ذخیره ترتیب اسلایدها',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setSavingOrder(false);
    }
  };

  const handleDiscardOrder = () => {
    setDraftSlides(savedSlides);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await adminApi.deleteHomeSlide(deleteTarget.id);
      const nextList = res.slides
        ? res.slides
        : savedSlides.filter((s) => s.id !== deleteTarget.id);
      applyServerSlides(nextList);
      pushToast({
        tone: 'info',
        title: 'اسلاید حذف شد',
        description: deleteTarget.title,
      });
      setDeleteTarget(null);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف اسلاید',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await adminApi.resetHomeSlides();
      applyServerSlides(res.slides);
      pushToast({
        tone: 'success',
        title: 'اسلایدر به ۴ اسلاید پیش‌فرض بازگردانی شد',
      });
      setResetConfirmOpen(false);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در بازگردانی اسلایدهای پیش‌فرض',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111315]">
            مدیریت اسلایدر صفحه اصلی
          </h1>
          <p className="mt-1 text-xs text-[#52565e]">
            تنظیم بنرهای صفحه نخست فروشگاه، اتصال مستقیم به محصولات کاتالوگ، اولویت‌بندی نمایش و پیش‌نمایش زنده
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void loadSlides()}
            disabled={loading}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setResetConfirmOpen(true)}
            disabled={loading || resetting}
            icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            بازگردانی به ۴ اسلاید پیش‌فرض
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleOpenCreate}
            disabled={unsupported}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            افزودن اسلاید جدید
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      {!loading && !error && !unsupported && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Card padding="sm">
            <p className="text-xs text-[#52565e]">کل اسلایدها</p>
            <p className="mt-1.5 text-xl font-semibold text-[#111315] tabular-nums-fa">
              {toPersianDigits(stats.total)}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-[#52565e]">اسلایدهای فعال</p>
            <p className="mt-1.5 text-xl font-semibold text-[#166534] tabular-nums-fa">
              {toPersianDigits(stats.active)}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-[#52565e]">اسلایدهای مخفی</p>
            <p className="mt-1.5 text-xl font-semibold text-[#52565e] tabular-nums-fa">
              {toPersianDigits(stats.inactive)}
            </p>
          </Card>
          <Card padding="sm">
            <p className="text-xs text-[#52565e]">متصل به محصول کاتالوگ</p>
            <p className="mt-1.5 text-xl font-semibold text-[#0f49bd] tabular-nums-fa">
              {toPersianDigits(stats.linked)}
            </p>
          </Card>
        </div>
      )}

      {/* Main Content States */}
      {loading ? (
        <Card padding="md">
          <LoadingSkeleton rows={5} />
        </Card>
      ) : unsupported ? (
        <Card padding="md">
          <EndpointUnsupportedState
            title="مسیر API اسلایدر صفحه اصلی در سرور فعال نیست"
            description="رابط مدیریت اسلایدر صفحه اصلی آماده است، اما مسیر /api/admin/home-slides از سرور دریافت نشد."
            endpointHint="GET /api/admin/home-slides"
            onRetry={() => void loadSlides()}
          />
        </Card>
      ) : error ? (
        <Card padding="md">
          <ErrorState message={error} onRetry={() => void loadSlides()} />
        </Card>
      ) : draftSlides.length === 0 ? (
        <Card padding="md">
          <EmptyState
            title="هیچ اسلایدی برای صفحه اصلی ثبت نشده است"
            description="می‌توانید یک اسلاید جدید بسازید یا ۴ اسلاید پیش‌فرض فروشگاه را بازیابی کنید."
            icon={<GalleryHorizontalEnd className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setResetConfirmOpen(true)}>
                  بازگردانی به ۴ اسلاید پیش‌فرض
                </Button>
                <Button variant="primary" size="sm" onClick={handleOpenCreate}>
                  ایجاد اولین اسلاید
                </Button>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          {/* Live Storefront Hero Preview */}
          <HeroSlidePreview
            slides={draftSlides}
            selectedSlideId={selectedPreviewId}
            onSelectSlide={setSelectedPreviewId}
            productsById={productsById}
            onEditSlide={handleOpenEdit}
          />

          {/* Unsaved Reorder Banner */}
          {orderChanged && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#eef3fc] border border-[#c7d7f8]"
            >
              <div className="flex items-center gap-2 text-xs text-[#0f49bd] font-medium">
                <ArrowUpDown className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                <span>
                  ترتیب اسلایدها تغییر کرده است. برای اعمال در صفحه اصلی فروشگاه، ترتیب جدید را ذخیره کنید.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleDiscardOrder}
                  disabled={savingOrder}
                >
                  لغو تغییر ترتیب
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  loading={savingOrder}
                  onClick={() => void handleSaveOrder()}
                  icon={<Check className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  ذخیره ترتیب جدید
                </Button>
              </div>
            </div>
          )}

          {/* Slides List */}
          <Card padding="none">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-black/[0.08]">
              <div>
                <h2 className="text-sm font-semibold text-[#111315]">
                  فهرست اسلایدهای بنر ({toPersianDigits(draftSlides.length)})
                </h2>
                <p className="mt-0.5 text-[11px] text-[#7c818c]">
                  برای تغییر اولویت نمایش، ردیف‌ها را بکشید و رها کنید یا از دکمه‌های بالا و پایین استفاده نمایید.
                </p>
              </div>
            </div>

            <div className="divide-y divide-black/[0.06]">
              {draftSlides.map((slide, index) => {
                const resolved = resolveSlidePreviewDisplay(slide, productsById);
                const isSelected = selectedPreviewId === slide.id;
                const isDragOver = dragOverSlideId === slide.id && draggedSlideId !== slide.id;

                return (
                  <div
                    key={slide.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, slide.id)}
                    onDragOver={(e) => handleDragOver(e, slide.id)}
                    onDrop={(e) => handleDrop(e, slide.id)}
                    onDragEnd={handleDragEnd}
                    className={`flex flex-col lg:flex-row lg:items-center justify-between gap-4 px-5 py-4 transition-colors duration-150 ${
                      isDragOver
                        ? 'bg-[#eef3fc] ring-1 ring-inset ring-[#0f49bd]'
                        : isSelected
                          ? 'bg-[#f7f8fa]'
                          : 'hover:bg-[#f7f8fa]'
                    } ${draggedSlideId === slide.id ? 'opacity-60' : ''}`}
                  >
                    {/* Right Side: Drag Handle + Sort Order + Thumbnail + Info */}
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                        <span
                          className="cursor-grab active:cursor-grabbing text-[#7c818c] hover:text-[#111315] p-1 rounded"
                          title="کشیدن و رها کردن برای جابه‌جایی"
                          aria-hidden="true"
                        >
                          <GripVertical className="h-4 w-4" strokeWidth={1.5} />
                        </span>
                        <span className="text-[11px] font-mono font-medium text-[#52565e] tabular-nums-fa">
                          #{toPersianDigits(slide.sortOrder)}
                        </span>
                      </div>

                      <div className="flex flex-col gap-1 pt-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => handleMoveStep(slide.id, 'up')}
                          aria-label={`انتقال اسلاید ${slide.title} به بالا`}
                          title="انتقال به بالا"
                          className="h-6 w-6 inline-flex items-center justify-center rounded border border-black/[0.1] bg-white text-[#52565e] hover:text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-35 transition-colors duration-150"
                        >
                          <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={index === draftSlides.length - 1}
                          onClick={() => handleMoveStep(slide.id, 'down')}
                          aria-label={`انتقال اسلاید ${slide.title} به پایین`}
                          title="انتقال به پایین"
                          className="h-6 w-6 inline-flex items-center justify-center rounded border border-black/[0.1] bg-white text-[#52565e] hover:text-[#111315] hover:bg-[#f1f2f4] disabled:opacity-35 transition-colors duration-150"
                        >
                          <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>

                      <ProductThumb
                        src={resolved.resolvedImage}
                        alt={slide.title}
                        sizeClass="h-14 w-14"
                      />

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusTag tone={slide.isActive ? 'success' : 'neutral'}>
                            {slide.isActive ? 'فعال' : 'مخفی'}
                          </StatusTag>
                          {slide.badge.trim() && (
                            <span className="text-[11px] text-[#0f49bd] font-medium">
                              {slide.badge}
                            </span>
                          )}
                          {resolved.resolvedDiscountBadge && (
                            <StatusTag tone="danger">{resolved.resolvedDiscountBadge}</StatusTag>
                          )}
                        </div>

                        <h3 className="text-sm font-semibold text-[#111315] truncate">
                          {slide.title}
                        </h3>

                        {slide.subtitle.trim() && (
                          <p className="text-xs text-[#52565e] line-clamp-1">
                            {slide.subtitle}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-[#52565e]">
                          {resolved.linkedProduct ? (
                            <span className="inline-flex items-center gap-1 text-[#111315]">
                              <Package className="h-3.5 w-3.5 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                              <span>{resolved.linkedProduct.nameFa}</span>
                              <span className="text-[#7c818c] tabular-nums-fa">
                                ({formatToman(resolved.linkedProduct.price)})
                              </span>
                            </span>
                          ) : slide.productId ? (
                            <span className="inline-flex items-center gap-1 font-mono text-[#7c818c]" dir="ltr">
                              <Package className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                              {slide.productId}
                            </span>
                          ) : null}

                          {slide.ctaHref && (
                            <span className="inline-flex items-center gap-1 font-mono text-[#0f49bd]" dir="ltr">
                              <Link2 className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                              {slide.ctaHref}
                            </span>
                          )}

                          {resolved.isCaptionSubAutoPrice && (
                            <span className="text-[#7c818c]">
                              کپشن قیمت: خودکار ({resolved.resolvedCaptionSub})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Left Side: Toggle & Action Buttons */}
                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-black/[0.06]">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={slide.isActive}
                        disabled={togglingId === slide.id}
                        onClick={() => void handleToggleActive(slide)}
                        aria-label={`تغییر وضعیت نمایش اسلاید ${slide.title}`}
                        className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors duration-150 ${
                          slide.isActive
                            ? 'bg-[#f0fdf4] border-[#bbf7d0] text-[#166534] hover:bg-[#dcfce7]'
                            : 'bg-[#f1f2f4] border-black/[0.1] text-[#52565e] hover:bg-[#e8eaee]'
                        } disabled:opacity-50`}
                      >
                        <span>
                          {togglingId === slide.id
                            ? 'در حال ثبت...'
                            : slide.isActive
                              ? 'نمایش فعال'
                              : 'مخفی‌شده'}
                        </span>
                      </button>

                      <Button
                        type="button"
                        size="sm"
                        variant={isSelected ? 'secondary' : 'ghost'}
                        onClick={() => setSelectedPreviewId(slide.id)}
                        aria-label={`پیش‌نمایش اسلاید ${slide.title}`}
                        icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                      >
                        پیش‌نمایش
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => handleOpenEdit(slide)}
                        icon={<Pencil className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                      >
                        ویرایش
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`حذف اسلاید ${slide.title}`}
                        onClick={() => setDeleteTarget(slide)}
                        icon={
                          <Trash2
                            className="h-3.5 w-3.5 text-[#b42318]"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        }
                      >
                        حذف
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      )}

      {/* Create / Edit Modal */}
      <HomeSlideEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        editingSlide={editingSlide}
        nextSortOrder={draftSlides.length + 1}
        products={products}
        productsLoading={productsLoading}
        onSubmit={handleSaveModalSlide}
      />

      {/* Delete Confirm Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        tone="danger"
        title="حذف اسلاید صفحه اصلی"
        description={`آیا از حذف اسلاید «${deleteTarget?.title || ''}» اطمینان دارید؟ این عملیات غیرقابل بازگشت است.`}
        confirmLabel="حذف اسلاید"
      />

      {/* Reset to 4 Default Slides Confirm Dialog */}
      <ConfirmDialog
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        onConfirm={() => void handleConfirmReset()}
        loading={resetting}
        tone="primary"
        title="بازگردانی به ۴ اسلاید پیش‌فرض"
        description="تمام اسلایدهای فعلی با ۴ اسلاید پیش‌فرض فروشگاه موبایل امیر جایگزین می‌شوند. آیا ادامه می‌دهید؟"
        confirmLabel="بازگردانی پیش‌فرض"
      />
    </div>
  );
}
