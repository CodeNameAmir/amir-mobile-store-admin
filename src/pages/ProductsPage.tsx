import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Percent,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  BrandId,
  BrandItem,
  BulkProductActionInput,
  CategoryItem,
  Product,
  ProductCategoryId,
  ProductInput,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import {
  fetchWithDedupe,
  getCachedValue,
  invalidateCachePrefix,
  setCachedValue,
} from '../services/adminCache';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { useRouter } from '../router';
import {
  BRAND_OPTIONS,
  buildCsv,
  CATEGORY_LABELS,
  downloadCsvFile,
  formatToman,
  formatTomanWords,
  toEnglishDigits,
  toPersianDigits,
} from '../utils/formatters';
import {
  filterAndSortProducts,
  matchesProductFilters,
  type ProductDealFilter,
  type ProductPublishFilter,
  type ProductSortFilter,
  type ProductStockFilter,
} from '../utils/productFilters';
import {
  formatGregorianKeyToJalali,
  paginateSlice,
  resolveDateRangeBounds,
  type DateRangePreset,
} from '../utils/dateRangeFilters';
import { collectAllPaginatedItems } from '../utils/paginatedCollector';
import { buildPriceDropEventMessage } from '../utils/notifications';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PriceInput } from '../components/ui/PriceInput';
import { Pagination } from '../components/ui/Pagination';
import { StockStatusTag, StatusTag } from '../components/ui/StatusBadge';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { ProductThumb } from '../components/ui/ProductThumb';
import { EmptyState, ErrorState, LoadingSkeleton } from '../components/ui/StateViews';
import { QuickEditProductModal } from '../components/products/QuickEditProductModal';
import { ProductDetailDrawer } from '../components/products/ProductDetailDrawer';

type StockFilter = ProductStockFilter;
type SortFilter = ProductSortFilter;

