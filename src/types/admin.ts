export type UserRole = 'customer' | 'admin';

export type BrandId = string;

export type ProductCategoryId = string;

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'preparing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'expired'
  | 'returned';

export type OrderPaymentStatus =
  | 'unpaid'
  | 'pending_gateway'
  | 'paid'
  | 'not_required'
  | 'pending'
  | 'failed'
  | 'refunded'
  | 'unknown';

export interface OrderStatusHistoryItem {
  status: string;
  note?: string | null;
  changedAt?: string | null;
  actor?: string | null;
}

export type DeliverySlot = 'express' | 'standard';

export interface ProductColor {
  id: string;
  name: string;
  hex: string;
}

export interface StorageVariant {
  label: string;
  subtitle: string;
  priceDelta: number;
}

export interface ProductSpecs {
  display: string;
  displayDetails: string;
  chipset: string;
  chipsetDetails: string;
  camera: string;
  cameraDetails: string;
  battery: string;
  batteryDetails: string;
  storageDefault: string;
  ram: string;
  os: string;
}

export interface CustomSpecItem {
  label: string;
  value: string;
}

export interface ProductAttributeValue {
  id?: string;
  attributeId: string;
  attributeCode?: string;
  nameFa?: string;
  nameEn?: string;
  dataType?: AttributeDataType;
  unit?: string | null;
  valueText?: string | null;
  valueNumber?: number | null;
  valueBoolean?: boolean | null;
}

export interface ProductAttributeValueInput {
  attributeId: string;
  valueText?: string | null;
  valueNumber?: number | null;
  valueBoolean?: boolean | null;
}

