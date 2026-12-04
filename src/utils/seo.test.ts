import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeEntitySeo,
  buildBrandCollectionSchema,
  buildBrandSeoUrl,
  buildBreadcrumbSchema,
  buildCanonicalUrl,
  buildCategorySeoUrl,
  buildOrganizationSchema,
  buildProductSchema,
  buildProductSeoUrl,
  createDefaultSeoGlobalConfig,
  generateSitemapXml,
  matchRedirectRule,
} from './seo';

test('SEO URL builders produce clean canonical URLs for products, categories, and brands', () => {
  const base = 'https://amir-mobile-store.codenameamir.ir';
  assert.equal(
    buildCanonicalUrl('/product/iphone-16-pro/', base),
    'https://amir-mobile-store.codenameamir.ir/product/iphone-16-pro'
  );
  assert.equal(
    buildProductSeoUrl({ id: '1', slug: 'iPhone 16 Pro Max' }, base),
    'https://amir-mobile-store.codenameamir.ir/product/iphone-16-pro-max'
  );
  assert.equal(
    buildCategorySeoUrl({ id: 'phones', slug: 'smartphones' }, base),
    'https://amir-mobile-store.codenameamir.ir/category/smartphones'
  );
  assert.equal(
    buildBrandSeoUrl({ name: 'Apple', slug: 'apple' }, base),
    'https://amir-mobile-store.codenameamir.ir/brand/apple'
  );
});

test('Schema builders generate valid Organization, Product, Review, BreadcrumbList, and Brand JSON-LD', () => {
  const globalCfg = createDefaultSeoGlobalConfig();
  const orgSchema = buildOrganizationSchema(globalCfg.organization);
  assert.equal(orgSchema['@type'], 'MobilePhoneStore');
  assert.equal(orgSchema.name, 'فروشگاه موبایل امیر');

  const productSchema = buildProductSchema(
    {
      id: 'iphone-16-pro',
      slug: 'iphone-16-pro',
      nameFa: 'گوشی آیفون ۱۶ پرو',
      nameEn: 'iPhone 16 Pro',
      brand: 'Apple',
      price: 75_000_000,
      inStock: true,
      stockCount: 5,
      image: 'https://cdn.example.com/iphone.webp',
    },
    {
      reviews: [
        {
          id: 'rev-1',
          productId: 'iphone-16-pro',
          author: 'علی محمدی',
          rating: 5,
          comment: 'کیفیت عالی و ارسال سریع',
          verified: true,
          isApproved: true,
          createdAt: '2026-10-10T10:00:00Z',
        },
        {
          id: 'rev-2',
          productId: 'iphone-16-pro',
          author: 'کاربر تاییدنشده',
          rating: 1,
          comment: 'در انتظار تایید',
          verified: false,
          isApproved: false,
          createdAt: '2026-10-11T10:00:00Z',
        },
      ],
    }
  );
  assert.equal(productSchema['@type'], 'Product');
  assert.equal(productSchema.offers.price, 750_000_000);
  assert.equal(productSchema.offers.priceCurrency, 'IRR');
  assert.equal(productSchema.aggregateRating?.reviewCount, 1);
  assert.equal(productSchema.review?.length, 1);

  const breadcrumbSchema = buildBreadcrumbSchema([
    { label: 'خانه', to: '/' },
    { label: 'محصولات', to: '/products' },
  ]);
  assert.equal(breadcrumbSchema['@type'], 'BreadcrumbList');
  assert.equal(breadcrumbSchema.itemListElement.length, 2);

  const brandSchema = buildBrandCollectionSchema(
    {
      id: 'b1',
      name: 'Apple',
      labelFa: 'اپل',
      slug: 'apple',
      logoUrl: '',
      websiteUrl: 'https://apple.com',
      sortOrder: 1,
      isFeatured: true,
      isActive: true,
    },
    []
  );
  assert.equal(brandSchema['@type'], 'CollectionPage');
  assert.equal(brandSchema.about.name, 'Apple');
});

test('generateSitemapXml includes published active entities and respects noindex exclusions', () => {
  const xml = generateSitemapXml({
    baseUrl: 'https://amir-mobile-store.codenameamir.ir',
    noindexPaths: ['/brand/hidden-brand'],
    categories: [
      {
        id: 'phones',
        label: 'گوشی موبایل',
        titleEn: 'Phones',
        slug: 'phones',
        subtitle: '',
        descriptionFa: '',
        iconName: 'Smartphone',
        parentId: null,
        image: '',
        seoTitle: '',
        seoDescription: '',
        sortOrder: 1,
        isActive: true,
      },
    ],
    brands: [
      {
        id: 'apple',
        name: 'Apple',
        labelFa: 'اپل',
        slug: 'apple',
        logoUrl: '',
        websiteUrl: '',
        sortOrder: 1,
        isFeatured: true,
        isActive: true,
      },
      {
        id: 'hidden',
        name: 'Hidden',
        labelFa: 'مخفی',
        slug: 'hidden-brand',
        logoUrl: '',
        websiteUrl: '',
        sortOrder: 2,
        isFeatured: false,
        isActive: true,
      },
    ],
  });

  assert.ok(xml.includes('<loc>https://amir-mobile-store.codenameamir.ir/category/phones</loc>'));
  assert.ok(xml.includes('<loc>https://amir-mobile-store.codenameamir.ir/brand/apple</loc>'));
  assert.ok(!xml.includes('hidden-brand'));
});

test('analyzeEntitySeo and matchRedirectRule validate SEO completeness and redirects', () => {
  const result = analyzeEntitySeo({
    title: 'خرید گوشی آیفون ۱۶ پرو ۲۵۶ گیگابایت با گارانتی',
    description:
      'خرید اینترنتی گوشی آیفون ۱۶ پرو با گارانتی معتبر ۱۸ ماهه، رجیستری رسمی همتا و ارسال فوری در فروشگاه موبایل امیر با تضمین اصالت کالا.',
    slug: 'iphone-16-pro',
    hasImage: true,
    imageAlt: 'نمای جلو و پشت گوشی آیفون ۱۶ پرو تیتانیوم',
  });
  assert.equal(result.score, 100);

  const redirect = matchRedirectRule('/old-iphone/', [
    { id: 'r1', fromPath: '/old-iphone', toPath: '/product/iphone-16-pro', statusCode: 301, isActive: true },
  ]);
  assert.equal(redirect?.toPath, '/product/iphone-16-pro');
});
