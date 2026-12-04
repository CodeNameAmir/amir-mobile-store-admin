import { STOREFRONT_URL } from '../config/env';
import type {
  BrandItem,
  CategoryItem,
  CmsPost,
  Product,
  ProductReview,
  SeoGlobalConfig,
  SeoRedirectRule,
} from '../types/admin';
import { slugifyProductId } from './formatters';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface SeoHealthCheckResult {
  score: number;
  issues: Array<{ id: string; severity: 'error' | 'warning' | 'ok'; message: string }>;
}

export const DEFAULT_NOINDEX_PATHS = [
  '/admin',
  '/login',
  '/cart',
  '/checkout',
  '/account',
  '/profile',
  '/orders',
  '/search',
  '/404',
];

export function createDefaultRobotsTxt(baseUrl = STOREFRONT_URL): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /product/',
    'Allow: /category/',
    'Allow: /brand/',
    'Allow: /blog/',
    '',
    'Disallow: /admin/',
    'Disallow: /login',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /account',
    'Disallow: /profile',
    'Disallow: /orders',
    'Disallow: /api/',
    'Disallow: /*?sort=',
    'Disallow: /*?page=',
    'Disallow: /search',
    '',
    `Sitemap: ${cleanBase}/sitemap.xml`,
  ].join('\n');
}

export function createDefaultSeoGlobalConfig(): SeoGlobalConfig {
  return {
    siteTitleTemplate: '%s | فروشگاه موبایل امیر',
    defaultTitle: 'فروشگاه موبایل امیر | خرید گوشی موبایل با گارانتی معتبر و قیمت روز',
    defaultDescription:
      'خرید اینترنتی گوشی موبایل آیفون، سامسونگ و شیائومی با گارانتی معتبر ۱۸ ماهه، رجیستری رسمی همتا و ارسال فوری از فروشگاه موبایل امیر.',
    canonicalBaseUrl: STOREFRONT_URL,
    defaultOgImage: `${STOREFRONT_URL}/og-cover.jpg`,
    twitterHandle: '@amirmobilestore',
    twitterCardType: 'summary_large_image',
    noindexPaths: [...DEFAULT_NOINDEX_PATHS],
    noindexAdminPanel: true,
    googleSiteVerification: '',
    bingSiteVerification: '',
    ga4MeasurementId: '',
    gtmContainerId: '',
    clarityProjectId: '',
    robotsTxt: createDefaultRobotsTxt(STOREFRONT_URL),
    organization: {
      nameFa: 'فروشگاه موبایل امیر',
      legalName: 'فروشگاه تخصصی موبایل امیر',
      url: STOREFRONT_URL,
      logoUrl: `${STOREFRONT_URL}/logo.png`,
      phone: '+98-21-88990011',
      email: 'info@amirmobilestore.ir',
      addressFa: 'تهران، خیابان جمهوری، تقاطع حافظ، پاساژ چارسو',
      city: 'تهران',
      countryCode: 'IR',
      postalCode: '11348',
      sameAs: [
        'https://instagram.com/amirmobilestore',
        'https://t.me/amirmobilestore',
      ],
    },
  };
}

export function normalizeCleanSlug(raw: string): string {
  return slugifyProductId(raw);
}