export interface ProductVariant {
  id: string;
  productId: string;
  sku: string;
  barcode?: string | null;
  partNumber?: string | null;
  colorNameFa?: string | null;
  colorNameEn?: string | null;
  colorHex?: string | null;
  storage?: string | null;
  ram?: string | null;
  simType?: string | null;
  warrantyId?: string | null;
  warrantyName?: string | null;
  priceToman: number;
  originalPriceToman?: number | null;
  costPriceToman?: number | null;
  isPublished: boolean;
  availableStock: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductVariantInput {
  sku: string;
  barcode?: string | null;
  partNumber?: string | null;
  colorNameFa?: string | null;
  colorNameEn?: string | null;
  colorHex?: string | null;
  storage?: string | null;
  ram?: string | null;
  simType?: string | null;
  warrantyId?: string | null;
  priceToman: number;
  originalPriceToman?: number | null;
  costPriceToman?: number | null;
  isPublished: boolean;
}

export type DeviceCondition = 'new' | 'open_box' | 'used_like_new' | 'refurbished';

export interface Product {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  modelName?: string | null;
  descriptionFa?: string | null;
  brand: BrandId;
  brandId?: string | null;
  category: ProductCategoryId;
  categoryId?: string | null;
  price: number;
  originalPrice?: number | null;
  discountPercent?: number;
  inStock: boolean;
  stockCount: number;
  expressDelivery: boolean;
  warranty: string;
  warrantyId?: string | null;
  badgeText?: string | null;
  rating: number;
  reviewCount: number;
  recommendPercent: number;
  image: string;
  images: string[];
  colorLabel: string;
  colors: ProductColor[];
  storageOptions: StorageVariant[];
  specs: ProductSpecs;
  customSpecs: CustomSpecItem[];
  isPublished: boolean;
  isFeatured: boolean;
  isFeaturedDeal?: boolean;
  isPopular?: boolean;
  salesRank: number;
  releaseOrder: number;
  deviceCondition?: DeviceCondition;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  imageAlt?: string | null;
  imageAlts?: Record<string, string>;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  twitterTitle?: string | null;
  twitterDescription?: string | null;
  seoContentFa?: string | null;
  noIndex?: boolean;
  attributeValues?: ProductAttributeValue[];
  variants?: ProductVariant[];
  priceUpdatedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductInput {
  id: string;
  slug: string;
  nameFa: string;
  nameEn: string;
  modelName?: string | null;
  descriptionFa?: string | null;
  brand: BrandId;
  brandId?: string | null;
  category: ProductCategoryId;
  categoryId?: string | null;
  price: number;
  originalPrice: number | null;
  discountPercent: number;
  inStock: boolean;
  stockCount: number;
  expressDelivery: boolean;
  warranty: string;
  warrantyId?: string | null;
  badgeText: string | null;
  recommendPercent?: number;
  image: string;
  images?: string[];
  colorLabel: string;
  colors: ProductColor[];
  storageOptions: StorageVariant[];
  specs: ProductSpecs;
  customSpecs?: CustomSpecItem[];
  isPublished: boolean;
  isFeatured: boolean;
  isFeaturedDeal: boolean;
  isPopular: boolean;
  salesRank?: number;
  releaseOrder?: number;
  deviceCondition?: DeviceCondition;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  imageAlt?: string | null;
  imageAlts?: Record<string, string>;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImage?: string | null;
  twitterTitle?: string | null;
  twitterDescription?: string | null;
  seoContentFa?: string | null;
  noIndex?: boolean;
}

export type ImeiDeviceStatus = 'in_stock' | 'reserved' | 'sold' | 'returned' | 'defective';

export interface ImeiDeviceRecord {
  id: string;
  productId: string;
  productNameFa?: string | null;
  variantId?: string | null;
  warehouseId?: string | null;
  warehouseNameFa?: string | null;
  sku?: string | null;
  imei1: string;
  imei2?: string | null;
  serialNumber?: string | null;
  status: ImeiDeviceStatus;
  orderCode?: string | null;
  warrantyExpiresAt?: string | null;
  note?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ImeiBatchInput {
  productId: string;
  variantId?: string | null;
  warehouseId?: string | null;
  sku?: string | null;
  imeis: string[];
  note?: string | null;
}

export interface BulkProductActionInput {
  productIds: string[];
  action: 'publish' | 'unpublish' | 'adjust_price_percent' | 'adjust_price_fixed' | 'set_category';
  percentDelta?: number;
  amountDeltaToman?: number;
  category?: ProductCategoryId;
  categoryId?: string | null;
}

export interface BulkProductActionResult {
  updatedCount: number;
  failedIds?: string[];
}

// V3 Catalog Entities
export interface CategoryItem {
  id: string;
  label: string;
  titleEn: string;
  slug: string;
  subtitle: string;
  descriptionFa: string;
  iconName: string;
  parentId: string | null;
  image: string;
  imageAlt?: string;
  seoTitle: string;
  seoDescription: string;
  canonicalUrl?: string;
  seoContentFa?: string;
  noIndex?: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CategoryInput {
  id?: string;
  label: string;
  titleEn?: string;
  slug: string;
  subtitle?: string;
  descriptionFa?: string;
  iconName?: string;
  parentId?: string | null;
  image?: string;
  imageAlt?: string;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  seoContentFa?: string;
  noIndex?: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface BrandItem {
  id: string;
  name: string;
  labelFa: string;
  slug: string;
  logoUrl: string;
  logoAlt?: string;
  websiteUrl: string;
  descriptionFa?: string;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  seoContentFa?: string;
  noIndex?: boolean;
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BrandInput {
  id?: string;
  name: string;
  labelFa?: string;
  slug: string;
  logoUrl?: string;
  logoAlt?: string;
  websiteUrl?: string;
  descriptionFa?: string;
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  seoContentFa?: string;
  noIndex?: boolean;
  sortOrder: number;
  isFeatured: boolean;
  isActive: boolean;
}

export interface WarrantyItem {
  id: string;
  code?: string | null;
  providerName: string;
  durationMonths: number;
  coverageFa: string;
  termsUrl?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WarrantyInput {
  code?: string | null;
  providerName: string;
  durationMonths: number;
  coverageFa: string;
  termsUrl?: string | null;
  isActive: boolean;
}

export type AttributeDataType = 'text' | 'number' | 'boolean' | 'select';

export interface TechnicalAttribute {
  id: string;
  code: string;
  nameFa: string;
  nameEn: string;
  dataType: AttributeDataType;
  unit?: string | null;
  options?: string[];
  isFilterable: boolean;
  sortOrder: number;
  categoryIds: string[];
  createdAt?: string;
}

export interface TechnicalAttributeInput {
  code: string;
  nameFa: string;
  nameEn?: string;
  dataType: AttributeDataType;
  unit?: string | null;
  options?: string[];
  isFilterable: boolean;
  sortOrder: number;
  categoryIds: string[];
}

// V3 Multi-Warehouse & Stock Ledger
export interface Warehouse {
  id: string;
  code: string;
  nameFa: string;
  city: string;
  addressFa: string;
  postalCode?: string | null;
  phone?: string | null;
  managerName?: string | null;
  isCentral: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface WarehouseInput {
  code: string;
  nameFa: string;
  city: string;
  addressFa?: string;
  postalCode?: string | null;
  phone?: string | null;
  managerName?: string | null;
  isCentral: boolean;
  isActive: boolean;
}

export interface WarehouseStockItem {
  id?: string;
  warehouseId: string;
  warehouseCode: string;
  warehouseNameFa: string;
  variantId: string;
  sku: string;
  productId: string;
  productNameFa?: string;
  partNumber?: string | null;
  shelfLocation?: string | null;
  quantityOnHand: number;
  reservedQty: number;
  availableQty: number;
  minStockAlert: number;
  isLowStock: boolean;
  updatedAt?: string;
}

export type StockMovementType =
  | 'opening_balance'
  | 'purchase_inflow'
  | 'order_sale'
  | 'customer_return'
  | 'transfer_out'
  | 'transfer_in'
  | 'inventory_adjustment';

export interface StockMovement {
  id: string;
  warehouseId: string;
  warehouseCode?: string;
  warehouseNameFa?: string;
  variantId: string;
  sku?: string;
  productId?: string;
  productNameFa?: string;
  movementType: StockMovementType;
  quantityChange: number;
  balanceAfter?: number | null;
  shelfLocation?: string | null;
  minStockAlert?: number | null;
  referenceType?: string | null;
  referenceId?: string | null;
  noteFa?: string | null;
  idempotencyKey?: string | null;
  adminEmail?: string | null;
  createdAt: string;
}

export interface StockMovementInput {
  warehouseId: string;
  variantId: string;
  movementType: StockMovementType;
  quantityChange: number;
  shelfLocation?: string | null;
  minStockAlert?: number | null;
  referenceType?: string | null;
  referenceId?: string | null;
  noteFa?: string | null;
  idempotencyKey: string;
}

export interface WarehouseTransferInput {
  fromWarehouseId: string;
  toWarehouseId: string;
  variantId: string;
  quantity: number;
  referenceId?: string | null;
  noteFa?: string | null;
  idempotencyKey: string;
}

export interface WarehouseTransferResult {
  outboundMovementId?: string;
  inboundMovementId?: string;
  fromBalanceAfter?: number;
  toBalanceAfter?: number;
}

// RBAC Roles
export interface RbacRole {
  id: string;
  name: string;
  titleFa: string;
  description: string;
  isSystem: boolean;
  permissions?: string[];
  usersCount?: number;
}

export interface UserAddress {
  id: string;
  label: string;
  receiverName: string;
  phone: string;
  city: string;
  address: string;
  postalCode: string;
  isDefault: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  username?: string;
  usernameChangedAt?: string;
  avatarUrl?: string;
  fullName: string;
  phone: string;
  role: UserRole;
  roles?: string[];
  permissions?: string[];
  isActive?: boolean;
  isBlocked?: boolean;
  preferences?: Partial<AdminUiPreferences>;
  nationalId?: string;
  birthDate?: string;
  newsletterOptIn: boolean;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  addresses: UserAddress[];
  wishlist: string[];
  createdAt: string;
  lastLoginAt: string;
}

export interface OrderItem {
  key: string;
  productId: string;
  variantId?: string;
  sku?: string;
  partNumber?: string;
  simType?: string;
  slug: string;
  nameFa: string;
  brand: string;
  image: string;
  colorName: string;
  colorHex: string;
  storageLabel: string;
  warranty: string;
  unitPrice: number;
  originalUnitPrice: number;
  costPriceToman?: number | null;
  assignedImei?: string | null;
  qty: number;
  stockCount: number;
}

export interface OrderRecord {
  id?: string;
  orderCode: string;
  userId?: string | null;
  shaparakRef: string;
  customerName: string;
  customerPhone: string;
  city: string;
  shippingAddress: string;
  postalCode: string;
  deliverySlot: DeliverySlot;
  shippingCarrier?: string | null;
  shippingMethod?: string | null;
  shippingMethodLabel?: string | null;
  couponCode: string | null;
  subtotal: number;
  productDiscount: number;
  couponDiscount: number;
  shippingCost: number;
  taxAmount?: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  paymentMethod?: string | null;
  paymentMethodLabel?: string | null;
  trackingCode?: string | null;
  statusHistory?: OrderStatusHistoryItem[];
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  stockRestored?: boolean;
  expiresAt?: string | null;
  deliveryPin: string;
  imeiSample: string;
  adminNote?: string;
  items: OrderItem[];
  createdAt: string;
  createdAtIso?: string;
  updatedAt?: string;
}

export interface ManualOrderItemInput {
  key?: string;
  productId: string;
  variantId?: string;
  sku?: string;
  slug?: string;
  nameFa: string;
  brand: string;
  image?: string;
  colorName: string;
  colorHex?: string;
  storageLabel: string;
  warranty: string;
  unitPrice: number;
  originalUnitPrice?: number;
  qty: number;
  stockCount?: number;
}

export interface ManualOrderInput {
  orderCode?: string;
  userId?: string | null;
  customerName: string;
  customerPhone: string;
  city: string;
  shippingAddress: string;
  postalCode?: string;
  deliverySlot: DeliverySlot;
  shippingCarrier?: string;
  shippingMethod?: string;
  paymentMethod?: string;
  couponCode?: string | null;
  subtotal: number;
  productDiscount?: number;
  couponDiscount?: number;
  shippingCost?: number;
  taxAmount?: number;
  totalAmount: number;
  status: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  shaparakRef?: string;
  deliveryPin?: string;
  imeiSample?: string;
  adminNote?: string;
  items: ManualOrderItemInput[];
  createdAt?: string;
}

export interface AdminCustomerSummary {
  id: string;
  email: string;
  username?: string;
  avatarUrl?: string;
  fullName: string;
  phone: string;
  role: UserRole;
  roles?: RbacRole[];
  isActive?: boolean;
  isBlocked?: boolean;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  newsletterOptIn: boolean;
  ordersCount: number;
  totalSpent: number;
  internalNote?: string | null;
  createdAt: string;
  lastLoginAt: string;
}

export interface AdminCustomerDetail extends AdminCustomerSummary {
  usernameChangedAt?: string;
  nationalId?: string;
  birthDate?: string;
  addresses: UserAddress[];
  wishlist?: string[];
  orders: OrderRecord[];
}

export interface AuditLogEntry {
  id: string;
  adminUserId: string | null;
  adminEmail: string;
  action: string;
  targetType: string;
  targetId: string;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
  beforeData?: Record<string, unknown> | null;
  afterData?: Record<string, unknown> | null;
  createdAt: string;
}

export interface DashboardMetrics {
  totalProducts: number;
  publishedProducts?: number;
  unpublishedProducts?: number;
  inStockProducts: number;
  outOfStockProducts: number;
  lowStockCount: number;
  totalOrders: number;
  pendingOrdersCount: number;
  pendingPaymentCount?: number;
  cancelledOrdersCount?: number;
  expiredOrdersCount?: number;
  totalCustomers: number;
  newCustomersCount?: number;
  confirmedRevenue: number;
  todayRevenue?: number;
  todayOrders?: number;
  monthlyRevenue?: number;
  monthlyOrders?: number;
  annualRevenue?: number;
  annualOrders?: number;
  averageOrderValue?: number;
}

export type DashboardGranularity = 'daily' | 'weekly' | 'monthly' | 'annual';

export interface DashboardQueryParams {
  lowStockThreshold?: number;
  dateFrom?: string;
  dateTo?: string;
  granularity?: DashboardGranularity;
}

export interface RevenueSeriesPoint {
  label: string;
  revenue: number;
  ordersCount: number;
}

export interface OrderStatusBreakdown {
  status: OrderStatus;
  count: number;
}

export interface TopSellingProductItem {
  id: string;
  nameFa: string;
  brand: string;
  image: string;
  soldCount: number;
  revenue: number;
}

export interface DashboardData {
  metrics: DashboardMetrics;
  revenueSeries: RevenueSeriesPoint[];
  statusBreakdown: OrderStatusBreakdown[];
  lowStockProducts: Product[];
  recentOrders: OrderRecord[];
  topSellingProducts?: TopSellingProductItem[];
  recentActivities?: AuditLogEntry[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminUiPreferences {
  lowStockThreshold: number;
  compactRows: boolean;
  theme?: 'light' | 'dark';
}

// Coupons (public.coupons)
export type CouponDiscountType = 'fixed' | 'percent';

export interface CouponTargetedUser {
  id: string;
  fullName?: string;
  email: string;
  phone?: string;
}

export interface CouponTargetedProduct {
  id: string;
  nameFa: string;
  brand?: string;
  price?: number;
  image?: string;
}

export interface CouponItem {
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscount?: number | null;
  minOrderAmount: number;
  isActive: boolean;
  descriptionFa: string;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  usedCount?: number;
  perUserLimit?: number | null;
  firstPurchaseOnly?: boolean;
  allowedUserIds?: string[];
  allowedUsers?: CouponTargetedUser[];
  allowedProductIds?: string[];
  allowedProducts?: CouponTargetedProduct[];
  createdAt?: string;
}

export interface CouponInput {
  code: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscount?: number | null;
  minOrderAmount: number;
  isActive: boolean;
  descriptionFa?: string;
  startsAt?: string | null;
  expiresAt?: string | null;
  usageLimit?: number | null;
  perUserLimit?: number | null;
  firstPurchaseOnly?: boolean;
  allowedUserIds?: string[];
  allowedProductIds?: string[];
}

export type CouponEmailRecipientMode =
  | 'targeted'
  | 'selected'
  | 'all_customers'
  | 'newsletter'
  | 'custom';

export interface SendCouponEmailInput {
  recipientMode?: CouponEmailRecipientMode;
  recipientUserIds?: string[];
  recipientEmails?: string[];
  subject: string;
  message: string;
  replyTo?: string;
  replyToEmail?: string;
}

export interface SendCouponEmailResult {
  sentCount: number;
  failedCount?: number;
  provider?: string;
  recipients?: string[];
  message?: string;
}

export interface CouponRedemption {
  id: string;
  couponCode: string;
  orderCode: string;
  userId?: string | null;
  customerName?: string | null;
  discountAmount: number;
  redeemedAt: string;
}

// Back-in-Stock Notifications (Phase 5)
export type BackInStockStatus = 'pending' | 'notified' | 'cancelled';
export type BackInStockChannel = 'email' | 'sms' | 'in_site' | 'push' | 'both';

export interface BackInStockSubscription {
  id: string;
  productId: string;
  productNameFa?: string | null;
  productImage?: string | null;
  productInStock?: boolean;
  productStockCount?: number;
  variantId?: string | null;
  variantLabel?: string | null;
  userId?: string | null;
  customerName?: string | null;
  email?: string | null;
  phone?: string | null;
  channel: BackInStockChannel;
  status: BackInStockStatus;
  notifiedAt?: string | null;
  createdAt: string;
}

export interface BackInStockNotifyInput {
  subscriptionIds?: string[];
  productId?: string;
  channel?: BackInStockChannel;
  onlyInStock?: boolean;
  notifyAllInStock?: boolean;
  customMessage?: string;
  replyTo?: string;
  replyToEmail?: string;
}

export interface BackInStockNotifyResult {
  notifiedCount: number;
  failedCount?: number;
  message?: string;
}

// Payments & Refunds (Phase 2)
export type PaymentTransactionStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';

export type PaymentReconciliationStatus = 'unmatched' | 'matched' | 'discrepancy';

export interface PaymentTransaction {
  id: string;
  orderId?: string | null;
  orderCode: string;
  gateway: string;
  authority?: string | null;
  shaparakRef?: string | null;
  amountToman: number;
  status: PaymentTransactionStatus;
  reconciliationStatus: PaymentReconciliationStatus;
  verifiedAt?: string | null;
  createdAt: string;
}

export interface PaymentRefundInput {
  amountToman: number;
  reason: string;
  refundRef?: string | null;
}

// Returns / RMA (Phase 2)
export type OrderReturnStatus = 'requested' | 'approved' | 'received' | 'refunded' | 'rejected';

export interface OrderReturnItem {
  productId?: string;
  sku?: string;
  nameFa: string;
  qty: number;
  unitPrice?: number;
}

export interface OrderReturnRecord {
  id: string;
  returnCode: string;
  orderId?: string | null;
  orderCode: string;
  customerId?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  reason: string;
  items: OrderReturnItem[];
  refundAmount: number;
  restoreStock: boolean;
  status: OrderReturnStatus;
  adminNote?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface OrderReturnUpdateInput {
  status: OrderReturnStatus;
  refundAmount?: number;
  restoreStock?: boolean;
  adminNote?: string | null;
}

// Shipping Methods (Phase 2)
export interface ShippingMethod {
  id: string;
  code: string;
  nameFa: string;
  carrier: string;
  descriptionFa: string;
  baseCostToman: number;
  freeAboveToman?: number | null;
  estimatedDays: string;
  supportedCities: string[];
  isExpress: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShippingMethodInput {
  code: string;
  nameFa: string;
  carrier: string;
  descriptionFa?: string;
  baseCostToman: number;
  freeAboveToman?: number | null;
  estimatedDays?: string;
  supportedCities?: string[];
  isExpress: boolean;
  isActive: boolean;
  sortOrder: number;
}

// Suppliers & Purchase Orders (Phase 2)
export interface SupplierItem {
  id: string;
  nameFa: string;
  contactName?: string | null;
  phone?: string | null;
  city?: string | null;
  taxId?: string | null;
  notes?: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SupplierInput {
  nameFa: string;
  contactName?: string | null;
  phone?: string | null;
  city?: string | null;
  taxId?: string | null;
  notes?: string | null;
  isActive: boolean;
}

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'received' | 'cancelled';

export interface PurchaseOrderLineItem {
  id?: string;
  variantId: string;
  sku: string;
  productNameFa?: string | null;
  quantity: number;
  unitCostToman: number;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId?: string | null;
  supplierNameFa?: string | null;
  warehouseId?: string | null;
  warehouseNameFa?: string | null;
  status: PurchaseOrderStatus;
  totalCostToman: number;
  note?: string | null;
  items: PurchaseOrderLineItem[];
  receivedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PurchaseOrderInput {
  poNumber: string;
  supplierId: string;
  warehouseId: string;
  status?: PurchaseOrderStatus;
  note?: string | null;
  items: Array<{
    variantId: string;
    sku: string;
    quantity: number;
    unitCostToman: number;
  }>;
}

// Support Tickets (public.support_tickets)
export type TicketStatus = 'open' | 'in_progress' | 'resolved';
export type TicketPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface SupportTicket {
  id: string;
  ticketCode: string;
  userId?: string | null;
  fullName: string;
  phone: string;
  email?: string | null;
  department: string;
  orderCode?: string | null;
  message: string;
  status: TicketStatus;
  priority?: TicketPriority;
  slaDueAt?: string | null;
  assignedTo?: string | null;
  internalNote?: string | null;
  adminReply?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface TicketNotificationDispatchSummary {
  statusChangedDispatched: boolean;
  replyDispatched: boolean;
}

// Product Q&A (Phase 4)
export interface ProductQuestion {
  id: string;
  productId: string;
  productNameFa?: string | null;
  authorName: string;
  question: string;
  answer?: string | null;
  isPublished: boolean;
  answeredBy?: string | null;
  answeredAt?: string | null;
  createdAt: string;
}

// Content Management (Phase 4)
export type CmsPostStatus = 'draft' | 'published';

export interface CmsPost {
  id: string;
  slug: string;
  titleFa: string;
  excerptFa?: string | null;
  contentFa: string;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  categoryFa: string;
  status: CmsPostStatus;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface CmsPostInput {
  slug: string;
  titleFa: string;
  excerptFa?: string | null;
  contentFa: string;
  coverImage?: string | null;
  coverImageAlt?: string | null;
  categoryFa: string;
  status: CmsPostStatus;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
}

export interface CmsBanner {
  id: string;
  titleFa: string;
  subtitleFa?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
  placement: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
}

export interface CmsBannerInput {
  titleFa: string;
  subtitleFa?: string | null;
  imageUrl: string;
  linkUrl?: string | null;
  placement: string;
  sortOrder: number;
  isActive: boolean;
}

export interface CmsFaq {
  id: string;
  categoryFa: string;
  questionFa: string;
  answerFa: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
}

export interface CmsFaqInput {
  categoryFa: string;
  questionFa: string;
  answerFa: string;
  sortOrder: number;
  isActive: boolean;
}

export type NotificationEventType =
  | 'in_site'
  | 'order_created'
  | 'payment_success'
  | 'payment_failed'
  | 'order_status_changed'
  | 'order_shipped'
  | 'order_delivered'
  | 'price_drop'
  | 'back_in_stock'
  | 'special_discount'
  | 'review_submitted'
  | 'question_answered';

export type NotificationChannel = 'in_site' | 'sms' | 'email' | 'push';

export interface NotificationChannelConfig {
  inSite: boolean;
  sms: boolean;
  email: boolean;
  push: boolean;
}

export interface NotificationPreferences {
  enabled: boolean;
  channels: NotificationChannelConfig;
  events: Record<NotificationEventType, NotificationChannelConfig>;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  browserPushSubscribed: boolean;
  updatedAt?: string;
}

export interface AdminNotification {
  id: string;
  type: NotificationEventType | string;
  channel?: NotificationChannel;
  channels?: NotificationChannel[];
  title: string;
  description?: string | null;
  link?: string | null;
  targetUserId?: string | null;
  targetUserName?: string | null;
  targetEmail?: string | null;
  targetPhone?: string | null;
  audienceScope?: 'user' | 'admin' | 'broadcast';
  metadata?: Record<string, unknown>;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export type BroadcastAudienceMode =
  | 'all_customers'
  | 'selected_users'
  | 'newsletter'
  | 'custom_contacts';

export interface NotificationDispatchInput {
  eventType: NotificationEventType;
  channels: NotificationChannel[];
  title: string;
  message: string;
  link?: string | null;
  targetUserId?: string | null;
  targetUserName?: string | null;
  recipientEmail?: string | null;
  recipientPhone?: string | null;
  replyTo?: string | null;
  replyToEmail?: string | null;
  metadata?: Record<string, unknown>;
}

export interface BulkBroadcastInput {
  eventType: NotificationEventType;
  channels: NotificationChannel[];
  audienceMode: BroadcastAudienceMode;
  recipientUserIds?: string[];
  customEmails?: string[];
  customPhones?: string[];
  title: string;
  message: string;
  link?: string | null;
  replyTo?: string | null;
  replyToEmail?: string | null;
}

export interface NotificationChannelDeliverySummary {
  channel: NotificationChannel;
  attempted: number;
  sent: number;
  failed: number;
  note?: string;
}

export interface NotificationDispatchResult {
  notification?: AdminNotification;
  sentCount: number;
  failedCount: number;
  channelResults: NotificationChannelDeliverySummary[];
  message?: string;
}

export interface NotificationDispatchLog {
  id: string;
  eventType: NotificationEventType | string;
  channels: NotificationChannel[];
  audienceMode: BroadcastAudienceMode | 'single';
  title: string;
  message: string;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  createdBy?: string | null;
  createdAt: string;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
  userAgent?: string;
}

// Product Reviews (public.product_reviews)
export interface ProductReview {
  id: string;
  productId: string;
  productNameFa?: string;
  author: string;
  authorUserId?: string | null;
  rating: number;
  comment: string;
  verified: boolean;
  isApproved: boolean;
  createdAt: string;
}

// Newsletter Subscribers (public.newsletter_subscribers)
export interface NewsletterSubscriber {
  id: string;
  contact: string;
  createdAt: string;
}

// Storefront Global Settings (public.store_settings)
export interface StoreSettingEntry {
  key: string;
  value: unknown;
  updatedAt?: string;
}

// Homepage Hero Slider
export interface HomeHeroSlideDTO {
  id: string;
  productId?: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  image: string;
  discountBadge?: string;
  captionTitle: string;
  captionSub: string;
  sortOrder: number;
  isActive: boolean;
}

export type HomeHeroSlideInput = Partial<HomeHeroSlideDTO> & { title: string };

// SEO Center & Optimization (Section 19)
export interface SeoRedirectRule {
  id: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  note?: string;
  createdAt?: string;
}

export interface SeoOrganizationConfig {
  nameFa: string;
  legalName: string;
  url: string;
  logoUrl: string;
  phone: string;
  email: string;
  addressFa: string;
  city: string;
  countryCode: string;
  postalCode: string;
  sameAs: string[];
}

export interface SeoGlobalConfig {
  siteTitleTemplate: string;
  defaultTitle: string;
  defaultDescription: string;
  canonicalBaseUrl: string;
  defaultOgImage: string;
  twitterHandle: string;
  twitterCardType: 'summary' | 'summary_large_image';
  noindexPaths: string[];
  noindexAdminPanel: boolean;
  googleSiteVerification: string;
  bingSiteVerification: string;
  ga4MeasurementId: string;
  gtmContainerId: string;
  clarityProjectId: string;
  robotsTxt: string;
  organization: SeoOrganizationConfig;
  updatedAt?: string;
}

export type SeoTargetType = 'product' | 'category' | 'brand' | 'post';

export interface SeoGeneratePayload {
  targetType: SeoTargetType;
  nameFa: string;
  nameEn?: string;
  brand?: string;
  category?: string;
  specsSummary?: string;
  existingDescription?: string;
  slug?: string;
  price?: number;
}

export interface SeoGeneratedContent {
  seoTitle: string;
  seoDescription: string;
  seoContentFa: string;
  ogTitle: string;
  ogDescription: string;
  twitterTitle: string;
  twitterDescription: string;
  imageAlt: string;
  focusKeywords: string[];
  suggestedSlug: string;
}

export type WebVitalRating = 'good' | 'needs-improvement' | 'poor';

export interface WebVitalMetric {
  name: 'LCP' | 'CLS' | 'INP' | 'FCP' | 'TTFB';
  labelFa: string;
  value: number;
  unit: 'ms' | 'score';
  rating: WebVitalRating;
  targetText: string;
}

// General Store Settings & CMS Banners (Section 26)
export interface StoreIdentitySettings {
  storeName: string;
  storeNameEn: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
}

export interface StoreSocialLinks {
  instagram: string;
  telegram: string;
  whatsapp: string;
  aparat: string;
  youtube: string;
  linkedin: string;
  twitter: string;
  website: string;
}

export interface StoreContactSettings {
  phone: string;
  secondaryPhone: string;
  email: string;
  supportEmail: string;
  addressFa: string;
  postalCode: string;
  mapUrl: string;
  socialLinks: StoreSocialLinks;
}

export interface StoreHolidayItem {
  id: string;
  dateJalali: string;
  title: string;
  isActive: boolean;
}

export interface StoreScheduleSettings {
  workingDaysFa: string;
  workingHoursFa: string;
  supportHoursFa: string;
  holidayNotice: string;
  holidays: StoreHolidayItem[];
}

export type CurrencyCode = 'IRT' | 'IRR';
export type PriceDisplayUnit = 'toman' | 'thousand_toman' | 'million_toman' | 'rial';
export type NumeralMode = 'fa' | 'en';

export interface StoreTaxSettings {
  enabled: boolean;
  ratePercent: number;
  labelFa: string;
  includedInPrices: boolean;
}

export interface StoreCurrencyAndTaxSettings {
  currencyCode: CurrencyCode;
  currencyLabel: string;
  priceDisplayUnit: PriceDisplayUnit;
  priceDisplaySuffix: string;
  defaultNumeralMode: NumeralMode;
  tax: StoreTaxSettings;
}

export interface StorePaymentMethodConfig {
  id: string;
  label: string;
  description: string;
  badgeText: string;
  isActive: boolean;
  minAmount: number | null;
  maxAmount: number | null;
}

export interface StoreShippingMethodConfig {
  id: string;
  code: string;
  label: string;
  description: string;
  deliverySlot: DeliverySlot;
  baseCostToman: number;
  freeAboveToman: number | null;
  estimatedDays: string;
  tehranOnly: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface StoreCheckoutSettings {
  minOrderAmount: number;
  freeShippingThreshold: number;
  allowGuestCheckout: boolean;
  paymentMethods: StorePaymentMethodConfig[];
  shippingMethods: StoreShippingMethodConfig[];
}

export type SmsProviderType = 'kavenegar' | 'smsir' | 'webhook' | 'disabled';

export interface StoreSmsNotificationSettings {
  enabled: boolean;
  provider: SmsProviderType;
  senderNumber: string;
  sendOnOrderPlaced: boolean;
  sendOnPaymentResult: boolean;
  sendOnStatusChanged: boolean;
  sendOnBackInStock: boolean;
  orderPlacedTemplate: string;
  statusChangedTemplate: string;
}

export interface StoreEmailNotificationSettings {
  enabled: boolean;
  senderName: string;
  fromEmail: string;
  replyToEmail: string;
  sendOnOrderPlaced: boolean;
  sendOnPaymentResult: boolean;
  sendOnStatusChanged: boolean;
  sendOnWelcome: boolean;
  sendOnTicketCreated: boolean;
  sendOnTicketStatusChanged: boolean;
  sendOnTicketReply: boolean;
  footerSignature: string;
}

export interface StoreNotificationsSettings {
  sms: StoreSmsNotificationSettings;
  email: StoreEmailNotificationSettings;
}

export interface StoreHomepageSettings {
  heroAutoplaySeconds: number;
  showHeroSlider: boolean;
  showCategoryStrip: boolean;
  showFeaturedDeals: boolean;
  showSpecialDiscountBanner: boolean;
  showPopularProducts: boolean;
  showBrandsSection: boolean;
  showAnkerBanner: boolean;
  showInstallmentsBanner: boolean;
  showWhyUsSection: boolean;
  showRecentlyViewed: boolean;
  showBlogSection: boolean;
  showTestimonials: boolean;
  featuredDealsTitle: string;
  featuredDealsSubtitle: string;
  specialDiscountBannerBadge: string;
  specialDiscountBannerTitle: string;
  specialDiscountBannerBody: string;
  popularProductsTitle: string;
  brandsTitle: string;
  blogTitle: string;
}

export interface StoreMenuLinkItem {
  id: string;
  label: string;
  href: string;
  categoryId?: string;
  accent?: boolean;
  isActive: boolean;
  sortOrder: number;
  openInNewTab?: boolean;
}

export interface StoreMenusSettings {
  headerLinks: StoreMenuLinkItem[];
}

export interface StoreFooterLinkItem {
  id: string;
  label: string;
  href: string;
  isActive: boolean;
}

export interface StoreFooterSettings {
  aboutTitle: string;
  aboutText: string;
  copyrightText: string;
  rightTagline: string;
  showTrustPillars: boolean;
  showNewsletter: boolean;
  newsletterTitle: string;
  newsletterDescription: string;
  quickLinks: StoreFooterLinkItem[];
  customerServiceLinks: StoreFooterLinkItem[];
}

export interface StoreMaintenanceSettings {
  enabled: boolean;
  allowAdminBypass: boolean;
  title: string;
  message: string;
  expectedReturnLabel: string;
}

export interface StoreMessagesSettings {
  announcementActive: boolean;
  announcementText: string;
  announcementLink: string;
  topSecurityBadgeText: string;
  holidayBannerMessage: string;
  cartNotice: string;
  checkoutNotice: string;
  emptyCartMessage: string;
  orderSuccessMessage: string;
  outOfStockMessage: string;
}

export interface StoreSettings {
  identity: StoreIdentitySettings;
  contact: StoreContactSettings;
  schedule: StoreScheduleSettings;
  currencyAndTax: StoreCurrencyAndTaxSettings;
  checkout: StoreCheckoutSettings;
  notifications: StoreNotificationsSettings;
  homepage: StoreHomepageSettings;
  menus: StoreMenusSettings;
  footer: StoreFooterSettings;
  maintenance: StoreMaintenanceSettings;
  messages: StoreMessagesSettings;
  supportPhone?: string;
  freeShippingThreshold?: number;
  announcementText?: string;
  updatedAt?: string;
}

export interface StoreEmailProviderStatus {
  resendConfigured: boolean;
  fromAddress: string;
  usingTestSender: boolean;
}

export interface StoreSmsProviderStatus {
  smsConfigured: boolean;
  provider: string;
  sender: string | null;
}

export interface StoreProviderStatus {
  email: StoreEmailProviderStatus;
  sms: StoreSmsProviderStatus;
}

export type StoreBannerPlacement = 'top_bar' | 'home_middle' | 'home_bottom' | 'catalog_top';

export interface StoreBannerItem {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  linkUrl: string;
  ctaLabel: string;
  placement: StoreBannerPlacement;
  sortOrder: number;
  isActive: boolean;
  badgeText: string;
  createdAt?: string;
  updatedAt?: string;
}

export type StoreBannerInput = Omit<StoreBannerItem, 'id' | 'createdAt' | 'updatedAt'>;


