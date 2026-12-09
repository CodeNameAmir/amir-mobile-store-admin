import type {
  AdminCustomerDetail,
  AdminCustomerSummary,
  AdminNotification,
  AttributeDataType,
  AuditLogEntry,
  AuthUser,
  BackInStockChannel,
  BackInStockStatus,
  BackInStockSubscription,
  BrandId,
  BrandItem,
  CategoryItem,
  CmsBanner,
  CmsFaq,
  CmsPost,
  CmsPostStatus,
  CouponDiscountType,
  CouponItem,
  CouponRedemption,
  CouponTargetedProduct,
  CouponTargetedUser,
  CustomSpecItem,
  DashboardData,
  DashboardMetrics,
  DeliverySlot,
  DeviceCondition,
  HomeHeroSlideDTO,
  ImeiDeviceRecord,
  ImeiDeviceStatus,
  NewsletterSubscriber,
  NotificationChannel,
  NotificationChannelConfig,
  NotificationChannelDeliverySummary,
  NotificationDispatchLog,
  NotificationDispatchResult,
  NotificationEventType,
  NotificationPreferences,
  OrderItem,
  OrderPaymentStatus,
  OrderRecord,
  OrderReturnItem,
  OrderReturnRecord,
  OrderReturnStatus,
  OrderStatus,
  OrderStatusBreakdown,
  OrderStatusHistoryItem,
  PaginatedResponse,
  PaymentReconciliationStatus,
  PaymentTransaction,
  PaymentTransactionStatus,
  Product,
  ProductAttributeValue,
  ProductCategoryId,
  ProductColor,
  ProductQuestion,
  ProductReview,
  ProductSpecs,
  ProductVariant,
  PurchaseOrder,
  PurchaseOrderLineItem,
  PurchaseOrderStatus,
  RbacRole,
  RevenueSeriesPoint,
  ShippingMethod,
  StockMovement,
  StockMovementType,
  StorageVariant,
  StoreBannerItem,
  StoreBannerPlacement,
  StoreFooterLinkItem,
  StoreHolidayItem,
  StoreMenuLinkItem,
  StorePaymentMethodConfig,
  StoreProviderStatus,
  StoreSettingEntry,
  StoreSettings,
  StoreShippingMethodConfig,
  SupplierItem,
  SupportTicket,
  TechnicalAttribute,
  TicketPriority,
  TicketStatus,
  TopSellingProductItem,
  UserAddress,
  UserRole,
  Warehouse,
  WarehouseStockItem,
  WarrantyItem,
} from '../types/admin';
import {
  createDefaultNotificationPreferences,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENT_TYPES,
} from '../utils/notifications';
import {
  createDefaultStoreProviderStatus,
  createDefaultStoreSettings,
  syncDerivedRootFields,
} from '../utils/storeSettings';
import { ApiError } from './apiClient';

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const normalized = value
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[,٬_\s]/g, '')
      .trim();
    if (!normalized) return fallback;
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toOptionalFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = toFiniteNumber(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

function toStringSafe(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return fallback;
}

function toOptionalString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = toStringSafe(value).trim();
  return str ? str : null;
}

function toBooleanSafe(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

function normalizeUserRole(value: unknown): UserRole {
  return value === 'admin' ? 'admin' : 'customer';
}

function normalizeAddress(raw: unknown, index: number): UserAddress {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `addr-${index + 1}`),
    label: toStringSafe(row.label, 'آدرس'),
    receiverName: toStringSafe(row.receiverName ?? row.receiver_name, ''),
    phone: toStringSafe(row.phone, ''),
    city: toStringSafe(row.city, ''),
    address: toStringSafe(row.address, ''),
    postalCode: toStringSafe(row.postalCode ?? row.postal_code, ''),
    isDefault: Boolean(row.isDefault ?? row.is_default),
  };
}

export function normalizeAuthUser(raw: unknown): AuthUser | null {
  if (!isRecord(raw)) return null;
  const email = toStringSafe(raw.email).trim();
  const id = toStringSafe(raw.id).trim();
  if (!email && !id) return null;

  const rawAddresses = Array.isArray(raw.addresses) ? raw.addresses : [];
  const rawWishlist = Array.isArray(raw.wishlist) ? raw.wishlist : [];

  const rawRoles = Array.isArray(raw.roles) ? raw.roles : [];
  const rawPermissions = Array.isArray(raw.permissions) ? raw.permissions : [];

  return {
    id: id || email,
    email,
    username: toOptionalString(raw.username) ?? undefined,
    usernameChangedAt:
      toOptionalString(raw.usernameChangedAt ?? raw.username_changed_at) ?? undefined,
    avatarUrl: toOptionalString(raw.avatarUrl ?? raw.avatar_url) ?? undefined,
    fullName: toStringSafe(raw.fullName ?? raw.full_name, email || 'کاربر'),
    phone: toStringSafe(raw.phone, ''),
    role: normalizeUserRole(raw.role),
    ...(rawRoles.length > 0
      ? {
          roles: rawRoles
            .map((r) => (typeof r === 'string' ? r : isRecord(r) ? toStringSafe(r.name ?? r.id) : ''))
            .filter(Boolean),
        }
      : {}),
    ...(rawPermissions.length > 0
      ? { permissions: rawPermissions.map((p) => toStringSafe(p).trim()).filter(Boolean) }
      : {}),
    ...(raw.isActive !== undefined || raw.is_active !== undefined
      ? { isActive: toBooleanSafe(raw.isActive ?? raw.is_active, true) }
      : {}),
    ...(raw.isBlocked !== undefined || raw.is_blocked !== undefined
      ? { isBlocked: toBooleanSafe(raw.isBlocked ?? raw.is_blocked, false) }
      : {}),
    ...(isRecord(raw.preferences) ? { preferences: raw.preferences as AuthUser['preferences'] } : {}),
    nationalId: raw.nationalId
      ? toStringSafe(raw.nationalId)
      : raw.national_id
        ? toStringSafe(raw.national_id)
        : undefined,
    birthDate: raw.birthDate
      ? toStringSafe(raw.birthDate)
      : raw.birth_date
        ? toStringSafe(raw.birth_date)
        : undefined,
    newsletterOptIn:
      typeof raw.newsletterOptIn === 'boolean'
        ? raw.newsletterOptIn
        : raw.newsletter_opt_in !== false,
    emailVerified:
      typeof raw.emailVerified === 'boolean'
        ? raw.emailVerified
        : raw.email_verified !== false,
    twoFactorEnabled: Boolean(raw.twoFactorEnabled ?? raw.two_factor_enabled),
    hasPassword: Boolean(raw.hasPassword ?? raw.has_password ?? true),
    addresses: rawAddresses.map((addr, idx) => normalizeAddress(addr, idx)),
    wishlist: rawWishlist.map((item) => toStringSafe(item)).filter(Boolean),
    createdAt: toStringSafe(raw.createdAt ?? raw.created_at, ''),
    lastLoginAt: toStringSafe(raw.lastLoginAt ?? raw.last_login_at, ''),
  };
}

export function parseAuthMeResponse(raw: unknown): { authenticated: boolean; user: AuthUser | null } {
  if (!isRecord(raw)) {
    throw new ApiError('پاسخ دریافتی از سرور برای وضعیت نشست معتبر نیست.', 502, undefined, raw);
  }
  const authenticated = Boolean(raw.authenticated);
  const user = raw.user ? normalizeAuthUser(raw.user) : null;
  if (authenticated && !user) {
    throw new ApiError('اطلاعات حساب کاربری در پاسخ سرور معتبر نیست.', 502, undefined, raw);
  }
  return { authenticated, user };
}

export function parseAdminMeResponse(raw: unknown): { user: AuthUser } {
  if (!isRecord(raw)) {
    throw new ApiError('پاسخ دریافتی از سرور برای اطلاعات مدیر معتبر نیست.', 502, undefined, raw);
  }
  const candidate = isRecord(raw.user)
    ? raw.user
    : isRecord(raw.admin)
      ? raw.admin
      : raw.email || raw.id
        ? raw
        : null;

  const user = normalizeAuthUser(candidate);
  if (!user || !user.email) {
    throw new ApiError(
      'اطلاعات حساب مدیر در پاسخ سرور (/api/admin/me) یافت نشد یا نامعتبر است.',
      502,
      undefined,
      raw
    );
  }
  return { user };
}

function normalizeProductSpecs(raw: unknown): ProductSpecs {
  const s = isRecord(raw) ? raw : {};
  return {
    display: toStringSafe(s.display, ''),
    displayDetails: toStringSafe(s.displayDetails ?? s.display_details, ''),
    chipset: toStringSafe(s.chipset, ''),
    chipsetDetails: toStringSafe(s.chipsetDetails ?? s.chipset_details, ''),
    camera: toStringSafe(s.camera, ''),
    cameraDetails: toStringSafe(s.cameraDetails ?? s.camera_details, ''),
    battery: toStringSafe(s.battery, ''),
    batteryDetails: toStringSafe(s.batteryDetails ?? s.battery_details, ''),
    storageDefault: toStringSafe(s.storageDefault ?? s.storage_default, ''),
    ram: toStringSafe(s.ram, ''),
    os: toStringSafe(s.os, ''),
  };
}

function normalizeProductColors(raw: unknown): ProductColor[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((c, idx) => {
      if (!isRecord(c)) return null;
      return {
        id: toStringSafe(c.id, `color-${idx + 1}`),
        name: toStringSafe(c.name, ''),
        hex: toStringSafe(c.hex, '#1e293b'),
      };
    })
    .filter((c): c is ProductColor => c !== null);
}

function normalizeStorageOptions(raw: unknown): StorageVariant[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((opt) => {
      if (!isRecord(opt)) return null;
      return {
        label: toStringSafe(opt.label, ''),
        subtitle: toStringSafe(opt.subtitle, ''),
        priceDelta: toFiniteNumber(opt.priceDelta ?? opt.price_delta, 0),
      };
    })
    .filter((opt): opt is StorageVariant => opt !== null);
}

function normalizeCustomSpecs(raw: unknown): CustomSpecItem[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        list = JSON.parse(trimmed);
      } catch {
        return [];
      }
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => {
      if (!isRecord(item)) return null;
      const label = toStringSafe(item.label ?? item.title ?? item.name ?? item.key, '').trim();
      const value = toStringSafe(item.value ?? item.val, '').trim();
      if (!label && !value) return null;
      return { label, value };
    })
    .filter((item): item is CustomSpecItem => item !== null);
}

export function normalizeProductAttributeValue(raw: unknown): ProductAttributeValue | null {
  if (!isRecord(raw)) return null;
  const attributeId = toStringSafe(raw.attributeId ?? raw.attribute_id, '').trim();
  if (!attributeId) return null;
  const dataTypeRaw = toStringSafe(raw.dataType ?? raw.data_type, '');
  const dataType: AttributeDataType | undefined =
    dataTypeRaw === 'number' || dataTypeRaw === 'boolean' || dataTypeRaw === 'select' || dataTypeRaw === 'text'
      ? dataTypeRaw
      : undefined;
  return {
    id: toOptionalString(raw.id) ?? undefined,
    attributeId,
    attributeCode: toOptionalString(raw.attributeCode ?? raw.attribute_code ?? raw.code) ?? undefined,
    nameFa: toOptionalString(raw.nameFa ?? raw.name_fa) ?? undefined,
    nameEn: toOptionalString(raw.nameEn ?? raw.name_en) ?? undefined,
    dataType,
    unit: toOptionalString(raw.unit),
    valueText: toOptionalString(raw.valueText ?? raw.value_text),
    valueNumber: toOptionalFiniteNumber(raw.valueNumber ?? raw.value_number),
    valueBoolean:
      raw.valueBoolean !== undefined && raw.valueBoolean !== null
        ? Boolean(raw.valueBoolean)
        : raw.value_boolean !== undefined && raw.value_boolean !== null
          ? Boolean(raw.value_boolean)
          : null,
  };
}

