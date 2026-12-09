import test from 'node:test';
import assert from 'node:assert/strict';
import type { Product } from '../types/admin';
import {
  filterAndSortProducts,
  matchesProductFilters,
  matchesProductSearch,
  matchesProductStockFilter,
} from './productFilters';
import {
  paginateSlice,
  parseCustomDateInputToGregorianKey,
  resolveDateRangeBounds,
} from './dateRangeFilters';
import { collectAllPaginatedItems } from './paginatedCollector';

function makeSampleProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'iphone-16-pro',
    slug: 'iphone-16-pro',
    nameFa: 'آیفون ۱۶ پرو',
    nameEn: 'iPhone 16 Pro',
    modelName: 'A3293',
    brand: 'Apple',
    brandId: 'apple',
    category: 'phones',
    categoryId: 'phones',
    price: 89_000_000,
    originalPrice: 92_000_000,
    discountPercent: 3,
    stockCount: 8,
    inStock: true,
    expressDelivery: true,
    isPublished: true,
    isFeatured: true,
    isFeaturedDeal: false,
    isPopular: true,
    warranty: '۱۸ ماهه',
    recommendPercent: 95,
    image: '',
    images: [],
    colors: [],
    storageOptions: [],
    colorLabel: 'مشکی',
    specs: {
      display: '',
      displayDetails: '',
      chipset: '',
      chipsetDetails: '',
      camera: '',
      cameraDetails: '',
      battery: '',
      batteryDetails: '',
      storageDefault: '',
      ram: '',
      os: '',
    },
    customSpecs: [],
    rating: 4.9,
    reviewCount: 18,
    salesRank: 1,
    releaseOrder: 10,
    badgeText: 'پرچم‌دار',
    variants: [
      {
        id: 'v-1',
        productId: 'iphone-16-pro',
        sku: 'APL-16PRO-256-BLK',
        partNumber: 'ZA/A',
        colorNameFa: 'مشکی تیتانیوم',
        storage: '256GB',
        priceToman: 89_000_000,
        isPublished: true,
        availableStock: 8,
      },
    ],
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-08T10:00:00Z',
    ...overrides,
  };
}

test('matchesProductSearch matches Persian/English names, ID, slug, and variant SKU/part number', () => {
  const prod = makeSampleProduct();
  assert.equal(matchesProductSearch(prod, 'آیفون ۱۶'), true);
  assert.equal(matchesProductSearch(prod, 'iphone 16'), true);
  assert.equal(matchesProductSearch(prod, 'APL-16PRO-256-BLK'), true);
  assert.equal(matchesProductSearch(prod, 'ZA/A'), true);
  assert.equal(matchesProductSearch(prod, 'Samsung'), false);
});

test('matchesProductStockFilter and matchesProductFilters enforce stock, publish, deal, price, and date range', () => {
  const inStockProd = makeSampleProduct({ id: 'p-1', stockCount: 12, price: 45_000_000 });
  const lowStockProd = makeSampleProduct({
    id: 'p-2',
    nameFa: 'گلکسی S25',
    brand: 'Samsung',
    brandId: 'samsung',
    stockCount: 3,
    price: 62_000_000,
    discountPercent: 0,
    originalPrice: undefined,
    isFeatured: false,
    isPublished: false,
    createdAt: '2026-11-10T10:00:00Z',
    updatedAt: '2026-11-10T10:00:00Z',
  });
  const outStockProd = makeSampleProduct({
    id: 'p-3',
    stockCount: 0,
    inStock: false,
    price: 20_000_000,
  });

  assert.equal(matchesProductStockFilter(inStockProd, 'in_stock', 5), true);
  assert.equal(matchesProductStockFilter(lowStockProd, 'low_stock', 5), true);
  assert.equal(matchesProductStockFilter(outStockProd, 'out_of_stock', 5), true);

  assert.equal(
    matchesProductFilters(lowStockProd, {
      brand: 'samsung',
      publishStatus: 'draft',
      minPrice: 50_000_000,
      maxPrice: 70_000_000,
      datePreset: 'custom',
      dateFrom: '2026-11-01',
      dateTo: '2026-11-15',
    }),
    true
  );

  const sortedByPrice = filterAndSortProducts([inStockProd, lowStockProd, outStockProd], {
    sort: 'price_desc',
  });
  assert.deepEqual(
    sortedByPrice.map((p) => p.id),
    ['p-2', 'p-1', 'p-3']
  );
});

test('dateRangeFilters supports Jalali custom inputs, presets, and paginateSlice splits 18 items into 12 + 6', () => {
  const key = parseCustomDateInputToGregorianKey('۱۴۰۵/۰۹/۱۸');
  assert.equal(key, '2026-12-09');

  const now = new Date('2026-12-09T12:00:00+03:30');
  const todayBounds = resolveDateRangeBounds('today', undefined, undefined, now);
  assert.deepEqual(todayBounds, { fromKey: '2026-12-09', toKey: '2026-12-09' });

  const yesterdayBounds = resolveDateRangeBounds('yesterday', undefined, undefined, now);
  assert.deepEqual(yesterdayBounds, { fromKey: '2026-12-08', toKey: '2026-12-08' });

  const eighteenItems = Array.from({ length: 18 }, (_, i) => `item-${i + 1}`);
  const page1 = paginateSlice(eighteenItems, 1, 12);
  const page2 = paginateSlice(eighteenItems, 2, 12);

  assert.equal(page1.items.length, 12);
  assert.equal(page1.total, 18);
  assert.equal(page1.totalPages, 2);
  assert.equal(page2.items.length, 6);
  assert.equal(page2.page, 2);
});

test('collectAllPaginatedItems deduplicates and stops early when backend ignores page parameter', async () => {
  let fetchCalls = 0;
  const rows = [
    { id: 'o-1' },
    { id: 'o-2' },
    { id: 'o-3' },
  ];

  const collected = await collectAllPaginatedItems(
    async () => {
      fetchCalls += 1;
      return {
        items: rows,
        total: 30,
        page: 1,
        pageSize: 3,
        totalPages: 10,
      };
    },
    (row) => row.id
  );

  assert.equal(collected.length, 3);
  assert.equal(fetchCalls, 2);
});

test('collectAllPaginatedItems collects remaining pages when backend caps limit and under-reports totalPages', async () => {
  const allRows = Array.from({ length: 75 }, (_, idx) => ({ id: `o-${idx + 1}` }));
  let fetchCalls = 0;

  const collected = await collectAllPaginatedItems(
    async (page) => {
      fetchCalls += 1;
      const start = (page - 1) * 50;
      return {
        items: allRows.slice(start, start + 50),
        total: 75,
        page,
        pageSize: 100,
        totalPages: 1,
      };
    },
    (row) => row.id
  );

  assert.equal(collected.length, 75);
  assert.equal(fetchCalls, 2);
});