export function buildCanonicalUrl(path: string, baseUrl = STOREFRONT_URL): string {
  const cleanBase = (baseUrl || STOREFRONT_URL).trim().replace(/\/+$/, '');
  const trimmedPath = (path || '/').trim();
  if (/^https?:\/\//i.test(trimmedPath)) {
    return trimmedPath;
  }
  const normalizedPath = trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`;
  if (normalizedPath === '/') return `${cleanBase}/`;
  return `${cleanBase}${normalizedPath.replace(/\/+$/, '')}`;
}

export function buildProductSeoUrl(
  product: Pick<Product, 'slug' | 'id' | 'canonicalUrl'>,
  baseUrl = STOREFRONT_URL
): string {
  if (product.canonicalUrl && /^https?:\/\//i.test(product.canonicalUrl.trim())) {
    return product.canonicalUrl.trim();
  }
  const slug = normalizeCleanSlug(product.slug || product.id) || product.id;
  return buildCanonicalUrl(`/product/${encodeURIComponent(slug)}`, baseUrl);
}

export function buildCategorySeoUrl(
  category: Pick<CategoryItem, 'slug' | 'id' | 'canonicalUrl'>,
  baseUrl = STOREFRONT_URL
): string {
  if (category.canonicalUrl && /^https?:\/\//i.test(category.canonicalUrl.trim())) {
    return category.canonicalUrl.trim();
  }
  const slug = normalizeCleanSlug(category.slug || category.id) || category.id;
  return buildCanonicalUrl(`/category/${encodeURIComponent(slug)}`, baseUrl);
}

export function buildBrandSeoUrl(
  brand: Pick<BrandItem, 'slug' | 'name' | 'canonicalUrl'>,
  baseUrl = STOREFRONT_URL
): string {
  if (brand.canonicalUrl && /^https?:\/\//i.test(brand.canonicalUrl.trim())) {
    return brand.canonicalUrl.trim();
  }
  const slug = normalizeCleanSlug(brand.slug || brand.name) || 'brand';
  return buildCanonicalUrl(`/brand/${encodeURIComponent(slug)}`, baseUrl);
}

export function buildBlogSeoUrl(
  post: Pick<CmsPost, 'slug' | 'id' | 'canonicalUrl'>,
  baseUrl = STOREFRONT_URL
): string {
  if (post.canonicalUrl && /^https?:\/\//i.test(post.canonicalUrl.trim())) {
    return post.canonicalUrl.trim();
  }
  const slug = normalizeCleanSlug(post.slug || post.id) || post.id;
  return buildCanonicalUrl(`/blog/${encodeURIComponent(slug)}`, baseUrl);
}

export function formatTitleWithTemplate(title: string, template = '%s | فروشگاه موبایل امیر'): string {
  const cleanTitle = title.trim();
  if (!cleanTitle) return template.replace('%s | ', '').replace('%s', 'فروشگاه موبایل امیر');
  if (cleanTitle.includes('فروشگاه موبایل امیر') || cleanTitle.includes('Amir Mobile Store')) {
    return cleanTitle;
  }
  return template.includes('%s') ? template.replace('%s', cleanTitle) : `${cleanTitle} | فروشگاه موبایل امیر`;
}

export function buildOrganizationSchema(config: SeoGlobalConfig['organization']) {
  return {
    '@context': 'https://schema.org',
    '@type': 'MobilePhoneStore',
    name: config.nameFa,
    legalName: config.legalName || config.nameFa,
    url: config.url,
    logo: config.logoUrl,
    telephone: config.phone,
    email: config.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: config.addressFa,
      addressLocality: config.city,
      postalCode: config.postalCode,
      addressCountry: config.countryCode || 'IR',
    },
    ...(config.sameAs.length > 0 ? { sameAs: config.sameAs } : {}),
  };
}

export function buildWebsiteSchema(config: SeoGlobalConfig) {
  const baseUrl = buildCanonicalUrl('/', config.canonicalBaseUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: config.organization.nameFa,
    url: baseUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}search?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildBreadcrumbSchema(items: BreadcrumbItem[], baseUrl = STOREFRONT_URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.label,
      ...(item.to ? { item: buildCanonicalUrl(item.to, baseUrl) } : {}),
    })),
  };
}

export function buildReviewSchema(
  review: Pick<ProductReview, 'id' | 'author' | 'rating' | 'comment' | 'createdAt'>,
  productName?: string
) {
  return {
    '@type': 'Review',
    ...(productName ? { itemReviewed: { '@type': 'Product', name: productName } } : {}),
    author: {
      '@type': 'Person',
      name: review.author || 'خریدار فروشگاه موبایل امیر',
    },
    reviewRating: {
      '@type': 'Rating',
      ratingValue: Math.min(5, Math.max(1, Number(review.rating) || 5)),
      bestRating: 5,
      worstRating: 1,
    },
    reviewBody: review.comment,
    ...(review.createdAt ? { datePublished: review.createdAt.slice(0, 10) } : {}),
  };
}

export function buildProductSchema(
  product: Partial<Product> & {
    id: string;
    slug?: string;
    nameFa: string;
    nameEn?: string;
    price: number;
    inStock?: boolean;
    stockCount?: number;
  },
  options?: {
    baseUrl?: string;
    reviews?: ProductReview[];
    sellerName?: string;
  }
) {
  const baseUrl = options?.baseUrl || STOREFRONT_URL;
  const productUrl = buildProductSeoUrl(
    { slug: product.slug || product.id, id: product.id, canonicalUrl: product.canonicalUrl },
    baseUrl
  );
  const images = [
    ...(product.image ? [product.image] : []),
    ...(Array.isArray(product.images) ? product.images.filter((u) => u && u !== product.image) : []),
  ];
  const approvedReviews = (options?.reviews || []).filter((r) => r.isApproved);
  const priceToman = Math.max(0, Math.round(Number(product.price) || 0));
  const ratingCount = approvedReviews.length > 0 ? approvedReviews.length : Number(product.reviewCount) || 0;
  const ratingValue =
    approvedReviews.length > 0
      ? Number(
          (
            approvedReviews.reduce((acc, r) => acc + r.rating, 0) / approvedReviews.length
          ).toFixed(1)
        )
      : Number(product.rating) || 4.8;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.nameFa || product.nameEn || 'گوشی موبایل',
    ...(product.nameEn ? { alternateName: product.nameEn } : {}),
    sku: product.id,
    mpn: product.modelName || product.id,
    description:
      product.seoDescription?.trim() ||
      product.descriptionFa?.trim() ||
      `خرید ${product.nameFa} با گارانتی معتبر از فروشگاه موبایل امیر`,
    ...(images.length > 0 ? { image: images } : {}),
    brand: {
      '@type': 'Brand',
      name: product.brand || 'Apple',
    },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'IRR',
      price: priceToman * 10,
      availability:
        product.inStock && (product.stockCount ?? 1) > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition:
        product.deviceCondition === 'used_like_new'
          ? 'https://schema.org/UsedCondition'
          : product.deviceCondition === 'refurbished'
            ? 'https://schema.org/RefurbishedCondition'
            : 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: options?.sellerName || 'فروشگاه موبایل امیر',
      },
    },
    ...(ratingCount > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue,
            reviewCount: ratingCount,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    ...(approvedReviews.length > 0
      ? {
          review: approvedReviews.slice(0, 5).map((r) => buildReviewSchema(r)),
        }
      : {}),
  };
}

export function buildBrandCollectionSchema(
  brand: BrandItem,
  products: Product[],
  baseUrl = STOREFRONT_URL
) {
  const url = buildBrandSeoUrl(brand, baseUrl);
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: brand.seoTitle || `محصولات برند ${brand.labelFa || brand.name}`,
    description:
      brand.seoDescription ||
      brand.descriptionFa ||
      `مشاهده قیمت و خرید جدیدترین محصولات ${brand.labelFa || brand.name} با گارانتی معتبر`,
    url,
    about: {
      '@type': 'Brand',
      name: brand.name,
      alternateName: brand.labelFa || undefined,
      ...(brand.logoUrl ? { logo: brand.logoUrl } : {}),
      ...(brand.websiteUrl ? { sameAs: brand.websiteUrl } : {}),
    },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 20).map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: buildProductSeoUrl(p, baseUrl),
        name: p.nameFa,
      })),
    },
  };
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq?: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly';
  priority?: string;
}

export function generateSitemapXml(params: {
  baseUrl?: string;
  products?: Product[];
  categories?: CategoryItem[];
  brands?: BrandItem[];
  posts?: CmsPost[];
  noindexPaths?: string[];
}): string {
  const baseUrl = (params.baseUrl || STOREFRONT_URL).trim().replace(/\/+$/, '');
  const blocked = new Set((params.noindexPaths || []).map((p) => p.trim().toLowerCase()));
  const entries: SitemapUrlEntry[] = [];
  const seen = new Set<string>();

  const pushEntry = (entry: SitemapUrlEntry) => {
    try {
      const parsed = new URL(entry.loc);
      if (blocked.has(parsed.pathname.toLowerCase())) return;
    } catch {
      return;
    }
    if (seen.has(entry.loc)) return;
    seen.add(entry.loc);
    entries.push(entry);
  };

  pushEntry({ loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' });
  pushEntry({ loc: `${baseUrl}/blog`, changefreq: 'weekly', priority: '0.7' });

  for (const cat of params.categories || []) {
    if (!cat.isActive || cat.noIndex) continue;
    pushEntry({
      loc: buildCategorySeoUrl(cat, baseUrl),
      lastmod: (cat.updatedAt || cat.createdAt)?.slice(0, 10),
      changefreq: 'daily',
      priority: '0.85',
    });
  }

  for (const brand of params.brands || []) {
    if (!brand.isActive || brand.noIndex) continue;
    pushEntry({
      loc: buildBrandSeoUrl(brand, baseUrl),
      lastmod: (brand.updatedAt || brand.createdAt)?.slice(0, 10),
      changefreq: 'weekly',
      priority: '0.8',
    });
  }

  for (const product of params.products || []) {
    if (!product.isPublished || product.noIndex) continue;
    pushEntry({
      loc: buildProductSeoUrl(product, baseUrl),
      lastmod: (product.updatedAt || product.priceUpdatedAt || product.createdAt)?.slice(0, 10),
      changefreq: 'daily',
      priority: product.isFeatured ? '0.9' : '0.8',
    });
  }

  for (const post of params.posts || []) {
    if (post.status !== 'published') continue;
    pushEntry({
      loc: buildBlogSeoUrl(post, baseUrl),
      lastmod: (post.updatedAt || post.publishedAt || post.createdAt)?.slice(0, 10),
      changefreq: 'weekly',
      priority: '0.7',
    });
  }

  const urlsXml = entries
    .map((entry) => {
      const lines = [
        '  <url>',
        `    <loc>${escapeXml(entry.loc)}</loc>`,
        entry.lastmod ? `    <lastmod>${escapeXml(entry.lastmod)}</lastmod>` : '',
        entry.changefreq ? `    <changefreq>${entry.changefreq}</changefreq>` : '',
        entry.priority ? `    <priority>${entry.priority}</priority>` : '',
        '  </url>',
      ].filter(Boolean);
      return lines.join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

export function analyzeEntitySeo(input: {
  title?: string | null;
  description?: string | null;
  slug?: string | null;
  imageAlt?: string | null;
  hasImage?: boolean;
  canonicalUrl?: string | null;
}): SeoHealthCheckResult {
  const issues: SeoHealthCheckResult['issues'] = [];
  let points = 0;

  const titleLen = (input.title || '').trim().length;
  if (titleLen === 0) {
    issues.push({ id: 'title', severity: 'error', message: 'عنوان سئو (Meta Title) وارد نشده است.' });
  } else if (titleLen < 25 || titleLen > 65) {
    points += 12;
    issues.push({
      id: 'title',
      severity: 'warning',
      message: 'طول عنوان سئو بهتر است بین ۳۰ تا ۶۰ کاراکتر باشد.',
    });
  } else {
    points += 25;
    issues.push({ id: 'title', severity: 'ok', message: 'طول عنوان سئو استاندارد است.' });
  }

  const descLen = (input.description || '').trim().length;
  if (descLen === 0) {
    issues.push({ id: 'desc', severity: 'error', message: 'توضیحات متا (Meta Description) خالی است.' });
  } else if (descLen < 100 || descLen > 165) {
    points += 12;
    issues.push({
      id: 'desc',
      severity: 'warning',
      message: 'طول توضیحات متا بهتر است بین ۱۲۰ تا ۱۶۰ کاراکتر باشد.',
    });
  } else {
    points += 25;
    issues.push({ id: 'desc', severity: 'ok', message: 'طول توضیحات متا استاندارد است.' });
  }

  const slug = (input.slug || '').trim();
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    issues.push({
      id: 'slug',
      severity: 'warning',
      message: 'نامک URL باید شامل حروف کوچک انگلیسی، عدد و خط تیره باشد.',
    });
  } else {
    points += 20;
    issues.push({ id: 'slug', severity: 'ok', message: 'آدرس URL استاندارد و خوانا است.' });
  }

  if (input.hasImage) {
    if ((input.imageAlt || '').trim().length >= 5) {
      points += 20;
      issues.push({ id: 'alt', severity: 'ok', message: 'متن جایگزین تصویر (Alt) تنظیم شده است.' });
    } else {
      issues.push({
        id: 'alt',
        severity: 'warning',
        message: 'تصویر اصلی فاقد متن جایگزین (Alt Text) است.',
      });
    }
  } else {
    points += 10;
  }

  if ((input.canonicalUrl || '').trim()) {
    points += 10;
    issues.push({ id: 'canonical', severity: 'ok', message: 'نشانی کانونیکال اختصاصی ثبت شده است.' });
  } else {
    points += 10;
  }

  return {
    score: Math.min(100, points),
    issues,
  };
}

export function matchRedirectRule(
  pathname: string,
  rules: SeoRedirectRule[]
): SeoRedirectRule | null {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname || '/';
  return (
    rules.find((r) => r.isActive && r.fromPath.replace(/\/+$/, '') === cleanPath && r.toPath !== cleanPath) ??
    null
  );
}

export function isImageUrlWebpOrAvif(url: string): boolean {
  return /\.(webp|avif|svg)(\?|$)/i.test((url || '').trim());
}
