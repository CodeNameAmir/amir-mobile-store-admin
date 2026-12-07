import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultStoreSettings,
  formatStorePricePreview,
  isSafeStoreUrl,
  isValidJalaliDate,
  syncDerivedRootFields,
  validateStoreBannerInput,
  validateStoreSettings,
} from './storeSettings';

test('createDefaultStoreSettings and syncDerivedRootFields keep root mirrors synchronized', () => {
  const defaults = createDefaultStoreSettings();
  assert.equal(defaults.supportPhone, defaults.contact.phone);
  assert.equal(defaults.freeShippingThreshold, defaults.checkout.freeShippingThreshold);
  assert.equal(defaults.announcementText, defaults.messages.announcementText);
  assert.equal(defaults.checkout.paymentMethods.length, 3);
  assert.equal(defaults.checkout.shippingMethods.length, 3);

  const modified = {
    ...defaults,
    contact: { ...defaults.contact, phone: '021-44556677' },
    checkout: { ...defaults.checkout, freeShippingThreshold: 7_500_000 },
    messages: { ...defaults.messages, announcementText: 'ارسال رایگان جشنواره' },
  };
  const synced = syncDerivedRootFields(modified);
  assert.equal(synced.supportPhone, '021-44556677');
  assert.equal(synced.freeShippingThreshold, 7_500_000);
  assert.equal(synced.announcementText, 'ارسال رایگان جشنواره');
});

test('isSafeStoreUrl blocks dangerous schemes and accepts valid paths, https, and safe data images', () => {
  assert.equal(isSafeStoreUrl('/catalog?category=phones'), true);
  assert.equal(isSafeStoreUrl('https://codenameamir.ir/logo.png'), true);
  assert.equal(isSafeStoreUrl('http://localhost:3000/test.png'), true);

  assert.equal(isSafeStoreUrl('javascript:alert(1)'), false);
  assert.equal(isSafeStoreUrl('JAVASCRIPT:void(0)'), false);
  assert.equal(isSafeStoreUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeStoreUrl('//evil.example.com/steal.png'), false);
  assert.equal(isSafeStoreUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeStoreUrl('data:image/svg+xml;base64,PHN2Zz4='), false);

  assert.equal(
    isSafeStoreUrl('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==', { allowDataImage: true }),
    true
  );
  assert.equal(
    isSafeStoreUrl('data:image/x-icon;base64,AAABAAEAEBAAAA==', { allowFaviconData: true }),
    true
  );
});

test('isValidJalaliDate validates YYYY/MM/DD Persian and English digit formats', () => {
  assert.equal(isValidJalaliDate('1405/01/01'), true);
  assert.equal(isValidJalaliDate('۱۴۰۵/۱۲/۲۹'), true);
  assert.equal(isValidJalaliDate('1405-03-14'), true);
  assert.equal(isValidJalaliDate('2026/01/01'), false);
  assert.equal(isValidJalaliDate('1405/13/01'), false);
  assert.equal(isValidJalaliDate('1405/01/32'), false);
  assert.equal(isValidJalaliDate('invalid'), false);
});

test('formatStorePricePreview renders all 4 display units and fa/en numeral modes accurately', () => {
  assert.equal(
    formatStorePricePreview(32_500_000, {
      currencyCode: 'IRT',
      currencyLabel: 'تومان',
      priceDisplayUnit: 'toman',
      priceDisplaySuffix: 'تومان',
      defaultNumeralMode: 'fa',
    }),
    '۳۲٬۵۰۰٬۰۰۰ تومان'
  );

  assert.equal(
    formatStorePricePreview(32_500_000, {
      currencyCode: 'IRT',
      currencyLabel: 'تومان',
      priceDisplayUnit: 'thousand_toman',
      priceDisplaySuffix: 'هزار تومان',
      defaultNumeralMode: 'en',
    }),
    '32,500 هزار تومان'
  );

  assert.equal(
    formatStorePricePreview(32_500_000, {
      currencyCode: 'IRT',
      currencyLabel: 'تومان',
      priceDisplayUnit: 'million_toman',
      priceDisplaySuffix: 'میلیون تومان',
      defaultNumeralMode: 'fa',
    }),
    '۳۲٫۵ میلیون تومان'
  );

  assert.equal(
    formatStorePricePreview(32_500_000, {
      currencyCode: 'IRR',
      currencyLabel: 'ریال',
      priceDisplayUnit: 'rial',
      priceDisplaySuffix: 'ریال',
      defaultNumeralMode: 'en',
    }),
    '325,000,000 ریال'
  );
});

test('validateStoreSettings catches cross-tab validation errors and aggregates per-tab counts', () => {
  const defaults = createDefaultStoreSettings();
  const validRes = validateStoreSettings(defaults);
  assert.equal(Object.keys(validRes.errors).length, 0);

  const invalid = {
    ...defaults,
    identity: { ...defaults.identity, storeName: 'ا', logoUrl: 'javascript:alert(1)' },
    contact: { ...defaults.contact, email: 'bad-email' },
    currencyAndTax: {
      ...defaults.currencyAndTax,
      tax: { ...defaults.currencyAndTax.tax, enabled: true, ratePercent: 75, labelFa: '' },
    },
    homepage: { ...defaults.homepage, heroAutoplaySeconds: 25 },
    maintenance: { ...defaults.maintenance, enabled: true, title: '' },
  };
  const res = validateStoreSettings(invalid);
  assert.equal(res.tabErrors.identity, 2);
  assert.equal(res.tabErrors.contact, 1);
  assert.equal(res.tabErrors.currency, 2);
  assert.equal(res.tabErrors.storefront, 1);
  assert.equal(res.tabErrors.seo_maintenance, 1);
});

test('validateStoreBannerInput requires title, safe imageUrl, safe linkUrl, and non-negative sortOrder', () => {
  const bad = validateStoreBannerInput({
    title: 'ا',
    subtitle: '',
    imageUrl: 'javascript:alert(1)',
    linkUrl: '//bad.site',
    ctaLabel: 'خرید',
    placement: 'home_middle',
    sortOrder: -1,
    isActive: true,
    badgeText: '',
  });
  assert.ok(bad.title);
  assert.ok(bad.imageUrl);
  assert.ok(bad.linkUrl);
  assert.ok(bad.sortOrder);

  const good = validateStoreBannerInput({
    title: 'جشنواره فروش آیفون',
    subtitle: 'تخفیف ویژه',
    imageUrl: 'https://cdn.codenameamir.ir/banners/iphone.webp',
    linkUrl: '/catalog?brand=apple',
    ctaLabel: 'مشاهده',
    placement: 'top_bar',
    sortOrder: 1,
    isActive: true,
    badgeText: 'جدید',
  });
  assert.equal(Object.keys(good).length, 0);
});