export function ProductsPage() {
  const { searchParams, navigate } = useRouter();
  const { preferences } = useAuth();
  const { dispatchEventNotification, sendBulkBroadcast } = useNotifications();
  const { pushToast } = useToast();

  const [search, setSearch] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [category, setCategory] = useState<ProductCategoryId | 'all'>('all');
  const [brand, setBrand] = useState<BrandId | 'all'>('all');
  const [stock, setStock] = useState<StockFilter>('all');
  const [publishFilter, setPublishFilter] = useState<ProductPublishFilter>('all');
  const [dealFilter, setDealFilter] = useState<ProductDealFilter>('all');
  const [minPrice, setMinPrice] = useState<number | null>(null);
  const [maxPrice, setMaxPrice] = useState<number | null>(null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState<SortFilter>('newest');
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);

  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [quickEditProduct, setQuickEditProduct] = useState<Product | null>(null);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [categoriesList, setCategoriesList] = useState<CategoryItem[]>([]);
  const [brandsList, setBrandsList] = useState<BrandItem[]>([]);

  // Bulk operations state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkPriceOpen, setBulkPriceOpen] = useState(false);
  const [bulkPriceMode, setBulkPriceMode] = useState<'percent' | 'fixed'>('percent');
  const [bulkPriceValue, setBulkPriceValue] = useState<number>(5);
  const [bulkCatOpen, setBulkCatOpen] = useState(false);
  const [bulkCategorySlug, setBulkCategorySlug] = useState<string>('phones');

  useEffect(() => {
    void adminApi
      .listCategories()
      .then((res) => setCategoriesList(res.categories))
      .catch(() => undefined);
    void adminApi
      .listBrands()
      .then((res) => setBrandsList(res.brands))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const querySearch = searchParams.get('search');
    if (querySearch !== null) {
      setSearch(querySearch);
      setDebouncedSearch(querySearch);
      setPage(1);
    }
    if (searchParams.get('create') === '1') {
      navigate('/products/new', { replace: true });
    }
  }, [searchParams, navigate]);

  const loadProducts = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) {
        invalidateCachePrefix('products:');
      }

      const effectiveBounds = resolveDateRangeBounds(datePreset, dateFrom, dateTo);
      const cacheKey = [
        'products:list',
        debouncedSearch.trim(),
        category,
        brand,
        stock,
        publishFilter,
        dealFilter,
        minPrice ?? '',
        maxPrice ?? '',
        datePreset,
        effectiveBounds.fromKey ?? '',
        effectiveBounds.toKey ?? '',
        sort,
        page,
        pageSize,
        preferences.lowStockThreshold,
      ].join(':');

      const cached = !forceRefresh
        ? getCachedValue<{
            items: Product[];
            total: number;
            totalPages: number;
            page: number;
          }>(cacheKey)
        : null;

      if (cached) {
        setItems(Array.isArray(cached.data.items) ? cached.data.items : []);
        setTotal(cached.data.total);
        setTotalPages(cached.data.totalPages);
        setLoading(false);
        setError(null);
        if (cached.isFresh) return;
      } else {
        setLoading(true);
        setError(null);
      }

      try {
        const res = await fetchWithDedupe(cacheKey, async () => {
          const hasClientOnlyFilter =
            publishFilter !== 'all' ||
            dealFilter !== 'all' ||
            (minPrice !== null && minPrice > 0) ||
            (maxPrice !== null && maxPrice > 0) ||
            datePreset !== 'all' ||
            Boolean(dateFrom) ||
            Boolean(dateTo);

          const firstRes = await adminApi.listProducts({
            search: debouncedSearch.trim() || undefined,
            category,
            brand,
            stock,
            lowStockThreshold: preferences.lowStockThreshold,
            sort,
            dateFrom: effectiveBounds.fromKey || undefined,
            dateTo: effectiveBounds.toKey || undefined,
            page,
            pageSize,
          });

          const firstItems = Array.isArray(firstRes.items) ? firstRes.items : [];

          const isSortViolated = (() => {
            if (firstItems.length < 2) return false;
            if (sort === 'price_asc') {
              return firstItems.some((p, i) => i > 0 && p.price < firstItems[i - 1].price);
            }
            if (sort === 'price_desc') {
              return firstItems.some((p, i) => i > 0 && p.price > firstItems[i - 1].price);
            }
            if (sort === 'stock_asc') {
              return firstItems.some(
                (p, i) =>
                  i > 0 &&
                  (p.inStock ? p.stockCount : 0) <
                    (firstItems[i - 1].inStock ? firstItems[i - 1].stockCount : 0)
              );
            }
            return false;
          })();

          const hasServerMismatch =
            firstItems.length > pageSize ||
            (firstItems.length === 0 && firstRes.total > 0) ||
            (firstRes.pageSize !== pageSize && firstRes.total > pageSize) ||
            (firstRes.page !== page && firstRes.total > firstItems.length) ||
            isSortViolated ||
            firstItems.some(
              (p) =>
                !matchesProductFilters(p, {
                  search: debouncedSearch.trim(),
                  category,
                  brand,
                  stock,
                  lowStockThreshold: preferences.lowStockThreshold,
                })
            );

          const shouldVerifyEmptySearch =
            Boolean(debouncedSearch.trim()) && firstItems.length === 0;

          if (!hasClientOnlyFilter && !hasServerMismatch && !shouldVerifyEmptySearch) {
            return firstRes;
          }

          const allProducts = await fetchWithDedupe('products:snapshot:all', () =>
            collectAllPaginatedItems(
              (p, ps) => adminApi.listProducts({ page: p, pageSize: ps }),
              (p) => p.id || p.slug || ''
            )
          );

          const filtered = filterAndSortProducts(allProducts, {
            search: debouncedSearch.trim(),
            category,
            brand,
            stock,
            lowStockThreshold: preferences.lowStockThreshold,
            publishStatus: publishFilter,
            dealFilter,
            minPrice,
            maxPrice,
            datePreset,
            dateFrom,
            dateTo,
            sort,
          });

          return paginateSlice(filtered, page, pageSize);
        });

        setItems(Array.isArray(res.items) ? res.items : []);
        setTotal(res.total);
        setTotalPages(res.totalPages);
        if (res.page !== page) {
          setPage(res.page);
        }
      } catch (err) {
        if (!cached) {
          setError(err instanceof ApiError ? err.message : 'خطا در دریافت لیست محصولات.');
        }
      } finally {
        setLoading(false);
      }
    },
    [
      debouncedSearch,
      category,
      brand,
      stock,
      publishFilter,
      dealFilter,
      minPrice,
      maxPrice,
      datePreset,
      dateFrom,
      dateTo,
      sort,
      page,
      pageSize,
      preferences.lowStockThreshold,
    ]
  );

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const openFullEdit = (product: Product) => {
    setCachedValue(`product:${product.id}`, product);
    navigate(`/products/edit?id=${encodeURIComponent(product.id)}`);
  };

  const handleQuickSaveProduct = async (id: string, patch: Partial<ProductInput>) => {
    const prev = items.find((p) => p.id === id);
    try {
      const res = await adminApi.updateProduct(id, patch);
      setCachedValue(`product:${res.product.id}`, res.product);
      setItems((prevItems) => prevItems.map((p) => (p.id === id ? res.product : p)));
      pushToast({
        tone: 'success',
        title: 'ویرایش سریع ذخیره شد',
        description: res.product.nameFa,
      });
      if (prev && res.product.price < prev.price) {
        const dropInfo = buildPriceDropEventMessage({
          productName: res.product.nameFa,
          oldPrice: prev.price,
          newPrice: res.product.price,
        });
        void dispatchEventNotification(
          {
            eventType: 'price_drop',
            channels: ['in_site', 'email', 'push'],
            title: dropInfo.title,
            message: dropInfo.message,
            link: `/products/edit?id=${encodeURIComponent(res.product.id)}`,
            metadata: {
              productId: res.product.id,
              oldPrice: prev.price,
              newPrice: res.product.price,
              discountPercent: dropInfo.discountPercent,
            },
          },
          { silentToast: true }
        );
      }
      if (
        prev &&
        (!prev.inStock || prev.stockCount <= 0) &&
        res.product.inStock &&
        res.product.stockCount > 0
      ) {
        void dispatchEventNotification(
          {
            eventType: 'back_in_stock',
            channels: ['in_site', 'sms', 'email', 'push'],
            title: `موجود شدن ${res.product.nameFa}`,
            message: `محصول «${res.product.nameFa}» مجدداً در انبار موجود شد (${toPersianDigits(res.product.stockCount)} عدد).`,
            link: `/back-in-stock?productId=${encodeURIComponent(res.product.id)}`,
            metadata: { productId: res.product.id, stockCount: res.product.stockCount },
          },
          { silentToast: true }
        );
        pushToast({
          tone: 'info',
          title: 'محصول مجدداً موجود شد',
          description: 'می‌توانید از بخش «اطلاع‌رسانی موجودی» مشتریان منتظر این کالا را مطلع کنید.',
        });
      }
      void loadProducts(true);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در ویرایش سریع محصول',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
      throw err;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteProduct(deleteTarget.id);
      pushToast({
        tone: 'success',
        title: 'محصول حذف شد',
        description: deleteTarget.nameFa,
      });
      setDeleteTarget(null);
      await loadProducts(true);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف محصول',
        description: err instanceof ApiError ? err.message : 'امکان حذف این محصول وجود ندارد.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const safeItems = Array.isArray(items) ? items : [];
  const allCurrentSelected =
    safeItems.length > 0 && safeItems.every((p) => selectedIds.includes(p.id));

  const toggleSelectAll = () => {
    if (allCurrentSelected) {
      const currentSet = new Set(safeItems.map((p) => p.id));
      setSelectedIds((prev) => prev.filter((id) => !currentSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        safeItems.forEach((p) => next.add(p.id));
        return Array.from(next);
      });
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const executeBulkAction = async (payload: BulkProductActionInput, successTitle: string) => {
    if (payload.productIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await adminApi.bulkUpdateProducts(payload);
      const isPriceDropBulk =
        (payload.action === 'adjust_price_percent' && (payload.percentDelta ?? 0) < 0) ||
        (payload.action === 'adjust_price_fixed' && (payload.amountDeltaToman ?? 0) < 0);
      if (isPriceDropBulk && res.updatedCount > 0) {
        void sendBulkBroadcast({
          eventType: 'price_drop',
          channels: ['in_site', 'email', 'push'],
          audienceMode: 'all_customers',
          title: 'کاهش قیمت گروهی محصولات فروشگاه',
          message: `قیمت ${toPersianDigits(res.updatedCount)} محصول در فروشگاه موبایل امیر کاهش یافت.`,
          link: '/products',
        });
      }
      pushToast({
        tone: 'success',
        title: successTitle,
        description: `${toPersianDigits(res.updatedCount)} محصول به‌روزرسانی شد.`,
      });
      setSelectedIds([]);
      setBulkPriceOpen(false);
      setBulkCatOpen(false);
      await loadProducts(true);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: isEndpointUnsupportedError(err)
          ? 'عملیات گروهی در سرور فعال نیست'
          : 'خطا در اجرای عملیات گروهی',
        description: isEndpointUnsupportedError(err)
          ? 'مسیر /api/admin/products/bulk هنوز در بک‌اند پیاده‌سازی نشده است.'
          : err instanceof ApiError
            ? err.message
            : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setBulkBusy(false);
    }
  };

  const handleExportCsv = (onlySelected = false) => {
    const source = onlySelected
      ? safeItems.filter((p) => selectedIds.includes(p.id))
      : safeItems;
    if (source.length === 0) return;
    const csv = buildCsv(
      [
        'شناسه',
        'نام فارسی',
        'نام انگلیسی',
        'برند',
        'دسته‌بندی',
        'قیمت (تومان)',
        'موجودی',
        'وضعیت انبار',
        'وضعیت انتشار',
      ],
      source.map((p) => [
        p.id,
        p.nameFa,
        p.nameEn,
        p.brand,
        CATEGORY_LABELS[p.category] || p.category || '—',
        p.price,
        p.stockCount,
        p.inStock && p.stockCount > 0 ? 'موجود' : 'ناموجود',
        p.isPublished ? 'منتشرشده' : 'پیش‌نویس',
      ])
    );
    downloadCsvFile(onlySelected ? 'ams-products-selected.csv' : 'ams-products.csv', csv);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111315]">مدیریت محصولات و کاتالوگ</h1>
          <p className="mt-1 text-xs text-[#52565e]">
            ویرایش سریع قیمت و موجودی در جدول یا مدیریت کامل مشخصات فنی، رنگ و تنوع‌ها
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/brands')}
            icon={<Award className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            مدیریت برندها
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadProducts(true)}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={safeItems.length === 0}
            onClick={() => handleExportCsv(false)}
            icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            خروجی CSV
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => navigate('/products/new')}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            افزودن محصول
          </Button>
        </div>
      </div>

      {/* Filters Toolbar */}
      <Card padding="sm">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c818c]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="جستجو با نام فارسی، انگلیسی، مدل، شناسه یا کد SKU تنوع"
                aria-label="جستجوی محصول"
                className="w-full h-9 pr-9 pl-8 rounded-lg border border-black/[0.14] bg-[#f6f6f7] text-xs text-[#111315] placeholder:text-[#7c818c] focus:bg-white focus:outline-none focus:border-[#0f49bd]"
              />
              {search && (
                <button
                  type="button"
                  aria-label="پاک کردن عبارت جستجو"
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                  className="absolute left-2 top-1/2 -translate-y-1/2 h-5 w-5 inline-flex items-center justify-center rounded text-[#7c818c] hover:text-[#111315]"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              aria-label="فیلتر دسته‌بندی"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as ProductCategoryId | 'all');
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه دسته‌بندی‌ها</option>
              {(categoriesList.length > 0
                ? categoriesList.map((c) => ({ value: c.slug, label: c.label }))
                : Object.entries(CATEGORY_LABELS).map(([k, label]) => ({ value: k, label }))
              ).map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              aria-label="فیلتر برند"
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value as BrandId | 'all');
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه برندها</option>
              {(brandsList.length > 0
                ? brandsList.map((b) => ({ value: b.name, label: b.labelFa || b.name }))
                : BRAND_OPTIONS.map((b) => ({ value: b, label: b }))
              ).map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>

            <select
              aria-label="فیلتر موجودی"
              value={stock}
              onChange={(e) => {
                setStock(e.target.value as StockFilter);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه وضعیت‌های موجودی</option>
              <option value="in_stock">موجود</option>
              <option value="low_stock">کم‌موجود</option>
              <option value="out_of_stock">ناموجود</option>
            </select>

            <select
              aria-label="فیلتر وضعیت انتشار"
              value={publishFilter}
              onChange={(e) => {
                setPublishFilter(e.target.value as ProductPublishFilter);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="all">همه وضعیت‌های انتشار</option>
              <option value="published">منتشرشده</option>
              <option value="draft">پیش‌نویس</option>
            </select>

            <select
              aria-label="مرتب‌سازی محصولات"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortFilter);
                setPage(1);
              }}
              className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="newest">جدیدترین</option>
              <option value="bestselling">پرفروش‌ترین</option>
              <option value="price_asc">ارزان‌ترین</option>
              <option value="price_desc">گران‌ترین</option>
              <option value="stock_asc">کمترین موجودی</option>
            </select>

            {(() => {
              const extraCount =
                (dealFilter !== 'all' ? 1 : 0) +
                (minPrice !== null && minPrice > 0 ? 1 : 0) +
                (maxPrice !== null && maxPrice > 0 ? 1 : 0) +
                (datePreset !== 'all' || dateFrom || dateTo ? 1 : 0);
              const anyActive =
                Boolean(search.trim()) ||
                category !== 'all' ||
                brand !== 'all' ||
                stock !== 'all' ||
                publishFilter !== 'all' ||
                sort !== 'newest' ||
                extraCount > 0;
              return (
                <>
                  <Button
                    type="button"
                    variant={advancedOpen || extraCount > 0 ? 'secondary' : 'outline'}
                    size="sm"
                    onClick={() => setAdvancedOpen((prev) => !prev)}
                    icon={
                      <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                    }
                  >
                    <span>
                      فیلترهای بیشتر
                      {extraCount > 0 ? ` (${toPersianDigits(extraCount)})` : ''}
                    </span>
                    {advancedOpen ? (
                      <ChevronUp className="h-3.5 w-3.5 mr-1" strokeWidth={1.5} aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 mr-1" strokeWidth={1.5} aria-hidden="true" />
                    )}
                  </Button>

                  {anyActive && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSearch('');
                        setDebouncedSearch('');
                        setCategory('all');
                        setBrand('all');
                        setStock('all');
                        setPublishFilter('all');
                        setDealFilter('all');
                        setMinPrice(null);
                        setMaxPrice(null);
                        setDatePreset('all');
                        setDateFrom('');
                        setDateTo('');
                        setSort('newest');
                        setPage(1);
                      }}
                      icon={<RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                    >
                      حذف فیلترها
                    </Button>
                  )}
                </>
              );
            })()}
          </div>

          {advancedOpen && (
            <div className="pt-3 border-t border-black/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div>
                <label
                  htmlFor="prod-deal-filter"
                  className="block text-[11px] font-medium text-[#52565e] mb-1"
                >
                  برچسب و پیشنهاد ویژه
                </label>
                <select
                  id="prod-deal-filter"
                  value={dealFilter}
                  onChange={(e) => {
                    setDealFilter(e.target.value as ProductDealFilter);
                    setPage(1);
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  <option value="all">همه محصولات</option>
                  <option value="discounted">دارای تخفیف</option>
                  <option value="featured_deal">پیشنهاد شگفت‌انگیز</option>
                  <option value="featured">برگزیده صفحه اصلی</option>
                  <option value="popular">محبوب‌ترین‌ها</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="prod-min-price"
                  className="block text-[11px] font-medium text-[#52565e] mb-1"
                >
                  حداقل قیمت (تومان)
                </label>
                <PriceInput
                  id="prod-min-price"
                  value={minPrice}
                  onChange={(val) => {
                    setMinPrice(val);
                    setPage(1);
                  }}
                  placeholder="مثلاً ۵٬۰۰۰٬۰۰۰"
                />
              </div>

              <div>
                <label
                  htmlFor="prod-max-price"
                  className="block text-[11px] font-medium text-[#52565e] mb-1"
                >
                  حداکثر قیمت (تومان)
                </label>
                <PriceInput
                  id="prod-max-price"
                  value={maxPrice}
                  onChange={(val) => {
                    setMaxPrice(val);
                    setPage(1);
                  }}
                  placeholder="مثلاً ۱۵۰٬۰۰۰٬۰۰۰"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label
                    htmlFor="prod-date-preset"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    بازه زمانی ثبت
                  </label>
                  <select
                    id="prod-date-preset"
                    value={datePreset}
                    onChange={(e) => {
                      const next = e.target.value as DateRangePreset;
                      setDatePreset(next);
                      if (next !== 'custom') {
                        setDateFrom('');
                        setDateTo('');
                      }
                      setPage(1);
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  >
                    <option value="all">همه زمان‌ها</option>
                    <option value="today">امروز</option>
                    <option value="yesterday">دیروز</option>
                    <option value="last_7_days">۷ روز اخیر</option>
                    <option value="last_30_days">۳۰ روز اخیر</option>
                    <option value="this_month">این ماه (شمسی)</option>
                    <option value="prev_month">ماه گذشته (شمسی)</option>
                    <option value="custom">بازه دلخواه</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="prod-date-from"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    از تاریخ
                  </label>
                  <input
                    id="prod-date-from"
                    type="date"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setDatePreset('custom');
                      setPage(1);
                    }}
                    className="w-full h-9 px-2 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                  {dateFrom && (
                    <p className="mt-1 text-[10px] text-[#52565e] tabular-nums-fa">
                      {formatGregorianKeyToJalali(dateFrom)}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="prod-date-to"
                    className="block text-[11px] font-medium text-[#52565e] mb-1"
                  >
                    تا تاریخ
                  </label>
                  <input
                    id="prod-date-to"
                    type="date"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setDatePreset('custom');
                      setPage(1);
                    }}
                    className="w-full h-9 px-2 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                  {dateTo && (
                    <p className="mt-1 text-[10px] text-[#52565e] tabular-nums-fa">
                      {formatGregorianKeyToJalali(dateTo)}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <Card padding="sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-medium text-[#111315]">
              <CheckSquare className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
              <span className="tabular-nums-fa">
                {toPersianDigits(selectedIds.length)} محصول انتخاب شده است
              </span>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="text-[11px] text-[#52565e] hover:text-[#111315] underline"
              >
                لغو انتخاب
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={bulkBusy}
                onClick={() =>
                  void executeBulkAction(
                    { productIds: selectedIds, action: 'publish' },
                    'انتشار گروهی محصولات'
                  )
                }
                icon={<Eye className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                انتشار گروهی
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                loading={bulkBusy}
                onClick={() =>
                  void executeBulkAction(
                    { productIds: selectedIds, action: 'unpublish' },
                    'خروج گروهی از انتشار'
                  )
                }
                icon={<EyeOff className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                تبدیل به پیش‌نویس
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={bulkBusy}
                onClick={() => setBulkPriceOpen(true)}
                icon={<Percent className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                تغییر قیمت گروهی
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkBusy}
                onClick={() => setBulkCatOpen(true)}
                icon={<FolderTree className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                تغییر دسته‌بندی
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleExportCsv(true)}
                icon={<Download className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                CSV موارد منتخب
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Products Table */}
      <Card padding="md">
        {loading ? (
          <LoadingSkeleton rows={6} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadProducts(true)} />
        ) : safeItems.length === 0 ? (
          <EmptyState
            title="محصولی با این فیلترها یافت نشد"
            description="عبارت جستجو یا فیلترهای دسته‌بندی را تغییر دهید یا محصول جدیدی اضافه کنید."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/products/new')}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                افزودن محصول
              </Button>
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse">
                <thead>
                  <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                    <th className="py-3 px-3 w-10">
                      <input
                        type="checkbox"
                        aria-label="انتخاب همه محصولات صفحه"
                        checked={allCurrentSelected}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
                      />
                    </th>
                    <th className="py-3 px-3">محصول</th>
                    <th className="py-3 px-3">دسته و برند</th>
                    <th className="py-3 px-3">قیمت فروش</th>
                    <th className="py-3 px-3">موجودی انبار</th>
                    <th className="py-3 px-3">وضعیت</th>
                    <th className="py-3 px-3 text-left">عملیات و ویرایش</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06] text-xs">
                  {safeItems.map((product) => (
                    <tr
                      key={product.id}
                      className={`hover:bg-[#f7f8fa] transition-colors duration-150 ${
                        selectedIds.includes(product.id) ? 'bg-[#eef3fc]/40' : ''
                      }`}
                    >
                      <td className="py-3 px-3">
                        <input
                          type="checkbox"
                          aria-label={`انتخاب ${product.nameFa}`}
                          checked={selectedIds.includes(product.id)}
                          onChange={() => toggleSelectRow(product.id)}
                          className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
                        />
                      </td>
                      <td className={`${preferences.compactRows ? 'py-2' : 'py-3.5'} px-3`}>
                        <div className="flex items-center gap-3 min-w-[240px]">
                          <ProductThumb src={product.image} alt={product.nameFa} />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111315] truncate max-w-xs">
                              {product.nameFa}
                            </p>
                            <p className="mt-0.5 text-[11px] font-mono text-[#52565e] truncate max-w-xs" dir="ltr">
                              {product.nameEn}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[#52565e]">
                        <p className="font-medium text-[#111315]">{product.brand}</p>
                        <p className="text-[11px]">{CATEGORY_LABELS[product.category] || product.category || '—'}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                        <p className="font-semibold text-[#111315]">{formatToman(product.price)}</p>
                        <p className="text-[10px] text-[#7c818c]">
                          {formatTomanWords(product.price)}
                        </p>
                        {product.originalPrice && product.originalPrice > product.price && (
                          <p className="text-[11px] text-[#7c818c] line-through">
                            {formatToman(product.originalPrice, false)}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-semibold text-[#111315] tabular-nums-fa">
                        {toPersianDigits(product.stockCount)} عدد
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <StockStatusTag
                            inStock={product.inStock}
                            stockCount={product.stockCount}
                            lowThreshold={preferences.lowStockThreshold}
                          />
                          {!product.isPublished && <StatusTag tone="neutral">پیش‌نویس</StatusTag>}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-left">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailProduct(product)}
                            aria-label={`مشاهده جزئیات ${product.nameFa}`}
                            title="مشاهده جزئیات"
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#f1f2f4] hover:text-[#111315] transition-colors duration-150"
                          >
                            <Eye className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setQuickEditProduct(product)}
                            aria-label={`ویرایش سریع ${product.nameFa}`}
                            icon={<Zap className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                          >
                            ویرایش سریع
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openFullEdit(product)}
                            aria-label={`ویرایش کامل ${product.nameFa}`}
                            icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                          >
                            ویرایش کامل
                          </Button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            aria-label={`حذف ${product.nameFa}`}
                            title="حذف محصول"
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#fef3f2] hover:text-[#b42318] transition-colors duration-150"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={pageSize}
              onPageChange={setPage}
              pageSizeOptions={[12, 24, 48]}
              onPageSizeChange={(nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              }}
            />
          </>
        )}
      </Card>

      <QuickEditProductModal
        product={quickEditProduct}
        onClose={() => setQuickEditProduct(null)}
        onSave={handleQuickSaveProduct}
        onOpenFullEdit={openFullEdit}
      />

      <ProductDetailDrawer
        product={detailProduct}
        lowStockThreshold={preferences.lowStockThreshold}
        onClose={() => setDetailProduct(null)}
        onQuickEdit={(prod) => setQuickEditProduct(prod)}
        onEdit={openFullEdit}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="حذف محصول از کاتالوگ"
        description={`آیا از حذف محصول «${deleteTarget?.nameFa || ''}» اطمینان دارید؟ این عملیات در گزارش رویدادها ثبت خواهد شد.`}
        confirmLabel="حذف محصول"
      />

      {/* Bulk Price Adjust Modal */}
      <Modal
        open={bulkPriceOpen}
        onClose={() => setBulkPriceOpen(false)}
        title="تغییر قیمت گروهی محصولات"
        subtitle={`اعمال تغییر قیمت برای ${toPersianDigits(selectedIds.length)} محصول انتخاب‌شده`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkPriceOpen(false)}
              disabled={bulkBusy}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={bulkBusy}
              disabled={bulkBusy || bulkPriceValue === 0}
              onClick={() =>
                void executeBulkAction(
                  bulkPriceMode === 'percent'
                    ? {
                        productIds: selectedIds,
                        action: 'adjust_price_percent',
                        percentDelta: bulkPriceValue,
                      }
                    : {
                        productIds: selectedIds,
                        action: 'adjust_price_fixed',
                        amountDeltaToman: bulkPriceValue,
                      },
                  'به‌روزرسانی گروهی قیمت‌ها'
                )
              }
            >
              اعمال تغییر قیمت
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label htmlFor="bulk-price-mode" className="block text-xs font-medium text-[#111315] mb-1.5">
              نوع تغییر قیمت
            </label>
            <select
              id="bulk-price-mode"
              value={bulkPriceMode}
              onChange={(e) => {
                const nextMode = e.target.value as 'percent' | 'fixed';
                setBulkPriceMode(nextMode);
                setBulkPriceValue(nextMode === 'percent' ? 5 : 500_000);
              }}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="percent">درصدی (مثبت برای افزایش، منفی برای کاهش)</option>
              <option value="fixed">مبلغ ثابت به تومان (مثبت یا منفی)</option>
            </select>
          </div>

          <div>
            <label htmlFor="bulk-price-val" className="block text-xs font-medium text-[#111315] mb-1.5">
              {bulkPriceMode === 'percent' ? 'درصد تغییر (مثال: 5 یا -10)' : 'مبلغ تغییر (تومان)'}
            </label>
            {bulkPriceMode === 'percent' ? (
              <input
                id="bulk-price-val"
                type="number"
                dir="ltr"
                value={bulkPriceValue}
                onChange={(e) => setBulkPriceValue(Number(toEnglishDigits(e.target.value)) || 0)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            ) : (
              <PriceInput
                id="bulk-price-val"
                allowNegative
                value={bulkPriceValue}
                onChange={(val) => setBulkPriceValue(val ?? 0)}
                placeholder="مثلاً ۵۰۰٬۰۰۰ یا -۵۰۰٬۰۰۰"
                hint="برای کاهش قیمت، علامت منفی (-) را پیش از عدد وارد کنید."
              />
            )}
          </div>
        </div>
      </Modal>

      {/* Bulk Category Change Modal */}
      <Modal
        open={bulkCatOpen}
        onClose={() => setBulkCatOpen(false)}
        title="تغییر دسته‌بندی گروهی"
        subtitle={`انتقال ${toPersianDigits(selectedIds.length)} محصول به دسته‌بندی جدید`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setBulkCatOpen(false)}
              disabled={bulkBusy}
            >
              انصراف
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={bulkBusy}
              onClick={() => {
                const matched = categoriesList.find((c) => c.slug === bulkCategorySlug);
                void executeBulkAction(
                  {
                    productIds: selectedIds,
                    action: 'set_category',
                    category: bulkCategorySlug,
                    categoryId: matched?.id ?? null,
                  },
                  'تغییر دسته‌بندی گروهی'
                );
              }}
            >
              ثبت تغییر دسته‌بندی
            </Button>
          </>
        }
      >
        <div>
          <label htmlFor="bulk-cat-sel" className="block text-xs font-medium text-[#111315] mb-1.5">
            دسته‌بندی مقصد
          </label>
          <select
            id="bulk-cat-sel"
            value={bulkCategorySlug}
            onChange={(e) => setBulkCategorySlug(e.target.value)}
            className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          >
            {(categoriesList.length > 0
              ? categoriesList.map((c) => ({ value: c.slug, label: c.label }))
              : Object.entries(CATEGORY_LABELS).map(([k, label]) => ({ value: k, label }))
            ).map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </Modal>
    </div>
  );
}