export function normalizeProductVariant(raw: unknown, idx = 0): ProductVariant {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `var-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    sku: toStringSafe(row.sku, ''),
    barcode: toOptionalString(row.barcode),
    partNumber: toOptionalString(row.partNumber ?? row.part_number),
    colorNameFa: toOptionalString(row.colorNameFa ?? row.color_name_fa),
    colorNameEn: toOptionalString(row.colorNameEn ?? row.color_name_en),
    colorHex: toOptionalString(row.colorHex ?? row.color_hex),
    storage: toOptionalString(row.storage),
    ram: toOptionalString(row.ram),
    simType: toOptionalString(row.simType ?? row.sim_type),
    warrantyId: toOptionalString(row.warrantyId ?? row.warranty_id),
    warrantyName: toOptionalString(row.warrantyName ?? row.warranty_name ?? row.providerName ?? row.provider_name),
    priceToman: toFiniteNumber(row.priceToman ?? row.price_toman ?? row.price, 0),
    originalPriceToman: toOptionalFiniteNumber(row.originalPriceToman ?? row.original_price_toman),
    costPriceToman: toOptionalFiniteNumber(row.costPriceToman ?? row.cost_price_toman),
    isPublished: toBooleanSafe(row.isPublished ?? row.is_published, true),
    availableStock: Math.max(0, Math.floor(toFiniteNumber(row.availableStock ?? row.available_stock, 0))),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

function normalizeImageGallery(raw: unknown, fallbackCover?: string): string[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        list = JSON.parse(trimmed);
      } catch {
        list = [];
      }
    } else if (trimmed) {
      list = [trimmed];
    }
  }
  const urls: string[] = [];
  if (Array.isArray(list)) {
    for (const entry of list) {
      if (typeof entry === 'string') {
        const clean = entry.trim();
        if (clean && !urls.includes(clean)) urls.push(clean);
      } else if (isRecord(entry)) {
        const clean = toStringSafe(entry.url ?? entry.imageUrl ?? entry.image_url ?? entry.src, '').trim();
        if (clean && !urls.includes(clean)) urls.push(clean);
      }
    }
  }
  const cover = (fallbackCover || '').trim();
  if (cover && !urls.includes(cover)) {
    urls.unshift(cover);
  }
  return urls;
}

export function normalizeProduct(raw: unknown): Product {
  const row = isRecord(raw) ? raw : {};
  const stockCount = Math.max(0, Math.floor(toFiniteNumber(row.stockCount ?? row.stock_count, 0)));
  const rawAttributeValues = row.attributeValues ?? row.attribute_values;
  const rawVariants = row.variants;
  const coverImage = toStringSafe(row.image ?? row.image_url, '');

  return {
    id: toStringSafe(row.id, ''),
    slug: toStringSafe(row.slug ?? row.id, ''),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa, 'محصول بدون نام'),
    nameEn: toStringSafe(row.nameEn ?? row.name_en, ''),
    modelName: toOptionalString(row.modelName ?? row.model_name),
    descriptionFa: toOptionalString(row.descriptionFa ?? row.description_fa),
    brand: (toStringSafe(row.brand, 'Apple') as BrandId) || 'Apple',
    brandId: toOptionalString(row.brandId ?? row.brand_id),
    category: (toStringSafe(row.category, 'phones') as ProductCategoryId) || 'phones',
    categoryId: toOptionalString(row.categoryId ?? row.category_id),
    price: toFiniteNumber(row.price, 0),
    originalPrice: toOptionalFiniteNumber(row.originalPrice ?? row.original_price),
    discountPercent: toFiniteNumber(row.discountPercent ?? row.discount_percent, 0),
    inStock:
      typeof row.inStock === 'boolean'
        ? row.inStock
        : typeof row.in_stock === 'boolean'
          ? row.in_stock
          : stockCount > 0,
    stockCount,
    expressDelivery: Boolean(row.expressDelivery ?? row.express_delivery),
    warranty: toStringSafe(row.warranty, ''),
    warrantyId: toOptionalString(row.warrantyId ?? row.warranty_id),
    badgeText:
      row.badgeText !== undefined
        ? row.badgeText
          ? toStringSafe(row.badgeText)
          : null
        : row.badge_text
          ? toStringSafe(row.badge_text)
          : null,
    rating: toFiniteNumber(row.rating, 4.8),
    reviewCount: toFiniteNumber(row.reviewCount ?? row.review_count, 0),
    recommendPercent: toFiniteNumber(row.recommendPercent ?? row.recommend_percent, 95),
    image: coverImage,
    images: normalizeImageGallery(row.images, coverImage),
    colorLabel: toStringSafe(row.colorLabel ?? row.color_label, 'مشکی'),
    colors: normalizeProductColors(row.colors),
    storageOptions: normalizeStorageOptions(row.storageOptions ?? row.storage_options),
    specs: normalizeProductSpecs(row.specs),
    customSpecs: normalizeCustomSpecs(row.customSpecs ?? row.custom_specs),
    isPublished: toBooleanSafe(row.isPublished ?? row.is_published, true),
    isFeatured: toBooleanSafe(row.isFeatured ?? row.is_featured, false),
    isFeaturedDeal: Boolean(row.isFeaturedDeal ?? row.is_featured_deal),
    isPopular: Boolean(row.isPopular ?? row.is_popular),
    salesRank: toFiniteNumber(row.salesRank ?? row.sales_rank, 100),
    releaseOrder: toFiniteNumber(row.releaseOrder ?? row.release_order, 100),
    deviceCondition: (() => {
      const cond = toStringSafe(row.deviceCondition ?? row.device_condition, 'new');
      return (cond === 'open_box' || cond === 'used_like_new' || cond === 'refurbished'
        ? cond
        : 'new') as DeviceCondition;
    })(),
    seoTitle: toOptionalString(row.seoTitle ?? row.seo_title),
    seoDescription: toOptionalString(row.seoDescription ?? row.seo_description),
    canonicalUrl: toOptionalString(row.canonicalUrl ?? row.canonical_url),
    imageAlt: toOptionalString(row.imageAlt ?? row.image_alt),
    imageAlts: isRecord(row.imageAlts ?? row.image_alts)
      ? Object.fromEntries(
          Object.entries((row.imageAlts ?? row.image_alts) as Record<string, unknown>)
            .map(([k, v]) => [k, toStringSafe(v).trim()])
            .filter(([, v]) => Boolean(v))
        )
      : undefined,
    ogTitle: toOptionalString(row.ogTitle ?? row.og_title),
    ogDescription: toOptionalString(row.ogDescription ?? row.og_description),
    ogImage: toOptionalString(row.ogImage ?? row.og_image),
    twitterTitle: toOptionalString(row.twitterTitle ?? row.twitter_title),
    twitterDescription: toOptionalString(row.twitterDescription ?? row.twitter_description),
    seoContentFa: toOptionalString(row.seoContentFa ?? row.seo_content_fa),
    noIndex: toBooleanSafe(row.noIndex ?? row.no_index, false),
    attributeValues: Array.isArray(rawAttributeValues)
      ? rawAttributeValues
          .map(normalizeProductAttributeValue)
          .filter((item): item is ProductAttributeValue => item !== null)
      : undefined,
    variants: Array.isArray(rawVariants)
      ? rawVariants.map((v, idx) => normalizeProductVariant(v, idx))
      : undefined,
    priceUpdatedAt:
      toOptionalString(row.priceUpdatedAt ?? row.price_updated_at) ?? undefined,
    createdAt: row.createdAt
      ? toStringSafe(row.createdAt)
      : row.created_at
        ? toStringSafe(row.created_at)
        : undefined,
    updatedAt: row.updatedAt
      ? toStringSafe(row.updatedAt)
      : row.updated_at
        ? toStringSafe(row.updated_at)
        : undefined,
  };
}

export function normalizeImeiDevice(raw: unknown, idx = 0): ImeiDeviceRecord {
  const row = isRecord(raw) ? raw : {};
  const statusRaw = toStringSafe(row.status, 'in_stock').toLowerCase();
  const status: ImeiDeviceStatus =
    statusRaw === 'reserved' ||
    statusRaw === 'sold' ||
    statusRaw === 'returned' ||
    statusRaw === 'defective'
      ? statusRaw
      : 'in_stock';

  return {
    id: toStringSafe(row.id, `imei-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    productNameFa: toOptionalString(row.productNameFa ?? row.product_name_fa),
    variantId: toOptionalString(row.variantId ?? row.variant_id),
    warehouseId: toOptionalString(row.warehouseId ?? row.warehouse_id),
    warehouseNameFa: toOptionalString(row.warehouseNameFa ?? row.warehouse_name_fa),
    sku: toOptionalString(row.sku),
    imei1: toStringSafe(row.imei1 ?? row.imei, ''),
    imei2: toOptionalString(row.imei2),
    serialNumber: toOptionalString(row.serialNumber ?? row.serial_number),
    status,
    orderCode: toOptionalString(row.orderCode ?? row.order_code),
    warrantyExpiresAt: toOptionalString(row.warrantyExpiresAt ?? row.warranty_expires_at),
    note: toOptionalString(row.note),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

// V3 Catalog Normalizers
export function normalizeCategory(raw: unknown, idx = 0): CategoryItem {
  const row = isRecord(raw) ? raw : {};
  const id = toStringSafe(row.id ?? row.slug, `cat-${idx + 1}`);
  return {
    id,
    label: toStringSafe(row.label ?? row.nameFa ?? row.name_fa, 'دسته‌بندی'),
    titleEn: toStringSafe(row.titleEn ?? row.title_en ?? row.nameEn ?? row.name_en, ''),
    slug: toStringSafe(row.slug ?? id, ''),
    subtitle: toStringSafe(row.subtitle, ''),
    descriptionFa: toStringSafe(row.descriptionFa ?? row.description_fa, ''),
    iconName: toStringSafe(row.iconName ?? row.icon_name, 'Folder'),
    parentId: toOptionalString(row.parentId ?? row.parent_id),
    image: toStringSafe(row.image ?? row.imageUrl ?? row.image_url, ''),
    imageAlt: toStringSafe(row.imageAlt ?? row.image_alt, ''),
    seoTitle: toStringSafe(row.seoTitle ?? row.seo_title, ''),
    seoDescription: toStringSafe(row.seoDescription ?? row.seo_description, ''),
    canonicalUrl: toStringSafe(row.canonicalUrl ?? row.canonical_url, ''),
    seoContentFa: toStringSafe(row.seoContentFa ?? row.seo_content_fa, ''),
    noIndex: toBooleanSafe(row.noIndex ?? row.no_index, false),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeBrand(raw: unknown, idx = 0): BrandItem {
  const row = isRecord(raw) ? raw : {};
  const id = toStringSafe(row.id ?? row.slug ?? row.name, `brand-${idx + 1}`);
  return {
    id,
    name: toStringSafe(row.name ?? row.nameEn ?? row.name_en, ''),
    labelFa: toStringSafe(row.labelFa ?? row.label_fa ?? row.nameFa ?? row.name_fa, ''),
    slug: toStringSafe(row.slug ?? id, ''),
    logoUrl: toStringSafe(row.logoUrl ?? row.logo_url ?? row.logo ?? row.image ?? row.imageUrl ?? row.image_url, ''),
    logoAlt: toStringSafe(row.logoAlt ?? row.logo_alt, ''),
    websiteUrl: toStringSafe(row.websiteUrl ?? row.website_url, ''),
    descriptionFa: toStringSafe(row.descriptionFa ?? row.description_fa, ''),
    seoTitle: toStringSafe(row.seoTitle ?? row.seo_title, ''),
    seoDescription: toStringSafe(row.seoDescription ?? row.seo_description, ''),
    canonicalUrl: toStringSafe(row.canonicalUrl ?? row.canonical_url, ''),
    seoContentFa: toStringSafe(row.seoContentFa ?? row.seo_content_fa, ''),
    noIndex: toBooleanSafe(row.noIndex ?? row.no_index, false),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    isFeatured: toBooleanSafe(row.isFeatured ?? row.is_featured, false),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeWarranty(raw: unknown, idx = 0): WarrantyItem {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `war-${idx + 1}`),
    code: toOptionalString(row.code),
    providerName: toStringSafe(row.providerName ?? row.provider_name ?? row.name, ''),
    durationMonths: Math.max(0, Math.floor(toFiniteNumber(row.durationMonths ?? row.duration_months, 18))),
    coverageFa: toStringSafe(row.coverageFa ?? row.coverage_fa ?? row.description, ''),
    termsUrl: toOptionalString(row.termsUrl ?? row.terms_url),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeTechnicalAttribute(raw: unknown, idx = 0): TechnicalAttribute {
  const row = isRecord(raw) ? raw : {};
  const dt = toStringSafe(row.dataType ?? row.data_type, 'text');
  const dataType: AttributeDataType =
    dt === 'number' || dt === 'boolean' || dt === 'select' ? dt : 'text';

  const rawCategoryIds = row.categoryIds ?? row.category_ids ?? row.categories;
  const categoryIds = Array.isArray(rawCategoryIds)
    ? rawCategoryIds
        .map((item) => {
          if (typeof item === 'string') return item;
          if (isRecord(item)) return toStringSafe(item.id ?? item.slug, '');
          return '';
        })
        .filter(Boolean)
    : [];

  const rawOptions = row.options;
  const options = Array.isArray(rawOptions)
    ? rawOptions.map((o) => toStringSafe(o).trim()).filter(Boolean)
    : undefined;

  return {
    id: toStringSafe(row.id, `attr-${idx + 1}`),
    code: toStringSafe(row.code, ''),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa, ''),
    nameEn: toStringSafe(row.nameEn ?? row.name_en, ''),
    dataType,
    unit: toOptionalString(row.unit),
    options,
    isFilterable: toBooleanSafe(row.isFilterable ?? row.is_filterable, false),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    categoryIds,
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
  };
}

export function normalizeWarehouse(raw: unknown, idx = 0): Warehouse {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `wh-${idx + 1}`),
    code: toStringSafe(row.code, ''),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa, ''),
    city: toStringSafe(row.city, ''),
    addressFa: toStringSafe(row.addressFa ?? row.address_fa ?? row.address, ''),
    postalCode: toOptionalString(row.postalCode ?? row.postal_code),
    phone: toOptionalString(row.phone),
    managerName: toOptionalString(row.managerName ?? row.manager_name),
    isCentral: toBooleanSafe(row.isCentral ?? row.is_central, false),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeWarehouseStockItem(raw: unknown, idx = 0): WarehouseStockItem {
  const row = isRecord(raw) ? raw : {};
  const quantityOnHand = Math.floor(toFiniteNumber(row.quantityOnHand ?? row.quantity_on_hand, 0));
  const reservedQty = Math.floor(toFiniteNumber(row.reservedQty ?? row.reserved_qty, 0));
  const availableQty = Math.floor(
    toFiniteNumber(row.availableQty ?? row.available_qty, Math.max(0, quantityOnHand - reservedQty))
  );
  const minStockAlert = Math.max(0, Math.floor(toFiniteNumber(row.minStockAlert ?? row.min_stock_alert, 0)));

  return {
    id: toOptionalString(row.id) ?? `ws-${idx + 1}`,
    warehouseId: toStringSafe(row.warehouseId ?? row.warehouse_id, ''),
    warehouseCode: toStringSafe(row.warehouseCode ?? row.warehouse_code, ''),
    warehouseNameFa: toStringSafe(row.warehouseNameFa ?? row.warehouse_name_fa, ''),
    variantId: toStringSafe(row.variantId ?? row.variant_id, ''),
    sku: toStringSafe(row.sku, ''),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    productNameFa: toOptionalString(row.productNameFa ?? row.product_name_fa) ?? undefined,
    partNumber: toOptionalString(row.partNumber ?? row.part_number),
    shelfLocation: toOptionalString(row.shelfLocation ?? row.shelf_location),
    quantityOnHand,
    reservedQty,
    availableQty,
    minStockAlert,
    isLowStock: toBooleanSafe(row.isLowStock ?? row.is_low_stock, availableQty <= minStockAlert),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeStockMovement(raw: unknown, idx = 0): StockMovement {
  const row = isRecord(raw) ? raw : {};
  const mt = toStringSafe(row.movementType ?? row.movement_type, 'inventory_adjustment') as StockMovementType;

  return {
    id: toStringSafe(row.id, `mov-${idx + 1}`),
    warehouseId: toStringSafe(row.warehouseId ?? row.warehouse_id, ''),
    warehouseCode: toOptionalString(row.warehouseCode ?? row.warehouse_code) ?? undefined,
    warehouseNameFa: toOptionalString(row.warehouseNameFa ?? row.warehouse_name_fa) ?? undefined,
    variantId: toStringSafe(row.variantId ?? row.variant_id, ''),
    sku: toOptionalString(row.sku) ?? undefined,
    productId: toOptionalString(row.productId ?? row.product_id) ?? undefined,
    productNameFa: toOptionalString(row.productNameFa ?? row.product_name_fa) ?? undefined,
    movementType: mt,
    quantityChange: Math.trunc(toFiniteNumber(row.quantityChange ?? row.quantity_change, 0)),
    balanceAfter: toOptionalFiniteNumber(row.balanceAfter ?? row.balance_after),
    shelfLocation: toOptionalString(row.shelfLocation ?? row.shelf_location),
    minStockAlert: toOptionalFiniteNumber(row.minStockAlert ?? row.min_stock_alert),
    referenceType: toOptionalString(row.referenceType ?? row.reference_type),
    referenceId: toOptionalString(row.referenceId ?? row.reference_id),
    noteFa: toOptionalString(row.noteFa ?? row.note_fa),
    idempotencyKey: toOptionalString(row.idempotencyKey ?? row.idempotency_key),
    adminEmail: toOptionalString(row.adminEmail ?? row.admin_email),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeRbacRole(raw: unknown, idx = 0): RbacRole {
  const row = isRecord(raw) ? raw : {};
  const rawPerms = row.permissions ?? row.rolePermissions ?? row.role_permissions;
  const permissions = Array.isArray(rawPerms)
    ? rawPerms
        .map((p) => (typeof p === 'string' ? p : isRecord(p) ? toStringSafe(p.permission ?? p.code) : ''))
        .filter(Boolean)
    : undefined;
  const usersCount = toOptionalFiniteNumber(row.usersCount ?? row.users_count);

  return {
    id: toStringSafe(row.id, `role-${idx + 1}`),
    name: toStringSafe(row.name, ''),
    titleFa: toStringSafe(row.titleFa ?? row.title_fa, ''),
    description: toStringSafe(row.description, ''),
    isSystem: toBooleanSafe(row.isSystem ?? row.is_system, true),
    ...(permissions ? { permissions } : {}),
    ...(usersCount !== null ? { usersCount: Math.max(0, Math.floor(usersCount)) } : {}),
  };
}

function normalizeOrderItem(raw: unknown, idx: number): OrderItem {
  const row = isRecord(raw) ? raw : {};
  return {
    key: toStringSafe(row.key, `item-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    variantId: toOptionalString(row.variantId ?? row.variant_id) ?? undefined,
    sku: toOptionalString(row.sku) ?? undefined,
    partNumber: toOptionalString(row.partNumber ?? row.part_number) ?? undefined,
    simType: toOptionalString(row.simType ?? row.sim_type) ?? undefined,
    slug: toStringSafe(row.slug, ''),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa ?? row.name, 'کالا'),
    brand: toStringSafe(row.brand, ''),
    image: toStringSafe(row.image ?? row.image_url, ''),
    colorName: toStringSafe(row.colorName ?? row.color_name, ''),
    colorHex: toStringSafe(row.colorHex ?? row.color_hex, '#1e293b'),
    storageLabel: toStringSafe(row.storageLabel ?? row.storage_label, ''),
    warranty: toStringSafe(
      row.warranty ?? row.warrantyTitle ?? row.warranty_title ?? row.warrantyName ?? row.warranty_name,
      ''
    ),
    unitPrice: toFiniteNumber(row.unitPrice ?? row.unit_price ?? row.price, 0),
    originalUnitPrice: toFiniteNumber(
      row.originalUnitPrice ?? row.original_unit_price ?? row.unitPrice ?? row.price,
      0
    ),
    costPriceToman: toOptionalFiniteNumber(row.costPriceToman ?? row.cost_price_toman),
    assignedImei: toOptionalString(row.assignedImei ?? row.assigned_imei),
    qty: Math.max(1, Math.floor(toFiniteNumber(row.qty ?? row.quantity, 1))),
    stockCount: Math.max(0, Math.floor(toFiniteNumber(row.stockCount ?? row.stock_count, 0))),
  };
}

function normalizeOrderPaymentStatus(value: unknown): OrderPaymentStatus | undefined {
  if (typeof value !== 'string') return undefined;
  const v = value.trim().toLowerCase();
  if (v === 'paid' || v === 'confirmed' || v === 'success') return 'paid';
  if (v === 'unpaid') return 'unpaid';
  if (v === 'pending_gateway' || v === 'awaiting_gateway') return 'pending_gateway';
  if (v === 'not_required') return 'not_required';
  if (v === 'pending' || v === 'awaiting_payment') return 'pending';
  if (v === 'failed' || v === 'error') return 'failed';
  if (v === 'refunded') return 'refunded';
  return undefined;
}

function normalizeOrderStatusHistory(raw: unknown): OrderStatusHistoryItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const items = raw
    .map((entry): OrderStatusHistoryItem | null => {
      if (!isRecord(entry)) return null;
      const status = toStringSafe(entry.status, '').trim();
      if (!status) return null;
      return {
        status,
        note: toOptionalString(entry.note ?? entry.adminNote ?? entry.admin_note),
        changedAt: toOptionalString(entry.changedAt ?? entry.changed_at ?? entry.createdAt ?? entry.created_at),
        actor: toOptionalString(entry.actor ?? entry.adminEmail ?? entry.admin_email),
      };
    })
    .filter((entry): entry is OrderStatusHistoryItem => entry !== null);
  return items.length > 0 ? items : undefined;
}

export function normalizeOrder(raw: unknown): OrderRecord {
  const row = isRecord(raw) ? raw : {};
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const shippingObj = isRecord(row.shipping)
    ? row.shipping
    : isRecord(row.shippingInfo ?? row.shipping_info)
      ? ((row.shippingInfo ?? row.shipping_info) as Record<string, unknown>)
      : null;
  const paymentObj = isRecord(row.payment)
    ? row.payment
    : isRecord(row.paymentInfo ?? row.payment_info)
      ? ((row.paymentInfo ?? row.payment_info) as Record<string, unknown>)
      : null;

  const slotRaw = toStringSafe(row.deliverySlot ?? row.delivery_slot, 'express').trim();
  const normalizedSlotRaw = slotRaw.toLowerCase();
  const deliverySlot: DeliverySlot =
    normalizedSlotRaw === 'standard' || normalizedSlotRaw === 'tipax' || normalizedSlotRaw === 'pishtaz'
      ? 'standard'
      : 'express';

  const explicitShippingCarrier = toOptionalString(
    row.shippingCarrier ??
      row.shipping_carrier ??
      shippingObj?.shippingCarrier ??
      shippingObj?.shipping_carrier ??
      shippingObj?.carrier
  );

  const explicitShippingMethod = toOptionalString(
    row.shippingMethod ??
      row.shipping_method ??
      row.shippingMethodCode ??
      row.shipping_method_code ??
      row.shippingType ??
      row.shipping_type ??
      row.carrier ??
      row.carrierCode ??
      row.carrier_code ??
      shippingObj?.code ??
      shippingObj?.method ??
      shippingObj?.methodCode
  );

  const slotCarrierFallback =
    normalizedSlotRaw !== 'express' && normalizedSlotRaw !== 'standard' ? slotRaw : undefined;

  const shippingCarrier =
    explicitShippingCarrier ?? explicitShippingMethod ?? slotCarrierFallback ?? null;
  const shippingMethod =
    explicitShippingMethod ?? explicitShippingCarrier ?? slotCarrierFallback ?? null;

  const shippingMethodLabel =
    toOptionalString(
      row.shippingCarrierLabel ??
        row.shipping_carrier_label ??
        row.shippingCarrierName ??
        row.shipping_carrier_name ??
        row.shippingMethodLabel ??
        row.shipping_method_label ??
        row.shippingMethodName ??
        row.shipping_method_name ??
        row.shippingMethodTitle ??
        row.shipping_method_title ??
        row.shippingName ??
        row.shipping_name ??
        row.carrierName ??
        row.carrier_name ??
        shippingObj?.label ??
        shippingObj?.nameFa ??
        shippingObj?.name_fa ??
        shippingObj?.name
    ) ?? null;

  const paymentMethod =
    toOptionalString(
      row.paymentMethod ??
        row.payment_method ??
        row.paymentMethodCode ??
        row.payment_method_code ??
        row.paymentGateway ??
        row.payment_gateway ??
        row.gateway ??
        row.paymentType ??
        row.payment_type ??
        paymentObj?.method ??
        paymentObj?.code ??
        paymentObj?.gateway
    ) ?? null;

  const paymentMethodLabel =
    toOptionalString(
      row.paymentMethodLabel ??
        row.payment_method_label ??
        row.paymentGatewayLabel ??
        row.payment_gateway_label ??
        row.paymentMethodTitle ??
        row.payment_method_title ??
        row.paymentTitle ??
        row.payment_title ??
        paymentObj?.label ??
        paymentObj?.nameFa ??
        paymentObj?.name_fa ??
        paymentObj?.title
    ) ?? null;

  return {
    id: row.id ? toStringSafe(row.id) : undefined,
    orderCode: toStringSafe(row.orderCode ?? row.order_code, ''),
    userId: row.userId
      ? toStringSafe(row.userId)
      : row.user_id
        ? toStringSafe(row.user_id)
        : null,
    shaparakRef: toStringSafe(row.shaparakRef ?? row.shaparak_ref, ''),
    customerName: toStringSafe(row.customerName ?? row.customer_name, 'مشتری'),
    customerPhone: toStringSafe(row.customerPhone ?? row.customer_phone, ''),
    city: toStringSafe(row.city, ''),
    shippingAddress: toStringSafe(row.shippingAddress ?? row.shipping_address, ''),
    postalCode: toStringSafe(row.postalCode ?? row.postal_code, ''),
    deliverySlot,
    ...(shippingCarrier ? { shippingCarrier } : {}),
    ...(shippingMethod ? { shippingMethod } : {}),
    ...(shippingMethodLabel ? { shippingMethodLabel } : {}),
    couponCode:
      row.couponCode !== undefined
        ? row.couponCode
          ? toStringSafe(row.couponCode)
          : null
        : row.coupon_code
          ? toStringSafe(row.coupon_code)
          : null,
    subtotal: toFiniteNumber(row.subtotal, 0),
    productDiscount: toFiniteNumber(row.productDiscount ?? row.discount_total, 0),
    couponDiscount: toFiniteNumber(row.couponDiscount ?? row.coupon_discount, 0),
    shippingCost: toFiniteNumber(row.shippingCost ?? row.shipping_cost, 0),
    ...(toOptionalFiniteNumber(row.taxAmount ?? row.tax_amount) !== null
      ? { taxAmount: Math.max(0, Math.round(toFiniteNumber(row.taxAmount ?? row.tax_amount, 0))) }
      : {}),
    totalAmount: toFiniteNumber(
      row.totalAmount ??
        row.total_amount ??
        row.finalAmount ??
        row.final_amount ??
        row.payableAmount ??
        row.payable_amount ??
        row.amount,
      0
    ),
    status: toStringSafe(row.status, 'preparing').trim().toLowerCase() as OrderStatus,
    paymentStatus: normalizeOrderPaymentStatus(row.paymentStatus ?? row.payment_status),
    ...(paymentMethod ? { paymentMethod } : {}),
    ...(paymentMethodLabel ? { paymentMethodLabel } : {}),
    trackingCode: toOptionalString(row.trackingCode ?? row.tracking_code ?? row.postalTrackingCode ?? row.postal_tracking_code),
    statusHistory: normalizeOrderStatusHistory(
      row.statusHistory ?? row.status_history ?? row.order_status_history
    ),
    cancellationReason: toOptionalString(row.cancellationReason ?? row.cancellation_reason),
    cancelledAt: toOptionalString(row.cancelledAt ?? row.cancelled_at),
    stockRestored:
      row.stockRestored !== undefined || row.stock_restored !== undefined
        ? toBooleanSafe(row.stockRestored ?? row.stock_restored, false)
        : undefined,
    expiresAt: toOptionalString(row.expiresAt ?? row.expires_at),
    deliveryPin: toStringSafe(row.deliveryPin ?? row.delivery_pin, ''),
    imeiSample: toStringSafe(row.imeiSample ?? row.imei_sample, ''),
    adminNote: row.adminNote
      ? toStringSafe(row.adminNote)
      : row.admin_note
        ? toStringSafe(row.admin_note)
        : undefined,
    items: rawItems.map((item, idx) => normalizeOrderItem(item, idx)),
    createdAt: toStringSafe(row.createdAt ?? row.created_at ?? row.orderDate ?? row.order_date, '—'),
    createdAtIso: toOptionalString(
      row.createdAtIso ??
        row.created_at_iso ??
        row.createdAtISO ??
        row.created_at ??
        row.paidAt ??
        row.paid_at ??
        row.orderDate ??
        row.order_date
    ) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeCustomerSummary(raw: unknown): AdminCustomerSummary {
  const row = isRecord(raw) ? raw : {};
  const email = toStringSafe(row.email, '');
  const rawRoles = Array.isArray(row.roles) ? row.roles : undefined;

  return {
    id: toStringSafe(row.id, email),
    email,
    username: toOptionalString(row.username) ?? undefined,
    avatarUrl: toOptionalString(row.avatarUrl ?? row.avatar_url) ?? undefined,
    fullName: toStringSafe(row.fullName ?? row.full_name, email || 'کاربر'),
    phone: toStringSafe(row.phone, ''),
    role: normalizeUserRole(row.role),
    ...(rawRoles ? { roles: rawRoles.map((r, i) => normalizeRbacRole(r, i)) } : {}),
    ...(row.isActive !== undefined || row.is_active !== undefined
      ? { isActive: toBooleanSafe(row.isActive ?? row.is_active, true) }
      : {}),
    ...(row.isBlocked !== undefined || row.is_blocked !== undefined
      ? { isBlocked: toBooleanSafe(row.isBlocked ?? row.is_blocked, false) }
      : {}),
    emailVerified:
      typeof row.emailVerified === 'boolean'
        ? row.emailVerified
        : row.email_verified !== false,
    twoFactorEnabled: Boolean(row.twoFactorEnabled ?? row.two_factor_enabled),
    newsletterOptIn:
      typeof row.newsletterOptIn === 'boolean'
        ? row.newsletterOptIn
        : row.newsletter_opt_in !== false,
    ordersCount: Math.max(0, Math.floor(toFiniteNumber(row.ordersCount ?? row.orders_count, 0))),
    totalSpent: toFiniteNumber(row.totalSpent ?? row.total_spent, 0),
    internalNote: toOptionalString(row.internalNote ?? row.internal_note),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    lastLoginAt: toStringSafe(row.lastLoginAt ?? row.last_login_at, ''),
  };
}

export function normalizeCustomerDetail(raw: unknown): AdminCustomerDetail {
  const row = isRecord(raw) ? raw : {};
  const summary = normalizeCustomerSummary(row);
  const rawAddresses = Array.isArray(row.addresses) ? row.addresses : [];
  const rawOrders = Array.isArray(row.orders) ? row.orders : [];
  const rawWishlist = Array.isArray(row.wishlist) ? row.wishlist : [];
  return {
    ...summary,
    usernameChangedAt:
      toOptionalString(row.usernameChangedAt ?? row.username_changed_at) ?? undefined,
    nationalId: row.nationalId
      ? toStringSafe(row.nationalId)
      : row.national_id
        ? toStringSafe(row.national_id)
        : undefined,
    birthDate: row.birthDate
      ? toStringSafe(row.birthDate)
      : row.birth_date
        ? toStringSafe(row.birth_date)
        : undefined,
    addresses: rawAddresses.map((addr, idx) => normalizeAddress(addr, idx)),
    wishlist: rawWishlist.map((item) => toStringSafe(item)).filter(Boolean),
    orders: rawOrders.map((ord) => normalizeOrder(ord)),
  };
}

export function normalizeAuditLogEntry(raw: unknown, idx = 0): AuditLogEntry {
  const row = isRecord(raw) ? raw : {};
  const beforeCandidate = row.beforeData ?? row.before_data;
  const afterCandidate = row.afterData ?? row.after_data;
  return {
    id: toStringSafe(row.id, `log-${idx + 1}`),
    adminUserId: row.adminUserId
      ? toStringSafe(row.adminUserId)
      : row.admin_user_id
        ? toStringSafe(row.admin_user_id)
        : null,
    adminEmail: toStringSafe(row.adminEmail ?? row.admin_email, '—'),
    action: toStringSafe(row.action, 'unknown'),
    targetType: toStringSafe(
      row.targetType ?? row.target_type ?? row.entityType ?? row.entity_type,
      ''
    ),
    targetId: toStringSafe(
      row.targetId ?? row.target_id ?? row.entityId ?? row.entity_id,
      ''
    ),
    details: isRecord(row.details) ? row.details : {},
    ipAddress: toOptionalString(row.ipAddress ?? row.ip_address),
    userAgent: toOptionalString(row.userAgent ?? row.user_agent),
    beforeData: isRecord(beforeCandidate) ? beforeCandidate : null,
    afterData: isRecord(afterCandidate) ? afterCandidate : null,
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

function normalizeIdStringArray(raw: unknown): string[] {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        list = JSON.parse(trimmed);
      } catch {
        list = trimmed.split(',').map((s) => s.trim());
      }
    } else if (trimmed) {
      list = trimmed.split(',').map((s) => s.trim());
    }
  }
  if (!Array.isArray(list)) return [];
  const result: string[] = [];
  for (const item of list) {
    const id =
      typeof item === 'string' || typeof item === 'number'
        ? String(item).trim()
        : isRecord(item)
          ? toStringSafe(item.id ?? item.userId ?? item.user_id, '').trim()
          : '';
    if (id && !result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export function normalizeCoupon(raw: unknown, idx = 0): CouponItem {
  const row = isRecord(raw) ? raw : {};
  const dtRaw = toStringSafe(row.discountType ?? row.discount_type, 'percent');
  const discountType: CouponDiscountType = dtRaw === 'fixed' ? 'fixed' : 'percent';
  const usedCountRaw = toOptionalFiniteNumber(row.usedCount ?? row.used_count);
  const usageLimitRaw = toOptionalFiniteNumber(row.usageLimit ?? row.usage_limit);
  const perUserLimitRaw = toOptionalFiniteNumber(row.perUserLimit ?? row.per_user_limit);

  const rawAllowedUsers = row.allowedUsers ?? row.allowed_users;
  const allowedUsers: CouponTargetedUser[] = Array.isArray(rawAllowedUsers)
    ? rawAllowedUsers
        .map((u): CouponTargetedUser | null => {
          if (!isRecord(u)) return null;
          const id = toStringSafe(u.id ?? u.userId ?? u.user_id, '').trim();
          const email = toStringSafe(u.email, '').trim();
          if (!id && !email) return null;
          return {
            id: id || email,
            fullName: toOptionalString(u.fullName ?? u.full_name) ?? undefined,
            email,
            phone: toOptionalString(u.phone) ?? undefined,
          };
        })
        .filter((u): u is CouponTargetedUser => u !== null)
    : [];

  const parsedIds = normalizeIdStringArray(row.allowedUserIds ?? row.allowed_user_ids);
  const allowedUserIds =
    parsedIds.length > 0
      ? parsedIds
      : allowedUsers.map((u) => u.id).filter(Boolean);

  const rawAllowedProducts = row.allowedProducts ?? row.allowed_products;
  const allowedProducts: CouponTargetedProduct[] = Array.isArray(rawAllowedProducts)
    ? rawAllowedProducts
        .map((p): CouponTargetedProduct | null => {
          if (!isRecord(p)) return null;
          const id = toStringSafe(p.id ?? p.productId ?? p.product_id, '').trim();
          const nameFa = toStringSafe(p.nameFa ?? p.name_fa ?? p.title, '').trim();
          if (!id && !nameFa) return null;
          return {
            id: id || nameFa,
            nameFa: nameFa || id,
            brand: toOptionalString(p.brand) ?? undefined,
            price: toOptionalFiniteNumber(p.price) ?? undefined,
            image: toOptionalString(p.image ?? p.imageUrl ?? p.image_url) ?? undefined,
          };
        })
        .filter((p): p is CouponTargetedProduct => p !== null)
    : [];

  const parsedProductIds = normalizeIdStringArray(
    row.allowedProductIds ??
      row.allowed_product_ids ??
      row.applicableProductIds ??
      row.applicable_product_ids ??
      row.productIds ??
      row.product_ids
  );
  const allowedProductIds =
    parsedProductIds.length > 0
      ? parsedProductIds
      : allowedProducts.map((p) => p.id).filter(Boolean);

  return {
    code: toStringSafe(row.code ?? row.id, `COUPON-${idx + 1}`),
    discountType,
    discountValue: toFiniteNumber(row.discountValue ?? row.discount_value, 0),
    maxDiscount: toOptionalFiniteNumber(row.maxDiscount ?? row.max_discount),
    minOrderAmount: Math.max(0, toFiniteNumber(row.minOrderAmount ?? row.min_order_amount, 0)),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    descriptionFa: toStringSafe(row.descriptionFa ?? row.description_fa, ''),
    startsAt: toOptionalString(row.startsAt ?? row.starts_at),
    expiresAt: toOptionalString(row.expiresAt ?? row.expires_at),
    usageLimit: usageLimitRaw !== null ? Math.max(0, Math.floor(usageLimitRaw)) : null,
    usedCount: usedCountRaw !== null ? Math.max(0, Math.floor(usedCountRaw)) : 0,
    perUserLimit: perUserLimitRaw !== null ? Math.max(0, Math.floor(perUserLimitRaw)) : null,
    firstPurchaseOnly: toBooleanSafe(row.firstPurchaseOnly ?? row.first_purchase_only, false),
    ...(allowedUserIds.length > 0 ? { allowedUserIds } : {}),
    ...(allowedUsers.length > 0 ? { allowedUsers } : {}),
    ...(allowedProductIds.length > 0 ? { allowedProductIds } : {}),
    ...(allowedProducts.length > 0 ? { allowedProducts } : {}),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
  };
}

export function normalizeCouponRedemption(raw: unknown, idx = 0): CouponRedemption {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `red-${idx + 1}`),
    couponCode: toStringSafe(row.couponCode ?? row.coupon_code, ''),
    orderCode: toStringSafe(row.orderCode ?? row.order_code, ''),
    userId: toOptionalString(row.userId ?? row.user_id),
    customerName: toOptionalString(row.customerName ?? row.customer_name),
    discountAmount: Math.max(0, toFiniteNumber(row.discountAmount ?? row.discount_amount, 0)),
    redeemedAt: toStringSafe(row.redeemedAt ?? row.redeemed_at ?? row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeBackInStockSubscription(
  raw: unknown,
  idx = 0
): BackInStockSubscription {
  const row = isRecord(raw) ? raw : {};
  const nestedProduct = isRecord(row.products)
    ? row.products
    : isRecord(row.product)
      ? row.product
      : null;
  const nestedUser = isRecord(row.app_users)
    ? row.app_users
    : isRecord(row.user)
      ? row.user
      : null;

  const chRaw = toStringSafe(row.channel, 'email').toLowerCase();
  const channel: BackInStockChannel =
    chRaw === 'sms' || chRaw === 'both' || chRaw === 'in_site' || chRaw === 'push'
      ? chRaw
      : 'email';

  const stRaw = toStringSafe(row.status, 'pending').toLowerCase();
  const status: BackInStockStatus =
    stRaw === 'notified' || stRaw === 'sent'
      ? 'notified'
      : stRaw === 'cancelled' || stRaw === 'canceled'
        ? 'cancelled'
        : 'pending';

  const stockCountOpt = toOptionalFiniteNumber(
    row.productStockCount ??
      row.product_stock_count ??
      nestedProduct?.stockCount ??
      nestedProduct?.stock_count
  );
  const productInStockRaw =
    row.productInStock ??
    row.product_in_stock ??
    nestedProduct?.inStock ??
    nestedProduct?.in_stock;

  return {
    id: toStringSafe(row.id, `bis-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id ?? nestedProduct?.id, ''),
    productNameFa: toOptionalString(
      row.productNameFa ??
        row.product_name_fa ??
        nestedProduct?.nameFa ??
        nestedProduct?.name_fa
    ),
    productImage: toOptionalString(
      row.productImage ??
        row.product_image ??
        nestedProduct?.image ??
        nestedProduct?.image_url
    ),
    ...(productInStockRaw !== undefined
      ? { productInStock: toBooleanSafe(productInStockRaw, false) }
      : stockCountOpt !== null
        ? { productInStock: stockCountOpt > 0 }
        : {}),
    ...(stockCountOpt !== null
      ? { productStockCount: Math.max(0, Math.floor(stockCountOpt)) }
      : {}),
    variantId: toOptionalString(row.variantId ?? row.variant_id),
    variantLabel: toOptionalString(row.variantLabel ?? row.variant_label),
    userId: toOptionalString(row.userId ?? row.user_id ?? nestedUser?.id),
    customerName: toOptionalString(
      row.customerName ??
        row.customer_name ??
        nestedUser?.fullName ??
        nestedUser?.full_name
    ),
    email: toOptionalString(row.email ?? nestedUser?.email),
    phone: toOptionalString(row.phone ?? nestedUser?.phone),
    channel,
    status,
    notifiedAt: toOptionalString(row.notifiedAt ?? row.notified_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizePaymentTransaction(raw: unknown, idx = 0): PaymentTransaction {
  const row = isRecord(raw) ? raw : {};
  const statusRaw = toStringSafe(row.status, 'pending').toLowerCase();
  const status: PaymentTransactionStatus =
    statusRaw === 'paid' ||
    statusRaw === 'failed' ||
    statusRaw === 'refunded' ||
    statusRaw === 'partially_refunded'
      ? statusRaw
      : 'pending';
  const reconRaw = toStringSafe(
    row.reconciliationStatus ?? row.reconciliation_status,
    'unmatched'
  ).toLowerCase();
  const reconciliationStatus: PaymentReconciliationStatus =
    reconRaw === 'matched' || reconRaw === 'discrepancy' ? reconRaw : 'unmatched';

  return {
    id: toStringSafe(row.id, `pay-${idx + 1}`),
    orderId: toOptionalString(row.orderId ?? row.order_id),
    orderCode: toStringSafe(row.orderCode ?? row.order_code, ''),
    gateway: toStringSafe(row.gateway, 'shaparak'),
    authority: toOptionalString(row.authority),
    shaparakRef: toOptionalString(row.shaparakRef ?? row.shaparak_ref),
    amountToman: Math.max(0, toFiniteNumber(row.amountToman ?? row.amount_toman ?? row.amount, 0)),
    status,
    reconciliationStatus,
    verifiedAt: toOptionalString(row.verifiedAt ?? row.verified_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeOrderReturn(raw: unknown, idx = 0): OrderReturnRecord {
  const row = isRecord(raw) ? raw : {};
  const statusRaw = toStringSafe(row.status, 'requested').toLowerCase();
  const status: OrderReturnStatus =
    statusRaw === 'approved' ||
    statusRaw === 'received' ||
    statusRaw === 'refunded' ||
    statusRaw === 'rejected'
      ? statusRaw
      : 'requested';

  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: OrderReturnItem[] = rawItems
    .map((entry): OrderReturnItem | null => {
      if (!isRecord(entry)) return null;
      return {
        productId: toOptionalString(entry.productId ?? entry.product_id) ?? undefined,
        sku: toOptionalString(entry.sku) ?? undefined,
        nameFa: toStringSafe(entry.nameFa ?? entry.name_fa ?? entry.name, 'کالا'),
        qty: Math.max(1, Math.floor(toFiniteNumber(entry.qty ?? entry.quantity, 1))),
        unitPrice: toOptionalFiniteNumber(entry.unitPrice ?? entry.unit_price) ?? undefined,
      };
    })
    .filter((entry): entry is OrderReturnItem => entry !== null);

  return {
    id: toStringSafe(row.id, `ret-${idx + 1}`),
    returnCode: toStringSafe(row.returnCode ?? row.return_code, `RMA-${idx + 1}`),
    orderId: toOptionalString(row.orderId ?? row.order_id),
    orderCode: toStringSafe(row.orderCode ?? row.order_code, ''),
    customerId: toOptionalString(row.customerId ?? row.customer_id),
    customerName: toOptionalString(row.customerName ?? row.customer_name),
    customerPhone: toOptionalString(row.customerPhone ?? row.customer_phone),
    reason: toStringSafe(row.reason, ''),
    items,
    refundAmount: Math.max(0, toFiniteNumber(row.refundAmount ?? row.refund_amount, 0)),
    restoreStock: toBooleanSafe(row.restoreStock ?? row.restore_stock, true),
    status,
    adminNote: toOptionalString(row.adminNote ?? row.admin_note),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeShippingMethod(raw: unknown, idx = 0): ShippingMethod {
  const row = isRecord(raw) ? raw : {};
  const rawCities = row.supportedCities ?? row.supported_cities;
  const supportedCities = Array.isArray(rawCities)
    ? rawCities.map((c) => toStringSafe(c).trim()).filter(Boolean)
    : [];

  return {
    id: toStringSafe(row.id, `ship-${idx + 1}`),
    code: toStringSafe(row.code, `ship_${idx + 1}`),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa, 'روش ارسال'),
    carrier: toStringSafe(row.carrier, 'post_pishtaz'),
    descriptionFa: toStringSafe(row.descriptionFa ?? row.description_fa, ''),
    baseCostToman: Math.max(0, toFiniteNumber(row.baseCostToman ?? row.base_cost_toman, 0)),
    freeAboveToman: toOptionalFiniteNumber(row.freeAboveToman ?? row.free_above_toman),
    estimatedDays: toStringSafe(row.estimatedDays ?? row.estimated_days, '۱ تا ۳ روز کاری'),
    supportedCities,
    isExpress: toBooleanSafe(row.isExpress ?? row.is_express, false),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeSupplier(raw: unknown, idx = 0): SupplierItem {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `sup-${idx + 1}`),
    nameFa: toStringSafe(row.nameFa ?? row.name_fa ?? row.name, 'تامین‌کننده'),
    contactName: toOptionalString(row.contactName ?? row.contact_name),
    phone: toOptionalString(row.phone),
    city: toOptionalString(row.city),
    taxId: toOptionalString(row.taxId ?? row.tax_id),
    notes: toOptionalString(row.notes),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizePurchaseOrder(raw: unknown, idx = 0): PurchaseOrder {
  const row = isRecord(raw) ? raw : {};
  const statusRaw = toStringSafe(row.status, 'draft').toLowerCase();
  const status: PurchaseOrderStatus =
    statusRaw === 'ordered' || statusRaw === 'received' || statusRaw === 'cancelled'
      ? statusRaw
      : 'draft';

  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: PurchaseOrderLineItem[] = rawItems
    .map((entry): PurchaseOrderLineItem | null => {
      if (!isRecord(entry)) return null;
      return {
        id: toOptionalString(entry.id) ?? undefined,
        variantId: toStringSafe(entry.variantId ?? entry.variant_id, ''),
        sku: toStringSafe(entry.sku, ''),
        productNameFa: toOptionalString(entry.productNameFa ?? entry.product_name_fa),
        quantity: Math.max(1, Math.floor(toFiniteNumber(entry.quantity ?? entry.qty, 1))),
        unitCostToman: Math.max(
          0,
          toFiniteNumber(entry.unitCostToman ?? entry.unit_cost_toman, 0)
        ),
      };
    })
    .filter((entry): entry is PurchaseOrderLineItem => entry !== null);

  return {
    id: toStringSafe(row.id, `po-${idx + 1}`),
    poNumber: toStringSafe(row.poNumber ?? row.po_number, `PO-${idx + 1}`),
    supplierId: toOptionalString(row.supplierId ?? row.supplier_id),
    supplierNameFa: toOptionalString(row.supplierNameFa ?? row.supplier_name_fa),
    warehouseId: toOptionalString(row.warehouseId ?? row.warehouse_id),
    warehouseNameFa: toOptionalString(row.warehouseNameFa ?? row.warehouse_name_fa),
    status,
    totalCostToman: Math.max(0, toFiniteNumber(row.totalCostToman ?? row.total_cost_toman, 0)),
    note: toOptionalString(row.note),
    items,
    receivedAt: toOptionalString(row.receivedAt ?? row.received_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeSupportTicket(raw: unknown, idx = 0): SupportTicket {
  const row = isRecord(raw) ? raw : {};
  const statusRaw = toStringSafe(row.status, 'open');
  const status: TicketStatus =
    statusRaw === 'in_progress' || statusRaw === 'resolved' ? statusRaw : 'open';
  const priorityRaw = toStringSafe(row.priority, 'normal').toLowerCase();
  const priority: TicketPriority =
    priorityRaw === 'low' || priorityRaw === 'high' || priorityRaw === 'urgent'
      ? priorityRaw
      : 'normal';
  return {
    id: toStringSafe(row.id, `ticket-${idx + 1}`),
    ticketCode: toStringSafe(row.ticketCode ?? row.ticket_code, ''),
    userId: toOptionalString(row.userId ?? row.user_id),
    fullName: toStringSafe(row.fullName ?? row.full_name, 'کاربر'),
    phone: toStringSafe(row.phone, ''),
    email: toOptionalString(row.email ?? row.userEmail ?? row.user_email),
    department: toStringSafe(row.department, 'پشتیبانی عمومی'),
    orderCode: toOptionalString(row.orderCode ?? row.order_code),
    message: toStringSafe(row.message, ''),
    status,
    priority,
    slaDueAt: toOptionalString(row.slaDueAt ?? row.sla_due_at),
    assignedTo: toOptionalString(row.assignedTo ?? row.assigned_to),
    internalNote: toOptionalString(row.internalNote ?? row.internal_note),
    adminReply: toOptionalString(row.adminReply ?? row.admin_reply),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function parseTicketMutationResponse(raw: unknown): {
  ticket: SupportTicket;
  notifications: { statusChangedDispatched: boolean; replyDispatched: boolean };
} {
  const ticket = parseEntityWrapper(
    raw,
    ['ticket', 'data'],
    normalizeSupportTicket,
    'پاسخ سرور پس از به‌روزرسانی تیکت معتبر نیست.'
  );
  const root = isRecord(raw) ? raw : {};
  const notifRaw = isRecord(root.notifications) ? root.notifications : {};
  return {
    ticket,
    notifications: {
      statusChangedDispatched: toBooleanSafe(
        notifRaw.statusChangedDispatched ?? notifRaw.status_changed_dispatched,
        false
      ),
      replyDispatched: toBooleanSafe(
        notifRaw.replyDispatched ?? notifRaw.reply_dispatched,
        false
      ),
    },
  };
}

export function normalizeProductQuestion(raw: unknown, idx = 0): ProductQuestion {
  const row = isRecord(raw) ? raw : {};
  const nestedProduct = isRecord(row.products)
    ? row.products
    : isRecord(row.product)
      ? row.product
      : null;
  return {
    id: toStringSafe(row.id, `qa-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    productNameFa: toOptionalString(
      row.productNameFa ??
        row.product_name_fa ??
        nestedProduct?.nameFa ??
        nestedProduct?.name_fa ??
        nestedProduct?.title
    ),
    authorName: toStringSafe(
      row.authorName ??
        row.author_name ??
        row.author ??
        row.fullName ??
        row.full_name ??
        row.userName ??
        row.user_name,
      'کاربر'
    ),
    question: toStringSafe(row.question ?? row.question_text ?? row.body ?? row.content, ''),
    answer: toOptionalString(row.answer ?? row.answer_text ?? row.reply),
    isPublished: toBooleanSafe(row.isPublished ?? row.is_published, false),
    answeredBy: toOptionalString(row.answeredBy ?? row.answered_by),
    answeredAt: toOptionalString(row.answeredAt ?? row.answered_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeCmsPost(raw: unknown, idx = 0): CmsPost {
  const row = isRecord(raw) ? raw : {};
  const stRaw = toOptionalString(row.status)?.toLowerCase();
  const status: CmsPostStatus = stRaw
    ? stRaw === 'published'
      ? 'published'
      : 'draft'
    : toBooleanSafe(row.isPublished ?? row.is_published, false)
      ? 'published'
      : 'draft';
  return {
    id: toStringSafe(row.id, `post-${idx + 1}`),
    slug: toStringSafe(row.slug, `post-${idx + 1}`),
    titleFa: toStringSafe(row.titleFa ?? row.title_fa ?? row.title, 'مقاله بدون عنوان'),
    excerptFa: toOptionalString(row.excerptFa ?? row.excerpt_fa ?? row.excerpt),
    contentFa: toStringSafe(row.contentFa ?? row.content_fa ?? row.content, ''),
    coverImage: toOptionalString(row.coverImage ?? row.cover_image),
    coverImageAlt: toOptionalString(row.coverImageAlt ?? row.cover_image_alt),
    categoryFa: toStringSafe(row.categoryFa ?? row.category_fa ?? row.category, 'اخبار و بررسی'),
    status,
    seoTitle: toOptionalString(row.seoTitle ?? row.seo_title),
    seoDescription: toOptionalString(row.seoDescription ?? row.seo_description),
    canonicalUrl: toOptionalString(row.canonicalUrl ?? row.canonical_url),
    publishedAt: toOptionalString(row.publishedAt ?? row.published_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

export function normalizeCmsBanner(raw: unknown, idx = 0): CmsBanner {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `ban-${idx + 1}`),
    titleFa: toStringSafe(row.titleFa ?? row.title_fa ?? row.title, 'بنر'),
    subtitleFa: toOptionalString(row.subtitleFa ?? row.subtitle_fa),
    imageUrl: toStringSafe(row.imageUrl ?? row.image_url, ''),
    linkUrl: toOptionalString(row.linkUrl ?? row.link_url),
    placement: toStringSafe(row.placement, 'home_hero'),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
  };
}

export function normalizeHomeHeroSlide(raw: unknown, idx = 0): HomeHeroSlideDTO {
  const row = isRecord(raw) ? raw : {};
  const productIdRaw = toOptionalString(row.productId ?? row.product_id);
  const discountBadgeRaw = toOptionalString(row.discountBadge ?? row.discount_badge);
  const rawSortOrder = Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1));

  return {
    id: toStringSafe(row.id, `slide-${idx + 1}`),
    ...(productIdRaw ? { productId: productIdRaw } : {}),
    badge: toStringSafe(row.badge, ''),
    title: toStringSafe(row.title, ''),
    subtitle: toStringSafe(row.subtitle, ''),
    ctaLabel: toStringSafe(row.ctaLabel ?? row.cta_label, ''),
    ctaHref: toStringSafe(row.ctaHref ?? row.cta_href, ''),
    secondaryLabel: toStringSafe(row.secondaryLabel ?? row.secondary_label, ''),
    secondaryHref: toStringSafe(row.secondaryHref ?? row.secondary_href, ''),
    image: toStringSafe(row.image ?? row.imageUrl ?? row.image_url, ''),
    ...(discountBadgeRaw ? { discountBadge: discountBadgeRaw } : {}),
    captionTitle: toStringSafe(row.captionTitle ?? row.caption_title, ''),
    captionSub: toStringSafe(row.captionSub ?? row.caption_sub, ''),
    sortOrder: rawSortOrder >= 1 ? rawSortOrder : idx + 1,
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
  };
}

export function normalizeCmsFaq(raw: unknown, idx = 0): CmsFaq {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `faq-${idx + 1}`),
    categoryFa: toStringSafe(row.categoryFa ?? row.category_fa, 'عمومی'),
    questionFa: toStringSafe(row.questionFa ?? row.question_fa ?? row.question, ''),
    answerFa: toStringSafe(row.answerFa ?? row.answer_fa ?? row.answer, ''),
    sortOrder: Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1)),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
  };
}

function parseNotificationChannel(raw: unknown): NotificationChannel {
  const clean = toStringSafe(raw, 'in_site').toLowerCase();
  if (clean === 'sms' || clean === 'email' || clean === 'push' || clean === 'in_site') {
    return clean;
  }
  return 'in_site';
}

function parseNotificationChannelArray(raw: unknown, fallback?: NotificationChannel): NotificationChannel[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string' && raw.trim()
      ? raw.split(',').map((s) => s.trim())
      : [];
  const result: NotificationChannel[] = [];
  for (const item of list) {
    const ch = parseNotificationChannel(item);
    if (!result.includes(ch)) result.push(ch);
  }
  if (result.length === 0 && fallback) {
    result.push(fallback);
  }
  return result.length > 0 ? result : ['in_site'];
}

export function normalizeAdminNotification(raw: unknown, idx = 0): AdminNotification {
  const row = isRecord(raw) ? raw : {};
  const channel = parseNotificationChannel(row.channel);
  const channels = parseNotificationChannelArray(row.channels, channel);
  const scopeRaw = toStringSafe(row.audienceScope ?? row.audience_scope, 'user').toLowerCase();
  const audienceScope =
    scopeRaw === 'admin' || scopeRaw === 'broadcast' ? scopeRaw : 'user';
  return {
    id: toStringSafe(row.id, `notif-${idx + 1}`),
    type: toStringSafe(row.type ?? row.eventType ?? row.event_type, 'in_site'),
    channel,
    channels,
    title: toStringSafe(row.title, ''),
    description: toOptionalString(row.description ?? row.message ?? row.body),
    link: toOptionalString(row.link ?? row.linkUrl ?? row.link_url),
    targetUserId: toOptionalString(row.targetUserId ?? row.target_user_id ?? row.userId ?? row.user_id),
    targetUserName: toOptionalString(row.targetUserName ?? row.target_user_name ?? row.customerName ?? row.customer_name),
    targetEmail: toOptionalString(row.targetEmail ?? row.target_email ?? row.recipientEmail ?? row.recipient_email),
    targetPhone: toOptionalString(row.targetPhone ?? row.target_phone ?? row.recipientPhone ?? row.recipient_phone),
    audienceScope,
    metadata: isRecord(row.metadata) ? row.metadata : undefined,
    isRead: toBooleanSafe(row.isRead ?? row.is_read, false),
    readAt: toOptionalString(row.readAt ?? row.read_at),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, new Date().toISOString()),
  };
}

function normalizeChannelConfig(
  raw: unknown,
  fallback: NotificationChannelConfig
): NotificationChannelConfig {
  if (!isRecord(raw)) return { ...fallback };
  return {
    inSite: toBooleanSafe(raw.inSite ?? raw.in_site, fallback.inSite),
    sms: toBooleanSafe(raw.sms, fallback.sms),
    email: toBooleanSafe(raw.email, fallback.email),
    push: toBooleanSafe(raw.push, fallback.push),
  };
}

export function normalizeNotificationPreferences(raw: unknown): NotificationPreferences {
  const defaults = createDefaultNotificationPreferences();
  const root = isRecord(raw)
    ? isRecord(raw.preferences)
      ? raw.preferences
      : isRecord(raw.data)
        ? raw.data
        : raw
    : {};

  const eventsRaw = isRecord(root.events) ? root.events : {};
  const events = { ...defaults.events };
  for (const eventType of NOTIFICATION_EVENT_TYPES) {
    events[eventType] = normalizeChannelConfig(
      eventsRaw[eventType],
      defaults.events[eventType]
    );
  }

  return {
    enabled: toBooleanSafe(root.enabled, defaults.enabled),
    channels: normalizeChannelConfig(root.channels, defaults.channels),
    events,
    quietHoursEnabled: toBooleanSafe(
      root.quietHoursEnabled ?? root.quiet_hours_enabled,
      defaults.quietHoursEnabled
    ),
    quietHoursStart: toStringSafe(
      root.quietHoursStart ?? root.quiet_hours_start,
      defaults.quietHoursStart
    ),
    quietHoursEnd: toStringSafe(
      root.quietHoursEnd ?? root.quiet_hours_end,
      defaults.quietHoursEnd
    ),
    browserPushSubscribed: toBooleanSafe(
      root.browserPushSubscribed ?? root.browser_push_subscribed,
      defaults.browserPushSubscribed
    ),
    updatedAt: toOptionalString(root.updatedAt ?? root.updated_at) ?? undefined,
  };
}

export function normalizeNotificationDispatchResult(raw: unknown): NotificationDispatchResult {
  const row = isRecord(raw) ? raw : {};
  const rawChannelResults = Array.isArray(row.channelResults ?? row.channel_results)
    ? ((row.channelResults ?? row.channel_results) as unknown[])
    : [];
  const channelResults: NotificationChannelDeliverySummary[] = rawChannelResults
    .map((entry): NotificationChannelDeliverySummary | null => {
      if (!isRecord(entry)) return null;
      const ch = toStringSafe(entry.channel, 'in_site').toLowerCase();
      const channel: NotificationChannel = NOTIFICATION_CHANNELS.includes(
        ch as NotificationChannel
      )
        ? (ch as NotificationChannel)
        : 'in_site';
      return {
        channel,
        attempted: Math.max(0, Math.floor(toFiniteNumber(entry.attempted, 0))),
        sent: Math.max(0, Math.floor(toFiniteNumber(entry.sent, 0))),
        failed: Math.max(0, Math.floor(toFiniteNumber(entry.failed, 0))),
        note: toOptionalString(entry.note) ?? undefined,
      };
    })
    .filter((entry): entry is NotificationChannelDeliverySummary => entry !== null);

  return {
    notification: isRecord(row.notification)
      ? normalizeAdminNotification(row.notification)
      : undefined,
    sentCount: Math.max(0, Math.floor(toFiniteNumber(row.sentCount ?? row.sent_count, 0))),
    failedCount: Math.max(0, Math.floor(toFiniteNumber(row.failedCount ?? row.failed_count, 0))),
    channelResults,
    message: toOptionalString(row.message) ?? undefined,
  };
}

export function normalizeNotificationDispatchLog(
  raw: unknown,
  idx = 0
): NotificationDispatchLog {
  const row = isRecord(raw) ? raw : {};
  const audRaw = toStringSafe(
    row.audienceMode ?? row.audience_mode ?? row.recipientMode ?? row.recipient_mode,
    'single'
  ).toLowerCase();
  const audienceMode =
    audRaw === 'all_customers' ||
    audRaw === 'selected_users' ||
    audRaw === 'newsletter' ||
    audRaw === 'custom_contacts'
      ? audRaw
      : audRaw === 'selected' || audRaw === 'targeted'
        ? 'selected_users'
        : audRaw === 'custom'
          ? 'custom_contacts'
          : 'single';

  const fallbackChannel: NotificationChannel =
    row.channel !== undefined
      ? parseNotificationChannel(row.channel)
      : row.recipientEmail !== undefined || row.recipient_email !== undefined || row.to !== undefined
        ? 'email'
        : row.recipientPhone !== undefined || row.recipient_phone !== undefined
          ? 'sms'
          : 'in_site';

  const statusRaw = toStringSafe(row.status, '').toLowerCase();
  const explicitSent = toOptionalFiniteNumber(row.sentCount ?? row.sent_count);
  const explicitFailed = toOptionalFiniteNumber(row.failedCount ?? row.failed_count);
  const inferredSent =
    explicitSent !== null
      ? Math.max(0, Math.floor(explicitSent))
      : statusRaw === 'sent' || statusRaw === 'delivered' || statusRaw === 'success'
        ? 1
        : 0;
  const inferredFailed =
    explicitFailed !== null
      ? Math.max(0, Math.floor(explicitFailed))
      : statusRaw === 'failed' || statusRaw === 'error'
        ? 1
        : 0;

  return {
    id: toStringSafe(row.id, `nlog-${idx + 1}`),
    eventType: toStringSafe(row.eventType ?? row.event_type, 'in_site') as NotificationEventType,
    channels: parseNotificationChannelArray(row.channels, fallbackChannel),
    audienceMode,
    title: toStringSafe(row.title ?? row.subject, ''),
    message: toStringSafe(row.message ?? row.body ?? row.description, ''),
    recipientCount: Math.max(
      0,
      Math.floor(toFiniteNumber(row.recipientCount ?? row.recipient_count, 0))
    ),
    sentCount: inferredSent,
    failedCount: inferredFailed,
    createdBy: toOptionalString(row.createdBy ?? row.created_by),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, new Date().toISOString()),
  };
}

export function normalizeProductReview(raw: unknown, idx = 0): ProductReview {
  const row = isRecord(raw) ? raw : {};
  const nestedProduct = isRecord(row.products)
    ? row.products
    : isRecord(row.product)
      ? row.product
      : null;
  return {
    id: toStringSafe(row.id, `rev-${idx + 1}`),
    productId: toStringSafe(row.productId ?? row.product_id, ''),
    productNameFa:
      toOptionalString(
        row.productNameFa ??
          row.product_name_fa ??
          nestedProduct?.nameFa ??
          nestedProduct?.name_fa
      ) ?? undefined,
    author: toStringSafe(row.author ?? row.author_name ?? row.full_name, 'کاربر'),
    authorUserId: toOptionalString(row.authorUserId ?? row.author_user_id),
    rating: Math.min(5, Math.max(1, Math.round(toFiniteNumber(row.rating, 5)))),
    comment: toStringSafe(row.comment, ''),
    verified: toBooleanSafe(row.verified, false),
    isApproved: toBooleanSafe(row.isApproved ?? row.is_approved, false),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeNewsletterSubscriber(raw: unknown, idx = 0): NewsletterSubscriber {
  const row = isRecord(raw) ? raw : {};
  return {
    id: toStringSafe(row.id, `sub-${idx + 1}`),
    contact: toStringSafe(row.contact ?? row.email ?? row.phone, ''),
    createdAt: toStringSafe(row.createdAt ?? row.created_at, ''),
  };
}

export function normalizeStoreSettings(raw: unknown): StoreSettingEntry[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item): StoreSettingEntry | null => {
        if (!isRecord(item)) return null;
        const key = toStringSafe(item.key, '').trim();
        if (!key) return null;
        return {
          key,
          value: item.value,
          updatedAt: toOptionalString(item.updatedAt ?? item.updated_at) ?? undefined,
        };
      })
      .filter((item): item is StoreSettingEntry => item !== null);
  }
  if (!isRecord(raw)) {
    throw new ApiError('ساختار پاسخ تنظیمات فروشگاه نامعتبر است.', 502, undefined, raw);
  }
  const nested = raw.settings ?? raw.items ?? raw.data;
  if (Array.isArray(nested)) {
    return normalizeStoreSettings(nested);
  }
  const mapSource = isRecord(nested) ? nested : raw;
  return Object.entries(mapSource)
    .filter(([k]) => !['ok', 'success', 'updated', 'total'].includes(k))
    .map(([key, value]) => ({ key, value }));
}

function normalizeStoreHolidays(raw: unknown): StoreHolidayItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item, idx): StoreHolidayItem | null => {
      if (!isRecord(item)) return null;
      return {
        id: toStringSafe(item.id, `hol-${idx + 1}`),
        dateJalali: toStringSafe(item.dateJalali ?? item.date_jalali, ''),
        title: toStringSafe(item.title, ''),
        isActive: toBooleanSafe(item.isActive ?? item.is_active, true),
      };
    })
    .filter((item): item is StoreHolidayItem => item !== null);
}

function normalizeStorePaymentMethods(
  raw: unknown,
  fallback: StorePaymentMethodConfig[]
): StorePaymentMethodConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback.map((m) => ({ ...m }));
  return raw
    .map((item, idx): StorePaymentMethodConfig | null => {
      if (!isRecord(item)) return null;
      const id = toStringSafe(item.id, fallback[idx]?.id ?? `pm-${idx + 1}`).trim();
      if (!id) return null;
      const def = fallback.find((f) => f.id === id) ?? fallback[idx];
      return {
        id,
        label: toStringSafe(item.label, def?.label ?? id),
        description: toStringSafe(item.description, def?.description ?? ''),
        badgeText: toStringSafe(item.badgeText ?? item.badge_text, def?.badgeText ?? ''),
        isActive: toBooleanSafe(item.isActive ?? item.is_active, def?.isActive ?? true),
        minAmount:
          item.minAmount !== undefined || item.min_amount !== undefined
            ? toOptionalFiniteNumber(item.minAmount ?? item.min_amount)
            : def?.minAmount ?? null,
        maxAmount:
          item.maxAmount !== undefined || item.max_amount !== undefined
            ? toOptionalFiniteNumber(item.maxAmount ?? item.max_amount)
            : def?.maxAmount ?? null,
      };
    })
    .filter((item): item is StorePaymentMethodConfig => item !== null);
}

function normalizeStoreShippingMethods(
  raw: unknown,
  fallback: StoreShippingMethodConfig[]
): StoreShippingMethodConfig[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback.map((m) => ({ ...m }));
  return raw
    .map((item, idx): StoreShippingMethodConfig | null => {
      if (!isRecord(item)) return null;
      const code = toStringSafe(item.code, fallback[idx]?.code ?? `ship_${idx + 1}`).trim();
      const def = fallback.find((f) => f.code === code) ?? fallback[idx];
      const slotRaw = toStringSafe(item.deliverySlot ?? item.delivery_slot, def?.deliverySlot ?? 'standard');
      return {
        id: toStringSafe(item.id, def?.id ?? `ship-${idx + 1}`),
        code,
        label: toStringSafe(item.label ?? item.nameFa ?? item.name_fa, def?.label ?? code),
        description: toStringSafe(item.description ?? item.descriptionFa ?? item.description_fa, def?.description ?? ''),
        deliverySlot: slotRaw === 'express' ? 'express' : 'standard',
        baseCostToman: Math.max(0, Math.round(toFiniteNumber(item.baseCostToman ?? item.base_cost_toman, def?.baseCostToman ?? 0))),
        freeAboveToman:
          item.freeAboveToman !== undefined || item.free_above_toman !== undefined
            ? toOptionalFiniteNumber(item.freeAboveToman ?? item.free_above_toman)
            : def?.freeAboveToman ?? null,
        estimatedDays: toStringSafe(item.estimatedDays ?? item.estimated_days, def?.estimatedDays ?? ''),
        tehranOnly: toBooleanSafe(item.tehranOnly ?? item.tehran_only, def?.tehranOnly ?? false),
        isActive: toBooleanSafe(item.isActive ?? item.is_active, def?.isActive ?? true),
        sortOrder: Math.floor(toFiniteNumber(item.sortOrder ?? item.sort_order, def?.sortOrder ?? idx + 1)),
      };
    })
    .filter((item): item is StoreShippingMethodConfig => item !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeMenuAccent(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const cleaned = value.trim().toLowerCase();
    if (
      !cleaned ||
      cleaned === 'false' ||
      cleaned === '0' ||
      cleaned === 'no' ||
      cleaned === 'none' ||
      cleaned === 'off' ||
      cleaned === 'normal' ||
      cleaned === 'default'
    ) {
      return false;
    }
    return true;
  }
  return false;
}

function normalizeStoreMenuLinks(
  raw: unknown,
  fallback: StoreMenuLinkItem[]
): StoreMenuLinkItem[] {
  if (!Array.isArray(raw)) return fallback.map((l) => ({ ...l }));
  const seenIds = new Set<string>();
  return raw
    .map((item, idx): StoreMenuLinkItem | null => {
      if (!isRecord(item)) return null;
      const categoryId = toOptionalString(item.categoryId ?? item.category_id);
      const rawId = toStringSafe(item.id, '').trim() || `menu-${idx + 1}`;
      let uniqueId = rawId;
      let suffix = 2;
      while (seenIds.has(uniqueId)) {
        uniqueId = `${rawId}-${suffix}`;
        suffix += 1;
      }
      seenIds.add(uniqueId);
      return {
        id: uniqueId,
        label: toStringSafe(item.label, ''),
        href: toStringSafe(item.href, '/catalog'),
        ...(categoryId ? { categoryId } : {}),
        accent: normalizeMenuAccent(item.accent),
        isActive: toBooleanSafe(item.isActive ?? item.is_active, true),
        sortOrder: Math.floor(toFiniteNumber(item.sortOrder ?? item.sort_order, idx + 1)),
        openInNewTab: toBooleanSafe(item.openInNewTab ?? item.open_in_new_tab, false),
      };
    })
    .filter((item): item is StoreMenuLinkItem => item !== null)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeStoreFooterLinks(
  raw: unknown,
  fallback: StoreFooterLinkItem[]
): StoreFooterLinkItem[] {
  if (!Array.isArray(raw)) return fallback.map((l) => ({ ...l }));
  return raw
    .map((item, idx): StoreFooterLinkItem | null => {
      if (!isRecord(item)) return null;
      return {
        id: toStringSafe(item.id, `flink-${idx + 1}`),
        label: toStringSafe(item.label, ''),
        href: toStringSafe(item.href, '/'),
        isActive: toBooleanSafe(item.isActive ?? item.is_active, true),
      };
    })
    .filter((item): item is StoreFooterLinkItem => item !== null);
}

export function normalizeStoreSettingsPayload(raw: unknown): StoreSettings {
  const defaults = createDefaultStoreSettings();
  const root = isRecord(raw) ? raw : {};

  const identityRaw = isRecord(root.identity) ? root.identity : {};
  const contactRaw = isRecord(root.contact) ? root.contact : {};
  const socialRaw = isRecord(contactRaw.socialLinks ?? contactRaw.social_links)
    ? (contactRaw.socialLinks ?? contactRaw.social_links) as Record<string, unknown>
    : {};
  const scheduleRaw = isRecord(root.schedule) ? root.schedule : {};
  const currencyRaw = isRecord(root.currencyAndTax ?? root.currency_and_tax)
    ? (root.currencyAndTax ?? root.currency_and_tax) as Record<string, unknown>
    : {};
  const taxRaw = isRecord(currencyRaw.tax) ? currencyRaw.tax : {};
  const checkoutRaw = isRecord(root.checkout) ? root.checkout : {};
  const notificationsRaw = isRecord(root.notifications) ? root.notifications : {};
  const smsRaw = isRecord(notificationsRaw.sms) ? notificationsRaw.sms : {};
  const emailRaw = isRecord(notificationsRaw.email) ? notificationsRaw.email : {};
  const homepageRaw = isRecord(root.homepage) ? root.homepage : {};
  const menusRaw = isRecord(root.menus) ? root.menus : {};
  const footerRaw = isRecord(root.footer) ? root.footer : {};
  const maintenanceRaw = isRecord(root.maintenance) ? root.maintenance : {};
  const messagesRaw = isRecord(root.messages) ? root.messages : {};

  const rootPhone = toOptionalString(root.supportPhone ?? root.support_phone);
  const rootFreeShip = toOptionalFiniteNumber(
    root.freeShippingThreshold ?? root.free_shipping_threshold
  );
  const rootAnnouncement = toOptionalString(root.announcementText ?? root.announcement_text);

  const currencyCodeRaw = toStringSafe(
    currencyRaw.currencyCode ?? currencyRaw.currency_code,
    defaults.currencyAndTax.currencyCode
  );
  const priceDisplayUnitRaw = toStringSafe(
    currencyRaw.priceDisplayUnit ?? currencyRaw.price_display_unit,
    defaults.currencyAndTax.priceDisplayUnit
  );
  const numeralRaw = toStringSafe(
    currencyRaw.defaultNumeralMode ?? currencyRaw.default_numeral_mode,
    defaults.currencyAndTax.defaultNumeralMode
  );
  const smsProviderRaw = toStringSafe(smsRaw.provider, defaults.notifications.sms.provider);

  const merged: StoreSettings = {
    identity: {
      storeName: toStringSafe(identityRaw.storeName ?? identityRaw.store_name, defaults.identity.storeName),
      storeNameEn: toStringSafe(identityRaw.storeNameEn ?? identityRaw.store_name_en, defaults.identity.storeNameEn),
      tagline: toStringSafe(identityRaw.tagline, defaults.identity.tagline),
      logoUrl: toStringSafe(identityRaw.logoUrl ?? identityRaw.logo_url, defaults.identity.logoUrl),
      faviconUrl: toStringSafe(identityRaw.faviconUrl ?? identityRaw.favicon_url, defaults.identity.faviconUrl),
    },
    contact: {
      phone: toStringSafe(contactRaw.phone, rootPhone ?? defaults.contact.phone),
      secondaryPhone: toStringSafe(contactRaw.secondaryPhone ?? contactRaw.secondary_phone, defaults.contact.secondaryPhone),
      email: toStringSafe(contactRaw.email, defaults.contact.email),
      supportEmail: toStringSafe(contactRaw.supportEmail ?? contactRaw.support_email, defaults.contact.supportEmail),
      addressFa: toStringSafe(contactRaw.addressFa ?? contactRaw.address_fa, defaults.contact.addressFa),
      postalCode: toStringSafe(contactRaw.postalCode ?? contactRaw.postal_code, defaults.contact.postalCode),
      mapUrl: toStringSafe(contactRaw.mapUrl ?? contactRaw.map_url, defaults.contact.mapUrl),
      socialLinks: {
        instagram: toStringSafe(socialRaw.instagram, defaults.contact.socialLinks.instagram),
        telegram: toStringSafe(socialRaw.telegram, defaults.contact.socialLinks.telegram),
        whatsapp: toStringSafe(socialRaw.whatsapp, defaults.contact.socialLinks.whatsapp),
        aparat: toStringSafe(socialRaw.aparat, defaults.contact.socialLinks.aparat),
        youtube: toStringSafe(socialRaw.youtube, defaults.contact.socialLinks.youtube),
        linkedin: toStringSafe(socialRaw.linkedin, defaults.contact.socialLinks.linkedin),
        twitter: toStringSafe(socialRaw.twitter, defaults.contact.socialLinks.twitter),
        website: toStringSafe(socialRaw.website, defaults.contact.socialLinks.website),
      },
    },
    schedule: {
      workingDaysFa: toStringSafe(scheduleRaw.workingDaysFa ?? scheduleRaw.working_days_fa, defaults.schedule.workingDaysFa),
      workingHoursFa: toStringSafe(scheduleRaw.workingHoursFa ?? scheduleRaw.working_hours_fa, defaults.schedule.workingHoursFa),
      supportHoursFa: toStringSafe(scheduleRaw.supportHoursFa ?? scheduleRaw.support_hours_fa, defaults.schedule.supportHoursFa),
      holidayNotice: toStringSafe(scheduleRaw.holidayNotice ?? scheduleRaw.holiday_notice, defaults.schedule.holidayNotice),
      holidays: normalizeStoreHolidays(scheduleRaw.holidays),
    },
    currencyAndTax: {
      currencyCode: currencyCodeRaw === 'IRR' ? 'IRR' : 'IRT',
      currencyLabel: toStringSafe(currencyRaw.currencyLabel ?? currencyRaw.currency_label, defaults.currencyAndTax.currencyLabel),
      priceDisplayUnit:
        priceDisplayUnitRaw === 'thousand_toman' ||
        priceDisplayUnitRaw === 'million_toman' ||
        priceDisplayUnitRaw === 'rial'
          ? priceDisplayUnitRaw
          : 'toman',
      priceDisplaySuffix: toStringSafe(
        currencyRaw.priceDisplaySuffix ?? currencyRaw.price_display_suffix,
        defaults.currencyAndTax.priceDisplaySuffix
      ),
      defaultNumeralMode: numeralRaw === 'en' ? 'en' : 'fa',
      tax: {
        enabled: toBooleanSafe(taxRaw.enabled, defaults.currencyAndTax.tax.enabled),
        ratePercent: Math.min(
          50,
          Math.max(0, toFiniteNumber(taxRaw.ratePercent ?? taxRaw.rate_percent, defaults.currencyAndTax.tax.ratePercent))
        ),
        labelFa: toStringSafe(taxRaw.labelFa ?? taxRaw.label_fa, defaults.currencyAndTax.tax.labelFa),
        includedInPrices: toBooleanSafe(
          taxRaw.includedInPrices ?? taxRaw.included_in_prices,
          defaults.currencyAndTax.tax.includedInPrices
        ),
      },
    },
    checkout: {
      minOrderAmount: Math.max(
        0,
        Math.round(toFiniteNumber(checkoutRaw.minOrderAmount ?? checkoutRaw.min_order_amount, defaults.checkout.minOrderAmount))
      ),
      freeShippingThreshold: Math.max(
        0,
        Math.round(
          toFiniteNumber(
            checkoutRaw.freeShippingThreshold ?? checkoutRaw.free_shipping_threshold,
            rootFreeShip ?? defaults.checkout.freeShippingThreshold
          )
        )
      ),
      allowGuestCheckout: toBooleanSafe(
        checkoutRaw.allowGuestCheckout ?? checkoutRaw.allow_guest_checkout,
        defaults.checkout.allowGuestCheckout
      ),
      paymentMethods: normalizeStorePaymentMethods(
        checkoutRaw.paymentMethods ?? checkoutRaw.payment_methods,
        defaults.checkout.paymentMethods
      ),
      shippingMethods: normalizeStoreShippingMethods(
        checkoutRaw.shippingMethods ?? checkoutRaw.shipping_methods,
        defaults.checkout.shippingMethods
      ),
    },
    notifications: {
      sms: {
        enabled: toBooleanSafe(smsRaw.enabled, defaults.notifications.sms.enabled),
        provider:
          smsProviderRaw === 'kavenegar' ||
          smsProviderRaw === 'smsir' ||
          smsProviderRaw === 'webhook'
            ? smsProviderRaw
            : 'disabled',
        senderNumber: toStringSafe(smsRaw.senderNumber ?? smsRaw.sender_number, defaults.notifications.sms.senderNumber),
        sendOnOrderPlaced: toBooleanSafe(smsRaw.sendOnOrderPlaced ?? smsRaw.send_on_order_placed, defaults.notifications.sms.sendOnOrderPlaced),
        sendOnPaymentResult: toBooleanSafe(smsRaw.sendOnPaymentResult ?? smsRaw.send_on_payment_result, defaults.notifications.sms.sendOnPaymentResult),
        sendOnStatusChanged: toBooleanSafe(smsRaw.sendOnStatusChanged ?? smsRaw.send_on_status_changed, defaults.notifications.sms.sendOnStatusChanged),
        sendOnBackInStock: toBooleanSafe(smsRaw.sendOnBackInStock ?? smsRaw.send_on_back_in_stock, defaults.notifications.sms.sendOnBackInStock),
        orderPlacedTemplate: toStringSafe(smsRaw.orderPlacedTemplate ?? smsRaw.order_placed_template, defaults.notifications.sms.orderPlacedTemplate),
        statusChangedTemplate: toStringSafe(smsRaw.statusChangedTemplate ?? smsRaw.status_changed_template, defaults.notifications.sms.statusChangedTemplate),
      },
      email: {
        enabled: toBooleanSafe(emailRaw.enabled, defaults.notifications.email.enabled),
        senderName: toStringSafe(emailRaw.senderName ?? emailRaw.sender_name, defaults.notifications.email.senderName),
        fromEmail: toStringSafe(emailRaw.fromEmail ?? emailRaw.from_email, defaults.notifications.email.fromEmail),
        replyToEmail: toStringSafe(emailRaw.replyToEmail ?? emailRaw.reply_to_email, defaults.notifications.email.replyToEmail),
        sendOnOrderPlaced: toBooleanSafe(emailRaw.sendOnOrderPlaced ?? emailRaw.send_on_order_placed, defaults.notifications.email.sendOnOrderPlaced),
        sendOnPaymentResult: toBooleanSafe(emailRaw.sendOnPaymentResult ?? emailRaw.send_on_payment_result, defaults.notifications.email.sendOnPaymentResult),
        sendOnStatusChanged: toBooleanSafe(emailRaw.sendOnStatusChanged ?? emailRaw.send_on_status_changed, defaults.notifications.email.sendOnStatusChanged),
        sendOnWelcome: toBooleanSafe(emailRaw.sendOnWelcome ?? emailRaw.send_on_welcome, defaults.notifications.email.sendOnWelcome),
        sendOnTicketCreated: toBooleanSafe(
          emailRaw.sendOnTicketCreated ?? emailRaw.send_on_ticket_created,
          defaults.notifications.email.sendOnTicketCreated
        ),
        sendOnTicketStatusChanged: toBooleanSafe(
          emailRaw.sendOnTicketStatusChanged ?? emailRaw.send_on_ticket_status_changed,
          defaults.notifications.email.sendOnTicketStatusChanged
        ),
        sendOnTicketReply: toBooleanSafe(
          emailRaw.sendOnTicketReply ?? emailRaw.send_on_ticket_reply,
          defaults.notifications.email.sendOnTicketReply
        ),
        footerSignature: toStringSafe(emailRaw.footerSignature ?? emailRaw.footer_signature, defaults.notifications.email.footerSignature),
      },
    },
    homepage: {
      heroAutoplaySeconds: Math.min(
        20,
        Math.max(2, Math.round(toFiniteNumber(homepageRaw.heroAutoplaySeconds ?? homepageRaw.hero_autoplay_seconds, defaults.homepage.heroAutoplaySeconds)))
      ),
      showHeroSlider: toBooleanSafe(homepageRaw.showHeroSlider ?? homepageRaw.show_hero_slider, defaults.homepage.showHeroSlider),
      showCategoryStrip: toBooleanSafe(homepageRaw.showCategoryStrip ?? homepageRaw.show_category_strip, defaults.homepage.showCategoryStrip),
      showFeaturedDeals: toBooleanSafe(homepageRaw.showFeaturedDeals ?? homepageRaw.show_featured_deals, defaults.homepage.showFeaturedDeals),
      showSpecialDiscountBanner: toBooleanSafe(homepageRaw.showSpecialDiscountBanner ?? homepageRaw.show_special_discount_banner, defaults.homepage.showSpecialDiscountBanner),
      showPopularProducts: toBooleanSafe(homepageRaw.showPopularProducts ?? homepageRaw.show_popular_products, defaults.homepage.showPopularProducts),
      showBrandsSection: toBooleanSafe(homepageRaw.showBrandsSection ?? homepageRaw.show_brands_section, defaults.homepage.showBrandsSection),
      showAnkerBanner: toBooleanSafe(homepageRaw.showAnkerBanner ?? homepageRaw.show_anker_banner, defaults.homepage.showAnkerBanner),
      showInstallmentsBanner: toBooleanSafe(homepageRaw.showInstallmentsBanner ?? homepageRaw.show_installments_banner, defaults.homepage.showInstallmentsBanner),
      showWhyUsSection: toBooleanSafe(homepageRaw.showWhyUsSection ?? homepageRaw.show_why_us_section, defaults.homepage.showWhyUsSection),
      showRecentlyViewed: toBooleanSafe(homepageRaw.showRecentlyViewed ?? homepageRaw.show_recently_viewed, defaults.homepage.showRecentlyViewed),
      showBlogSection: toBooleanSafe(homepageRaw.showBlogSection ?? homepageRaw.show_blog_section, defaults.homepage.showBlogSection),
      showTestimonials: toBooleanSafe(homepageRaw.showTestimonials ?? homepageRaw.show_testimonials, defaults.homepage.showTestimonials),
      featuredDealsTitle: toStringSafe(homepageRaw.featuredDealsTitle ?? homepageRaw.featured_deals_title, defaults.homepage.featuredDealsTitle),
      featuredDealsSubtitle: toStringSafe(homepageRaw.featuredDealsSubtitle ?? homepageRaw.featured_deals_subtitle, defaults.homepage.featuredDealsSubtitle),
      specialDiscountBannerBadge: toStringSafe(homepageRaw.specialDiscountBannerBadge ?? homepageRaw.special_discount_banner_badge, defaults.homepage.specialDiscountBannerBadge),
      specialDiscountBannerTitle: toStringSafe(homepageRaw.specialDiscountBannerTitle ?? homepageRaw.special_discount_banner_title, defaults.homepage.specialDiscountBannerTitle),
      specialDiscountBannerBody: toStringSafe(homepageRaw.specialDiscountBannerBody ?? homepageRaw.special_discount_banner_body, defaults.homepage.specialDiscountBannerBody),
      popularProductsTitle: toStringSafe(homepageRaw.popularProductsTitle ?? homepageRaw.popular_products_title, defaults.homepage.popularProductsTitle),
      brandsTitle: toStringSafe(homepageRaw.brandsTitle ?? homepageRaw.brands_title, defaults.homepage.brandsTitle),
      blogTitle: toStringSafe(homepageRaw.blogTitle ?? homepageRaw.blog_title, defaults.homepage.blogTitle),
    },
    menus: {
      headerLinks: normalizeStoreMenuLinks(
        menusRaw.headerLinks ?? menusRaw.header_links,
        defaults.menus.headerLinks
      ),
    },
    footer: {
      aboutTitle: toStringSafe(footerRaw.aboutTitle ?? footerRaw.about_title, defaults.footer.aboutTitle),
      aboutText: toStringSafe(footerRaw.aboutText ?? footerRaw.about_text, defaults.footer.aboutText),
      copyrightText: toStringSafe(footerRaw.copyrightText ?? footerRaw.copyright_text, defaults.footer.copyrightText),
      rightTagline: toStringSafe(footerRaw.rightTagline ?? footerRaw.right_tagline, defaults.footer.rightTagline),
      showTrustPillars: toBooleanSafe(footerRaw.showTrustPillars ?? footerRaw.show_trust_pillars, defaults.footer.showTrustPillars),
      showNewsletter: toBooleanSafe(footerRaw.showNewsletter ?? footerRaw.show_newsletter, defaults.footer.showNewsletter),
      newsletterTitle: toStringSafe(footerRaw.newsletterTitle ?? footerRaw.newsletter_title, defaults.footer.newsletterTitle),
      newsletterDescription: toStringSafe(footerRaw.newsletterDescription ?? footerRaw.newsletter_description, defaults.footer.newsletterDescription),
      quickLinks: normalizeStoreFooterLinks(footerRaw.quickLinks ?? footerRaw.quick_links, defaults.footer.quickLinks),
      customerServiceLinks: normalizeStoreFooterLinks(
        footerRaw.customerServiceLinks ?? footerRaw.customer_service_links,
        defaults.footer.customerServiceLinks
      ),
    },
    maintenance: {
      enabled: toBooleanSafe(maintenanceRaw.enabled, defaults.maintenance.enabled),
      allowAdminBypass: toBooleanSafe(maintenanceRaw.allowAdminBypass ?? maintenanceRaw.allow_admin_bypass, defaults.maintenance.allowAdminBypass),
      title: toStringSafe(maintenanceRaw.title, defaults.maintenance.title),
      message: toStringSafe(maintenanceRaw.message, defaults.maintenance.message),
      expectedReturnLabel: toStringSafe(maintenanceRaw.expectedReturnLabel ?? maintenanceRaw.expected_return_label, defaults.maintenance.expectedReturnLabel),
    },
    messages: {
      announcementActive: toBooleanSafe(messagesRaw.announcementActive ?? messagesRaw.announcement_active, defaults.messages.announcementActive),
      announcementText: toStringSafe(messagesRaw.announcementText ?? messagesRaw.announcement_text, rootAnnouncement ?? defaults.messages.announcementText),
      announcementLink: toStringSafe(messagesRaw.announcementLink ?? messagesRaw.announcement_link, defaults.messages.announcementLink),
      topSecurityBadgeText: toStringSafe(messagesRaw.topSecurityBadgeText ?? messagesRaw.top_security_badge_text, defaults.messages.topSecurityBadgeText),
      holidayBannerMessage: toStringSafe(messagesRaw.holidayBannerMessage ?? messagesRaw.holiday_banner_message, defaults.messages.holidayBannerMessage),
      cartNotice: toStringSafe(messagesRaw.cartNotice ?? messagesRaw.cart_notice, defaults.messages.cartNotice),
      checkoutNotice: toStringSafe(messagesRaw.checkoutNotice ?? messagesRaw.checkout_notice, defaults.messages.checkoutNotice),
      emptyCartMessage: toStringSafe(messagesRaw.emptyCartMessage ?? messagesRaw.empty_cart_message, defaults.messages.emptyCartMessage),
      orderSuccessMessage: toStringSafe(messagesRaw.orderSuccessMessage ?? messagesRaw.order_success_message, defaults.messages.orderSuccessMessage),
      outOfStockMessage: toStringSafe(messagesRaw.outOfStockMessage ?? messagesRaw.out_of_stock_message, defaults.messages.outOfStockMessage),
    },
    updatedAt: toOptionalString(root.updatedAt ?? root.updated_at) ?? undefined,
  };

  return syncDerivedRootFields(merged);
}

export function normalizeStoreProviderStatus(raw: unknown): StoreProviderStatus {
  const defaults = createDefaultStoreProviderStatus();
  const root = isRecord(raw) ? raw : {};
  const emailRaw = isRecord(root.email) ? root.email : {};
  const smsRaw = isRecord(root.sms) ? root.sms : {};

  return {
    email: {
      resendConfigured: toBooleanSafe(
        emailRaw.resendConfigured ?? emailRaw.resend_configured,
        defaults.email.resendConfigured
      ),
      fromAddress: toStringSafe(
        emailRaw.fromAddress ?? emailRaw.from_address,
        defaults.email.fromAddress
      ),
      usingTestSender: toBooleanSafe(
        emailRaw.usingTestSender ?? emailRaw.using_test_sender,
        defaults.email.usingTestSender
      ),
    },
    sms: {
      smsConfigured: toBooleanSafe(
        smsRaw.smsConfigured ?? smsRaw.sms_configured,
        defaults.sms.smsConfigured
      ),
      provider: toStringSafe(smsRaw.provider, defaults.sms.provider),
      sender: toOptionalString(smsRaw.sender),
    },
  };
}

export function parseGeneralStoreSettingsResponse(raw: unknown): {
  settings: StoreSettings;
  providerStatus: StoreProviderStatus;
} {
  if (Array.isArray(raw)) {
    const entries = normalizeStoreSettings(raw);
    const map = new Map(entries.map((e) => [e.key, e.value]));
    const generalRaw = map.get('general_settings');
    const general: Record<string, unknown> = isRecord(generalRaw) ? generalRaw : {};
    const adminNotifRaw = map.get('admin_notification_settings');
    const adminNotif: Record<string, unknown> = isRecord(adminNotifRaw) ? adminNotifRaw : {};
    const combined: Record<string, unknown> = {
      ...general,
      ...(isRecord(adminNotif.notifications)
        ? { notifications: adminNotif.notifications }
        : Object.keys(adminNotif).length > 0
          ? { notifications: adminNotif }
          : {}),
    };
    if (map.has('support_phone')) combined.supportPhone = map.get('support_phone');
    if (map.has('free_shipping_threshold')) {
      combined.freeShippingThreshold = map.get('free_shipping_threshold');
    }
    if (map.has('announcement_text')) combined.announcementText = map.get('announcement_text');
    return {
      settings: normalizeStoreSettingsPayload(combined),
      providerStatus: createDefaultStoreProviderStatus(),
    };
  }

  if (!isRecord(raw)) {
    throw new ApiError('پاسخ سرور برای تنظیمات عمومی فروشگاه معتبر نیست.', 502, undefined, raw);
  }

  const root = isRecord(raw.data) ? raw.data : raw;
  const settingsCandidate = root.settings;
  if (Array.isArray(settingsCandidate)) {
    return {
      ...parseGeneralStoreSettingsResponse(settingsCandidate),
      providerStatus: normalizeStoreProviderStatus(root.providerStatus ?? root.provider_status),
    };
  }

  const settingsSource = isRecord(settingsCandidate) ? settingsCandidate : root;
  const providerSource = root.providerStatus ?? root.provider_status;
  return {
    settings: normalizeStoreSettingsPayload(settingsSource),
    providerStatus: normalizeStoreProviderStatus(providerSource),
  };
}

export function normalizeStoreBannerItem(raw: unknown, idx = 0): StoreBannerItem {
  const row = isRecord(raw) ? raw : {};
  const placementRaw = toStringSafe(row.placement, 'home_middle').trim();
  const placement: StoreBannerPlacement =
    placementRaw === 'top_bar' ||
    placementRaw === 'home_middle' ||
    placementRaw === 'home_bottom' ||
    placementRaw === 'catalog_top'
      ? placementRaw
      : 'home_middle';

  return {
    id: toStringSafe(row.id, `banner-${idx + 1}`),
    title: toStringSafe(row.title ?? row.titleFa ?? row.title_fa, ''),
    subtitle: toStringSafe(row.subtitle ?? row.subtitleFa ?? row.subtitle_fa, ''),
    imageUrl: toStringSafe(row.imageUrl ?? row.image_url, ''),
    linkUrl: toStringSafe(row.linkUrl ?? row.link_url, ''),
    ctaLabel: toStringSafe(row.ctaLabel ?? row.cta_label, ''),
    placement,
    sortOrder: Math.max(0, Math.floor(toFiniteNumber(row.sortOrder ?? row.sort_order, idx + 1))),
    isActive: toBooleanSafe(row.isActive ?? row.is_active, true),
    badgeText: toStringSafe(row.badgeText ?? row.badge_text, ''),
    createdAt: toOptionalString(row.createdAt ?? row.created_at) ?? undefined,
    updatedAt: toOptionalString(row.updatedAt ?? row.updated_at) ?? undefined,
  };
}

const METRIC_KEYS = [
  'totalProducts',
  'total_products',
  'inStockProducts',
  'in_stock_products',
  'outOfStockProducts',
  'out_of_stock_products',
  'lowStockCount',
  'low_stock_count',
  'totalOrders',
  'total_orders',
  'pendingOrdersCount',
  'pending_orders_count',
  'totalCustomers',
  'total_customers',
  'confirmedRevenue',
  'confirmed_revenue',
  'totalRevenue',
  'total_revenue',
];

function hasMetricKeys(obj: Record<string, unknown>): boolean {
  let count = 0;
  for (const key of METRIC_KEYS) {
    if (key in obj) count += 1;
  }
  return count >= 1;
}

function normalizeRevenueSeries(raw: unknown): RevenueSeriesPoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((point) => {
      if (!isRecord(point)) return null;
      return {
        label: toStringSafe(
          point.label ??
            point.date ??
            point.day ??
            point.period ??
            point.month ??
            point.year ??
            point.week ??
            point.name ??
            point.title,
          '—'
        ),
        revenue: toFiniteNumber(
          point.revenue ??
            point.total ??
            point.amount ??
            point.sales ??
            point.totalRevenue ??
            point.total_revenue ??
            point.confirmedRevenue ??
            point.confirmed_revenue ??
            point.totalAmount ??
            point.total_amount ??
            point.value,
          0
        ),
        ordersCount: Math.max(
          0,
          Math.floor(
            toFiniteNumber(point.ordersCount ?? point.orders_count ?? point.count ?? point.orders, 0)
          )
        ),
      };
    })
    .filter((pt): pt is RevenueSeriesPoint => pt !== null);
}

function normalizeStatusBreakdown(raw: unknown): OrderStatusBreakdown[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => {
        if (!isRecord(item)) return null;
        const st = toStringSafe(item.status ?? item.key ?? item.name, '').trim().toLowerCase();
        if (!st) return null;
        return {
          status: st as OrderStatus,
          count: Math.max(
            0,
            Math.floor(
              toFiniteNumber(
                item.count ?? item.total ?? item.ordersCount ?? item.orders_count ?? item.value,
                0
              )
            )
          ),
        };
      })
      .filter((item): item is OrderStatusBreakdown => item !== null);
  }
  if (isRecord(raw)) {
    return Object.entries(raw)
      .filter(([status]) => status.trim().length > 0)
      .map(([status, count]) => ({
        status: status.trim().toLowerCase() as OrderStatus,
        count: Math.max(0, Math.floor(toFiniteNumber(count, 0))),
      }));
  }
  return [];
}

function normalizeTopSellingProducts(raw: unknown): TopSellingProductItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .map((item, idx): TopSellingProductItem | null => {
      if (!isRecord(item)) return null;
      const id = toStringSafe(item.id ?? item.productId ?? item.product_id, `top-${idx + 1}`);
      const nameFa = toStringSafe(item.nameFa ?? item.name_fa ?? item.name, '').trim();
      if (!nameFa) return null;
      return {
        id,
        nameFa,
        brand: toStringSafe(item.brand, ''),
        image: toStringSafe(item.image ?? item.image_url, ''),
        soldCount: Math.max(0, Math.floor(toFiniteNumber(item.soldCount ?? item.sold_count ?? item.qty, 0))),
        revenue: Math.max(0, toFiniteNumber(item.revenue ?? item.totalRevenue ?? item.total_revenue, 0)),
      };
    })
    .filter((item): item is TopSellingProductItem => item !== null);
  return list.length > 0 ? list : undefined;
}

export function parseDashboardResponse(raw: unknown): DashboardData {
  if (!isRecord(raw)) {
    throw new ApiError('پاسخ دریافتی از سرور برای آمار داشبورد معتبر نیست.', 502, undefined, raw);
  }

  let source: Record<string, unknown> = raw;
  if (!isRecord(source.metrics) && !hasMetricKeys(source)) {
    if (isRecord(raw.stats)) {
      source = raw.stats;
    } else if (isRecord(raw.data)) {
      source = raw.data;
    }
  }

  const metricsSource = isRecord(source.metrics)
    ? source.metrics
    : isRecord(source.summary)
      ? source.summary
      : isRecord(source.totals)
        ? source.totals
        : hasMetricKeys(source)
          ? source
          : null;

  if (!metricsSource) {
    throw new ApiError(
      'ساختار آمار داشبورد دریافتی از سرور (/api/admin/stats) معتبر نیست.',
      502,
      undefined,
      raw
    );
  }

  const publishedRaw = toOptionalFiniteNumber(
    metricsSource.publishedProducts ?? metricsSource.published_products ?? metricsSource.activeProducts ?? metricsSource.active_products
  );
  const unpublishedRaw = toOptionalFiniteNumber(
    metricsSource.unpublishedProducts ?? metricsSource.unpublished_products ?? metricsSource.inactiveProducts ?? metricsSource.inactive_products
  );
  const cancelledRaw = toOptionalFiniteNumber(
    metricsSource.cancelledOrdersCount ?? metricsSource.cancelled_orders_count ?? metricsSource.cancelledOrders
  );
  const expiredRaw = toOptionalFiniteNumber(
    metricsSource.expiredOrdersCount ?? metricsSource.expired_orders_count
  );
  const pendingPaymentRaw = toOptionalFiniteNumber(
    metricsSource.pendingPaymentCount ?? metricsSource.pending_payment_count
  );
  const newCustomersRaw = toOptionalFiniteNumber(
    metricsSource.newCustomersCount ?? metricsSource.new_customers_count
  );
  const todayRevenueRaw = toOptionalFiniteNumber(
    metricsSource.todayRevenue ?? metricsSource.today_revenue
  );
  const todayOrdersRaw = toOptionalFiniteNumber(
    metricsSource.todayOrders ?? metricsSource.today_orders
  );
  const monthlyRevenueRaw = toOptionalFiniteNumber(
    metricsSource.monthlyRevenue ?? metricsSource.monthly_revenue
  );
  const monthlyOrdersRaw = toOptionalFiniteNumber(
    metricsSource.monthlyOrders ?? metricsSource.monthly_orders
  );
  const annualRevenueRaw = toOptionalFiniteNumber(
    metricsSource.annualRevenue ?? metricsSource.annual_revenue
  );
  const annualOrdersRaw = toOptionalFiniteNumber(
    metricsSource.annualOrders ?? metricsSource.annual_orders
  );
  const avgOrderValueRaw = toOptionalFiniteNumber(
    metricsSource.averageOrderValue ?? metricsSource.average_order_value
  );

  const metrics: DashboardMetrics = {
    totalProducts: Math.max(
      0,
      Math.floor(toFiniteNumber(metricsSource.totalProducts ?? metricsSource.total_products, 0))
    ),
    ...(publishedRaw !== null ? { publishedProducts: Math.max(0, Math.floor(publishedRaw)) } : {}),
    ...(unpublishedRaw !== null ? { unpublishedProducts: Math.max(0, Math.floor(unpublishedRaw)) } : {}),
    inStockProducts: Math.max(
      0,
      Math.floor(toFiniteNumber(metricsSource.inStockProducts ?? metricsSource.in_stock_products, 0))
    ),
    outOfStockProducts: Math.max(
      0,
      Math.floor(
        toFiniteNumber(metricsSource.outOfStockProducts ?? metricsSource.out_of_stock_products, 0)
      )
    ),
    lowStockCount: Math.max(
      0,
      Math.floor(toFiniteNumber(metricsSource.lowStockCount ?? metricsSource.low_stock_count, 0))
    ),
    totalOrders: Math.max(
      0,
      Math.floor(toFiniteNumber(metricsSource.totalOrders ?? metricsSource.total_orders, 0))
    ),
    pendingOrdersCount: Math.max(
      0,
      Math.floor(
        toFiniteNumber(metricsSource.pendingOrdersCount ?? metricsSource.pending_orders_count, 0)
      )
    ),
    ...(pendingPaymentRaw !== null ? { pendingPaymentCount: Math.max(0, Math.floor(pendingPaymentRaw)) } : {}),
    ...(cancelledRaw !== null ? { cancelledOrdersCount: Math.max(0, Math.floor(cancelledRaw)) } : {}),
    ...(expiredRaw !== null ? { expiredOrdersCount: Math.max(0, Math.floor(expiredRaw)) } : {}),
    totalCustomers: Math.max(
      0,
      Math.floor(toFiniteNumber(metricsSource.totalCustomers ?? metricsSource.total_customers, 0))
    ),
    ...(newCustomersRaw !== null ? { newCustomersCount: Math.max(0, Math.floor(newCustomersRaw)) } : {}),
    confirmedRevenue: toFiniteNumber(
      metricsSource.confirmedRevenue ??
        metricsSource.confirmed_revenue ??
        metricsSource.totalRevenue ??
        metricsSource.total_revenue,
      0
    ),
    ...(todayRevenueRaw !== null ? { todayRevenue: Math.max(0, todayRevenueRaw) } : {}),
    ...(todayOrdersRaw !== null ? { todayOrders: Math.max(0, Math.floor(todayOrdersRaw)) } : {}),
    ...(monthlyRevenueRaw !== null ? { monthlyRevenue: Math.max(0, monthlyRevenueRaw) } : {}),
    ...(monthlyOrdersRaw !== null ? { monthlyOrders: Math.max(0, Math.floor(monthlyOrdersRaw)) } : {}),
    ...(annualRevenueRaw !== null ? { annualRevenue: Math.max(0, annualRevenueRaw) } : {}),
    ...(annualOrdersRaw !== null ? { annualOrders: Math.max(0, Math.floor(annualOrdersRaw)) } : {}),
    ...(avgOrderValueRaw !== null ? { averageOrderValue: Math.max(0, avgOrderValueRaw) } : {}),
  };

  const rawSeries =
    source.revenueSeries ??
    source.revenue_series ??
    source.salesSeries ??
    source.sales_series ??
    source.chartData ??
    source.chart_data;
  const rawBreakdown =
    source.statusBreakdown ??
    source.status_breakdown ??
    source.ordersByStatus ??
    source.orders_by_status ??
    source.orderStatusBreakdown ??
    source.order_status_breakdown ??
    source.statusCounts ??
    source.status_counts;
  const rawLowStock = source.lowStockProducts ?? source.low_stock_products;
  const rawRecentOrders = source.recentOrders ?? source.recent_orders;
  const rawTopSelling = source.topSellingProducts ?? source.top_selling_products;
  const rawRecentActivities = source.recentActivities ?? source.recent_activities ?? source.auditLogs ?? source.audit_logs;

  return {
    metrics,
    revenueSeries: normalizeRevenueSeries(rawSeries),
    statusBreakdown: normalizeStatusBreakdown(rawBreakdown),
    lowStockProducts: Array.isArray(rawLowStock) ? rawLowStock.map(normalizeProduct) : [],
    recentOrders: Array.isArray(rawRecentOrders) ? rawRecentOrders.map(normalizeOrder) : [],
    topSellingProducts: normalizeTopSellingProducts(rawTopSelling),
    recentActivities: Array.isArray(rawRecentActivities)
      ? rawRecentActivities.map((entry, idx) => normalizeAuditLogEntry(entry, idx))
      : undefined,
  };
}

export function parsePaginatedResponse<T>(
  raw: unknown,
  mapper: (item: unknown, index: number) => T,
  alternativeKeys: string[] = [],
  defaultPageSize = 12,
  requestedPage?: number
): PaginatedResponse<T> {
  const safeDefaultPageSize = Math.max(1, Math.floor(defaultPageSize));

  if (Array.isArray(raw)) {
    const allItems = raw.map((item, idx) => mapper(item, idx));
    if (requestedPage !== undefined) {
      const total = allItems.length;
      const totalPages = Math.max(1, Math.ceil(total / safeDefaultPageSize));
      const safePage = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
      const sliced = allItems.slice(
        (safePage - 1) * safeDefaultPageSize,
        safePage * safeDefaultPageSize
      );
      return {
        items: sliced,
        total,
        page: safePage,
        pageSize: safeDefaultPageSize,
        totalPages,
      };
    }
    return {
      items: allItems,
      total: allItems.length,
      page: 1,
      pageSize: Math.max(1, allItems.length || safeDefaultPageSize),
      totalPages: 1,
    };
  }

  if (!isRecord(raw)) {
    throw new ApiError('ساختار داده‌های فهرست دریافتی از سرور معتبر نیست.', 502, undefined, raw);
  }

  let listCandidate: unknown[] | null = null;
  if (Array.isArray(raw.items)) {
    listCandidate = raw.items;
  } else {
    for (const key of [...alternativeKeys, 'data', 'rows', 'results']) {
      if (Array.isArray(raw[key])) {
        listCandidate = raw[key] as unknown[];
        break;
      }
    }
  }

  if (!listCandidate) {
    throw new ApiError('فهرست داده‌ها در پاسخ سرور یافت نشد یا ساختار آن نامعتبر است.', 502, undefined, raw);
  }

  const allItems = listCandidate.map((item, idx) => mapper(item, idx));
  const paginationObj = isRecord(raw.pagination) ? raw.pagination : raw;

  if (requestedPage !== undefined && allItems.length > safeDefaultPageSize) {
    const total = Math.max(
      allItems.length,
      Math.floor(toFiniteNumber(paginationObj.total, allItems.length))
    );
    const totalPages = Math.max(1, Math.ceil(total / safeDefaultPageSize));
    const safePage = Math.min(Math.max(1, Math.floor(requestedPage)), totalPages);
    const sliced = allItems.slice(
      (safePage - 1) * safeDefaultPageSize,
      safePage * safeDefaultPageSize
    );
    return {
      items: sliced,
      total,
      page: safePage,
      pageSize: safeDefaultPageSize,
      totalPages,
    };
  }

  const total = Math.max(
    allItems.length,
    Math.floor(toFiniteNumber(paginationObj.total, allItems.length))
  );
  const page = Math.max(1, Math.floor(toFiniteNumber(paginationObj.page, 1)));
  const explicitPageSize = toOptionalFiniteNumber(
    paginationObj.pageSize ?? paginationObj.page_size ?? paginationObj.limit
  );
  const inferredPageSize =
    explicitPageSize !== null
      ? explicitPageSize
      : page === 1 &&
          total > allItems.length &&
          allItems.length > 0 &&
          allItems.length < safeDefaultPageSize
        ? allItems.length
        : safeDefaultPageSize;
  const pageSize = Math.max(1, Math.floor(inferredPageSize));
  const computedTotalPages = Math.max(1, Math.ceil(total / pageSize));
  const totalPages = Math.max(
    1,
    Math.floor(toFiniteNumber(paginationObj.totalPages ?? paginationObj.total_pages, computedTotalPages))
  );

  return {
    items: allItems,
    total,
    page,
    pageSize,
    totalPages,
  };
}

export function parseListWithTotal<T>(
  raw: unknown,
  keys: string[],
  mapper: (item: unknown, index: number) => T,
  errorMessage: string
): { items: T[]; total: number } {
  if (Array.isArray(raw)) {
    const items = raw.map((item, idx) => mapper(item, idx));
    return { items, total: items.length };
  }
  if (!isRecord(raw)) {
    throw new ApiError(errorMessage, 502, undefined, raw);
  }
  for (const key of [...keys, 'items', 'data', 'rows']) {
    if (Array.isArray(raw[key])) {
      const items = (raw[key] as unknown[]).map((item, idx) => mapper(item, idx));
      const total = Math.max(items.length, Math.floor(toFiniteNumber(raw.total, items.length)));
      return { items, total };
    }
  }
  throw new ApiError(errorMessage, 502, undefined, raw);
}

export function parseEntityWrapper<T>(
  raw: unknown,
  keys: string[],
  mapper: (item: unknown) => T,
  errorMessage: string
): T {
  if (!isRecord(raw)) {
    throw new ApiError(errorMessage, 502, undefined, raw);
  }
  for (const key of keys) {
    if (isRecord(raw[key])) {
      return mapper(raw[key]);
    }
  }
  if (
    'id' in raw ||
    'orderCode' in raw ||
    'order_code' in raw ||
    'email' in raw ||
    'sku' in raw ||
    'slug' in raw ||
    'code' in raw
  ) {
    return mapper(raw);
  }
  throw new ApiError(errorMessage, 502, undefined, raw);
}
