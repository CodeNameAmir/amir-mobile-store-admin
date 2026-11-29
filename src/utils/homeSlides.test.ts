import test from 'node:test';
import assert from 'node:assert/strict';
import type { HomeHeroSlideDTO, Product } from '../types/admin';
import {
  applyProductAutofillToSlideForm,
  buildHomeSlidePayload,
  createEmptySlideForm,
  hasSlideOrderChanged,
  moveHomeSlideByStep,
  reorderHomeSlides,
  resolveSlidePreviewDisplay,
  slideToFormState,
  sortHomeSlides,
  validateHomeHeroSlideInput,
} from './homeSlides';

function makeSlide(overrides: Partial<HomeHeroSlideDTO> = {}): HomeHeroSlideDTO {
  return {
    id: 'slide-1',
    badge: 'پرچمدار اپل',
    title: 'iPhone 18 Pro Max',
    subtitle: 'نسخه ZAA با رجیستری قانونی',
    ctaLabel: 'خرید گوشی',
    ctaHref: '/product/iphone-18-pro-max',
    secondaryLabel: 'همه گوشی‌ها',
    secondaryHref: '/catalog?cat=phones',
    image: '',
    captionTitle: 'iPhone 18 Pro Max',
    captionSub: '',
    sortOrder: 1,
    isActive: true,
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-iphone-18',
    slug: 'iphone-18-pro-max-zaa-256',
    nameFa: 'آیفون ۱۸ پرو مکس ۲۵۶ گیگابایت',
    nameEn: 'iPhone 18 Pro Max',
    brand: 'Apple',
    category: 'phones',
    price: 125_000_000,
    originalPrice: 138_000_000,
    discountPercent: 9,
    inStock: true,
    stockCount: 8,
    expressDelivery: true,
    warranty: '۱۸ ماهه امیر سرویس',
    rating: 4.9,
    reviewCount: 24,
    recommendPercent: 98,
    image: 'https://cdn.example.com/iphone18.jpg',
    images: ['https://cdn.example.com/iphone18.jpg'],
    colorLabel: 'تیتانیوم صحرایی',
    colors: [],
    storageOptions: [],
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
    isPublished: true,
    isFeatured: true,
    salesRank: 1,
    releaseOrder: 1,
    ...overrides,
  };
}

test('sortHomeSlides and reorderHomeSlides / moveHomeSlideByStep resequence sortOrder cleanly', () => {
  const s1 = makeSlide({ id: 's1', title: 'اول', sortOrder: 3 });
  const s2 = makeSlide({ id: 's2', title: 'دوم', sortOrder: 1 });
  const s3 = makeSlide({ id: 's3', title: 'سوم', sortOrder: 2 });

  const sorted = sortHomeSlides([s1, s2, s3]);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['s2', 's3', 's1']
  );

  const movedUp = moveHomeSlideByStep(sorted, 's1', 'up');
  assert.deepEqual(
    movedUp.map((s) => ({ id: s.id, sortOrder: s.sortOrder })),
    [
      { id: 's2', sortOrder: 1 },
      { id: 's1', sortOrder: 2 },
      { id: 's3', sortOrder: 3 },
    ]
  );

  assert.equal(hasSlideOrderChanged(sorted, movedUp), true);
  assert.equal(hasSlideOrderChanged(sorted, sortHomeSlides([s1, s2, s3])), false);

  const dragged = reorderHomeSlides(movedUp, 2, 0);
  assert.deepEqual(
    dragged.map((s) => ({ id: s.id, sortOrder: s.sortOrder })),
    [
      { id: 's3', sortOrder: 1 },
      { id: 's2', sortOrder: 2 },
      { id: 's1', sortOrder: 3 },
    ]
  );
});

test('resolveSlidePreviewDisplay inherits image, discountBadge, and live price captionSub from linked product when empty', () => {
  const product = makeProduct();
  const productsMap = new Map<string, Product>([[product.id, product]]);

  const inheritedSlide = makeSlide({
    productId: product.id,
    image: '',
    discountBadge: '',
    captionSub: '',
  });
  const inherited = resolveSlidePreviewDisplay(inheritedSlide, productsMap);

  assert.equal(inherited.linkedProduct?.id, product.id);
  assert.equal(inherited.resolvedImage, 'https://cdn.example.com/iphone18.jpg');
  assert.equal(inherited.isImageInherited, true);
  assert.equal(inherited.resolvedDiscountBadge, '۹٪ تخفیف');
  assert.equal(inherited.isDiscountInherited, true);
  assert.equal(inherited.isCaptionSubAutoPrice, true);
  assert.equal(inherited.resolvedCaptionSub, 'شروع از ۱۲۵٬۰۰۰٬۰۰۰ تومان');

  const explicitSlide = makeSlide({
    productId: product.id,
    image: 'https://cdn.example.com/custom-banner.jpg',
    discountBadge: 'فروش ویژه',
    captionSub: 'تحویل ۳ ساعته در تهران',
  });
  const explicit = resolveSlidePreviewDisplay(explicitSlide, productsMap);

  assert.equal(explicit.resolvedImage, 'https://cdn.example.com/custom-banner.jpg');
  assert.equal(explicit.isImageInherited, false);
  assert.equal(explicit.resolvedDiscountBadge, 'فروش ویژه');
  assert.equal(explicit.isDiscountInherited, false);
  assert.equal(explicit.isCaptionSubAutoPrice, false);
  assert.equal(explicit.resolvedCaptionSub, 'تحویل ۳ ساعته در تهران');
});

test('validateHomeHeroSlideInput enforces required title, valid sortOrder, and link prefixes', () => {
  const invalid = validateHomeHeroSlideInput({
    title: ' ',
    sortOrder: 0,
    ctaHref: 'javascript:alert(1)',
    secondaryHref: 'catalog',
    image: 'ftp://bad-host/img.png',
  });

  assert.ok(invalid.title);
  assert.ok(invalid.sortOrder);
  assert.ok(invalid.ctaHref);
  assert.ok(invalid.secondaryHref);
  assert.ok(invalid.image);

  const valid = validateHomeHeroSlideInput({
    title: 'پرچمداران جدید سامسونگ',
    sortOrder: 1,
    ctaHref: '/product/galaxy-s26-ultra',
    secondaryHref: '/catalog?brand=Samsung',
    image: '',
  });
  assert.deepEqual(valid, {});
});

test('applyProductAutofillToSlideForm and buildHomeSlidePayload format fields properly', () => {
  const product = makeProduct();
  const baseForm = createEmptySlideForm(2);
  const filled = applyProductAutofillToSlideForm(product, baseForm);

  assert.equal(filled.productId, product.id);
  assert.equal(filled.ctaHref, '/product/iphone-18-pro-max-zaa-256');
  assert.equal(filled.ctaLabel, 'خرید iPhone 18 Pro Max');
  assert.equal(filled.captionTitle, product.nameFa);
  assert.equal(filled.image, '');
  assert.equal(filled.captionSub, '');

  const payload = buildHomeSlidePayload(filled);
  assert.equal(payload.title, product.nameFa);
  assert.equal(payload.sortOrder, 2);
  assert.equal(payload.isActive, true);

  const roundTrip = slideToFormState(makeSlide({ id: 'x', productId: 'p-1', sortOrder: 4 }));
  assert.equal(roundTrip.productId, 'p-1');
  assert.equal(roundTrip.sortOrder, 4);
});
