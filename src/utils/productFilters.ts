import type { BrandId, Product, ProductCategoryId } from '../types/admin';
import {
  matchesDateRange,
  normalizeCodeSearch,
  normalizeSearchText,
  resolveDateRangeBounds,
  resolveRecordDate,
  type DateRangePreset,
} from './dateRangeFilters';

export type ProductStockFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock';
export type ProductPublishFilter = 'all' | 'published' | 'draft';
export type ProductDealFilter =
  | 'all'
  | 'discounted'
  | 'featured'
  | 'featured_deal'
  | 'popular';
export type ProductSortFilter =
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'stock_asc'
  | 'bestselling';

export interface ProductFilterCriteria {
  search?: string;
  category?: ProductCategoryId | 'all';
  brand?: BrandId | 'all';
  stock?: ProductStockFilter;
  lowStockThreshold?: number;
  publishStatus?: ProductPublishFilter;
  dealFilter?: ProductDealFilter;
  minPrice?: number | null;
  maxPrice?: number | null;
  datePreset?: DateRangePreset;
  dateFrom?: string;
  dateTo?: string;
  sort?: ProductSortFilter;
}

export function matchesProductSearch(product: Product, rawQuery: string | undefined): boolean {
  const query = normalizeSearchText(rawQuery);
  if (!query) return true;

  const codeQuery = normalizeCodeSearch(rawQuery);
  const normalizedId = normalizeCodeSearch(product.id);
  const normalizedSlug = normalizeCodeSearch(product.slug);
  if (codeQuery && (normalizedId.includes(codeQuery) || normalizedSlug.includes(codeQuery))) {
    return true;
  }

  const searchableParts: Array<string | null | undefined> = [
    product.id,
    product.slug,
    product.nameFa,
    product.nameEn,
    product.modelName,
    product.brand,
    product.category,
    product.warranty,
    product.badgeText,
    product.colorLabel,
  ];

  if (Array.isArray(product.variants)) {
    for (const v of product.variants) {
      searchableParts.push(v.sku, v.partNumber, v.barcode, v.colorNameFa, v.storage);
    }
  }

  const haystack = searchableParts
    .map((p) => normalizeSearchText(p))
    .filter(Boolean)
    .join(' ');

  const terms = query.split(' ').filter(Boolean);
  return terms.every((term) => haystack.includes(term));
}

export function matchesProductStockFilter(
  product: Product,
  stockFilter: ProductStockFilter | undefined,
  lowStockThreshold = 5
): boolean {
  if (!stockFilter || stockFilter === 'all') return true;
  const threshold = Math.max(1, lowStockThreshold);
  const isAvailable = product.inStock && product.stockCount > 0;
  if (stockFilter === 'out_of_stock') return !isAvailable;
  if (stockFilter === 'low_stock') return isAvailable && product.stockCount <= threshold;
  if (stockFilter === 'in_stock') return isAvailable;
  return true;
}

export function matchesProductFilters(
  product: Product,
  criteria: ProductFilterCriteria,
  now = new Date()
): boolean {
  if (!matchesProductSearch(product, criteria.search)) {
    return false;
  }

  if (criteria.category && criteria.category !== 'all') {
    const targetCat = normalizeSearchText(criteria.category);
    const prodCat = normalizeSearchText(product.category);
    const prodCatId = normalizeSearchText(product.categoryId);
    if (prodCat !== targetCat && prodCatId !== targetCat) return false;
  }

  if (criteria.brand && criteria.brand !== 'all') {
    const targetBrand = normalizeSearchText(criteria.brand);
    const prodBrand = normalizeSearchText(product.brand);
    const prodBrandId = normalizeSearchText(product.brandId);
    if (prodBrand !== targetBrand && prodBrandId !== targetBrand) return false;
  }

  if (!matchesProductStockFilter(product, criteria.stock, criteria.lowStockThreshold ?? 5)) {
    return false;
  }

  if (criteria.publishStatus && criteria.publishStatus !== 'all') {
    if (criteria.publishStatus === 'published' && !product.isPublished) return false;
    if (criteria.publishStatus === 'draft' && product.isPublished) return false;
  }

  if (criteria.dealFilter && criteria.dealFilter !== 'all') {
    if (criteria.dealFilter === 'featured' && !product.isFeatured) return false;
    if (criteria.dealFilter === 'featured_deal' && !product.isFeaturedDeal) return false;
    if (criteria.dealFilter === 'popular' && !product.isPopular) return false;
    if (criteria.dealFilter === 'discounted') {
      const hasDiscount =
        (typeof product.discountPercent === 'number' && product.discountPercent > 0) ||
        (typeof product.originalPrice === 'number' && product.originalPrice > product.price);
      if (!hasDiscount) return false;
    }
  }

  const price = Number.isFinite(product.price) ? product.price : 0;
  if (
    typeof criteria.minPrice === 'number' &&
    Number.isFinite(criteria.minPrice) &&
    criteria.minPrice > 0 &&
    price < criteria.minPrice
  ) {
    return false;
  }
  if (
    typeof criteria.maxPrice === 'number' &&
    Number.isFinite(criteria.maxPrice) &&
    criteria.maxPrice > 0 &&
    price > criteria.maxPrice
  ) {
    return false;
  }

  const preset = criteria.datePreset ?? 'all';
  if (preset !== 'all' || criteria.dateFrom || criteria.dateTo) {
    const bounds = resolveDateRangeBounds(preset, criteria.dateFrom, criteria.dateTo, now);
    if (!matchesDateRange([product.createdAt, product.updatedAt], bounds)) {
      return false;
    }
  }

  return true;
}

export function sortProducts(
  products: ReadonlyArray<Product>,
  sort: ProductSortFilter = 'newest'
): Product[] {
  const list = [...products];
  list.sort((a, b) => {
    if (sort === 'price_asc') {
      return (a.price || 0) - (b.price || 0);
    }
    if (sort === 'price_desc') {
      return (b.price || 0) - (a.price || 0);
    }
    if (sort === 'stock_asc') {
      const sa = a.inStock ? a.stockCount : 0;
      const sb = b.inStock ? b.stockCount : 0;
      return sa - sb;
    }
    if (sort === 'bestselling') {
      const ra = a.salesRank > 0 ? a.salesRank : Number.MAX_SAFE_INTEGER;
      const rb = b.salesRank > 0 ? b.salesRank : Number.MAX_SAFE_INTEGER;
      if (ra !== rb) return ra - rb;
      return (b.reviewCount || 0) - (a.reviewCount || 0);
    }

    const ta = resolveRecordDate([a.createdAt, a.updatedAt])?.getTime() ?? 0;
    const tb = resolveRecordDate([b.createdAt, b.updatedAt])?.getTime() ?? 0;
    if (ta !== tb) return tb - ta;
    return (b.releaseOrder || 0) - (a.releaseOrder || 0);
  });
  return list;
}

export function filterAndSortProducts(
  products: ReadonlyArray<Product>,
  criteria: ProductFilterCriteria,
  now = new Date()
): Product[] {
  const filtered = products.filter((p) => matchesProductFilters(p, criteria, now));
  return sortProducts(filtered, criteria.sort ?? 'newest');
}
