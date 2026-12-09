import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import type {
  AdminCustomerSummary,
  CouponItem,
  DeliverySlot,
  ManualOrderItemInput,
  OrderPaymentStatus,
  OrderRecord,
  OrderStatus,
  Product,
  StorePaymentMethodConfig,
  StoreShippingMethodConfig,
} from '../../types/admin';
import { adminApi } from '../../services/adminApi';
import { ApiError } from '../../services/apiClient';
import { useNotifications } from '../../context/NotificationContext';
import { useToast } from '../../context/ToastContext';
import {
  DELIVERY_SLOT_LABELS,
  formatToman,
  formatTomanWords,
  STANDARD_PAYMENT_METHODS,
  STANDARD_SHIPPING_CARRIERS,
  toEnglishDigits,
  toPersianDigits,
} from '../../utils/formatters';
import { evaluateCouponForOrderItems } from '../../utils/couponDiscount';
import {
  computeManualOrderTotals,
  generateManualOrderCode,
  normalizeIranianPhone,
  validateManualOrderInput,
} from '../../utils/manualOrder';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { PriceInput } from '../ui/PriceInput';

interface ManualOrderModalProps {
  open: boolean;
  shippingMethods?: StoreShippingMethodConfig[];
  paymentMethods?: StorePaymentMethodConfig[];
  onClose: () => void;
  onCreated: (order: OrderRecord | null) => Promise<void> | void;
}

interface DraftOrderLine extends ManualOrderItemInput {
  rowId: string;
}

function makeProductLine(product: Product): DraftOrderLine {
  const defaultColor = product.colors?.[0];
  const defaultStorage = product.storageOptions?.[0];
  const unitPrice = Math.max(0, product.price + (defaultStorage?.priceDelta ?? 0));
  const originalUnitPrice = Math.max(
    unitPrice,
    (product.originalPrice ?? product.price) + (defaultStorage?.priceDelta ?? 0)
  );
  return {
    rowId: `${product.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    slug: product.slug,
    nameFa: product.nameFa,
    brand: product.brand,
    image: product.image,
    colorName: defaultColor?.name || product.colorLabel || 'پیش‌فرض',
    colorHex: defaultColor?.hex || '#111315',
    storageLabel: defaultStorage?.label || product.specs?.storageDefault || 'استاندارد',
    warranty: product.warranty || 'گارانتی معتبر فروشگاه',
    unitPrice,
    originalUnitPrice,
    qty: 1,
    stockCount: product.stockCount,
  };
}

function makeEmptyCustomLine(): DraftOrderLine {
  return {
    rowId: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: 'manual-item',
    slug: 'manual-item',
    nameFa: '',
    brand: 'سایر',
    image: '',
    colorName: 'استاندارد',
    colorHex: '#111315',
    storageLabel: 'استاندارد',
    warranty: 'گارانتی فروشگاه',
    unitPrice: 0,
    originalUnitPrice: 0,
    qty: 1,
  };
}

export function ManualOrderModal({
  open,
  shippingMethods = [],
  paymentMethods = [],
  onClose,
  onCreated,
}: ManualOrderModalProps) {
  const { pushToast } = useToast();
  const { dispatchEventNotification } = useNotifications();

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  const [productSearch, setProductSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');

  const [orderCode, setOrderCode] = useState('');
  const [userId, setUserId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [city, setCity] = useState('تهران');
  const [shippingAddress, setShippingAddress] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [deliverySlot, setDeliverySlot] = useState<DeliverySlot>('express');
  const [shippingCarrier, setShippingCarrier] = useState<string>('tehran_courier');
  const [paymentMethod, setPaymentMethod] = useState<string>('online_demo');
  const [status, setStatus] = useState<OrderStatus>('paid');
  const [paymentStatus, setPaymentStatus] = useState<OrderPaymentStatus>('paid');
  const [shippingCost, setShippingCost] = useState<number>(0);
  const [taxAmount, setTaxAmount] = useState<number>(0);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState<number>(0);
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [shaparakRef, setShaparakRef] = useState('');
  const [adminNote, setAdminNote] = useState('');

  const [items, setItems] = useState<DraftOrderLine[]>([]);
  const [notifyCustomer, setNotifyCustomer] = useState(true);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const shippingOptions = useMemo(() => {
    const standardCodes = new Set<string>(STANDARD_SHIPPING_CARRIERS.map((c) => c.code));
    const customExtras = shippingMethods
      .filter(
        (sm) =>
          sm.isActive !== false &&
          sm.code &&
          !standardCodes.has(sm.code.trim().toLowerCase())
      )
      .map((sm) => ({
        code: sm.code,
        label: sm.label,
        deliverySlot: sm.deliverySlot,
      }));
    return [
      ...STANDARD_SHIPPING_CARRIERS.map((c) => ({
        code: c.code,
        label: c.label,
        deliverySlot: c.deliverySlot,
      })),
      ...customExtras,
    ];
  }, [shippingMethods]);

  const paymentOptions = useMemo(() => {
    const standardCodes = new Set<string>(STANDARD_PAYMENT_METHODS.map((p) => p.code));
    const customExtras = paymentMethods
      .filter(
        (pm) =>
          pm.isActive !== false &&
          pm.id &&
          !standardCodes.has(pm.id.trim().toLowerCase())
      )
      .map((pm) => ({ code: pm.id, label: pm.label }));
    return [
      ...STANDARD_PAYMENT_METHODS.map((p) => ({ code: p.code, label: p.label })),
      ...customExtras,
    ];
  }, [paymentMethods]);

  useEffect(() => {
    if (!open) return;

    setOrderCode(generateManualOrderCode());
    setUserId('');
    setCustomerName('');
    setCustomerPhone('');
    setCity('تهران');
    setShippingAddress('');
    setPostalCode('');
    setDeliverySlot('express');
    setShippingCarrier('tehran_courier');
    setPaymentMethod('online_demo');
    setStatus('paid');
    setPaymentStatus('paid');
    setShippingCost(0);
    setTaxAmount(0);
    setCouponCode('');
    setCouponDiscount(0);
    setAppliedCouponCode(null);
    setCouponFeedback(null);
    setShaparakRef('');
    setAdminNote('');
    setItems([]);
    setNotifyCustomer(true);
    setProductSearch('');
    setSelectedProductId('');
    setFormErrors({});
    setServerError(null);

    let active = true;
    setCatalogLoading(true);
    Promise.all([
      adminApi.listProducts({ page: 1, pageSize: 100 }).catch(() => ({ items: [] as Product[] })),
      adminApi.listCustomers({ page: 1, pageSize: 50 }).catch(() => ({ items: [] as AdminCustomerSummary[] })),
      adminApi.listCoupons().catch(() => ({ coupons: [] as CouponItem[] })),
    ])
      .then(([prodRes, custRes, couponRes]) => {
        if (!active) return;
        const safeProds = Array.isArray(prodRes.items) ? prodRes.items : [];
        const safeCusts = Array.isArray(custRes.items) ? custRes.items : [];
        const safeCoupons = Array.isArray(couponRes.coupons) ? couponRes.coupons : [];
        setProducts(safeProds);
        setCustomers(safeCusts);
        setCoupons(safeCoupons);
        if (safeProds.length > 0) {
          setSelectedProductId(safeProds[0].id);
        }
      })
      .finally(() => {
        if (active) setCatalogLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open]);

  const applyCouponByCode = (rawCode: string, currentItems: DraftOrderLine[], currentUserId: string) => {
    const normalized = toEnglishDigits(rawCode).trim().toUpperCase();
    if (!normalized) {
      setAppliedCouponCode(null);
      setCouponDiscount(0);
      setCouponFeedback(null);
      return;
    }
    const matched = coupons.find((c) => c.code.trim().toUpperCase() === normalized);
    if (!matched) {
      setAppliedCouponCode(null);
      setCouponDiscount(0);
      setCouponFeedback({
        tone: 'error',
        text: `کد تخفیف «${normalized}» در فهرست کوپن‌های فروشگاه یافت نشد.`,
      });
      return;
    }

    const evaluation = evaluateCouponForOrderItems(matched, currentItems, {
      userId: currentUserId || null,
    });
    if (!evaluation.valid) {
      setAppliedCouponCode(null);
      setCouponDiscount(0);
      setCouponFeedback({
        tone: 'error',
        text: evaluation.error || 'امکان اعمال این کد تخفیف روی اقلام فعلی وجود ندارد.',
      });
      return;
    }

    setAppliedCouponCode(matched.code);
    setCouponDiscount(evaluation.discountAmount);
    setCouponFeedback({
      tone: 'success',
      text: evaluation.isProductRestricted
        ? `فقط برای کالاهای مجاز اعمال شد (${toPersianDigits(evaluation.matchedProductIds.length)} کالا · مبلغ مشمول ${formatToman(evaluation.eligibleSubtotal)} · تخفیف ${formatToman(evaluation.discountAmount)})`
        : `کد تخفیف روی کل اقلام سفارش اعمال شد (تخفیف ${formatToman(evaluation.discountAmount)})`,
    });
  };

  useEffect(() => {
    if (!appliedCouponCode) return;
    applyCouponByCode(appliedCouponCode, items, userId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, userId]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.nameFa} ${p.nameEn} ${p.brand}`.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const totals = useMemo(
    () => computeManualOrderTotals(items, shippingCost, couponDiscount, taxAmount),
    [items, shippingCost, couponDiscount, taxAmount]
  );

  const handleSelectCustomer = async (selectedId: string) => {
    setUserId(selectedId);
    if (!selectedId) return;
    const summary = customers.find((c) => c.id === selectedId);
    if (summary) {
      setCustomerName(summary.fullName || '');
      setCustomerPhone(summary.phone || '');
    }
    try {
      const detail = await adminApi.getCustomer(selectedId);
      const c = detail.customer;
      if (c.fullName) setCustomerName(c.fullName);
      if (c.phone) setCustomerPhone(c.phone);
      const defaultAddr = c.addresses?.find((a) => a.isDefault) ?? c.addresses?.[0];
      if (defaultAddr) {
        if (defaultAddr.city) setCity(defaultAddr.city);
        if (defaultAddr.address) setShippingAddress(defaultAddr.address);
        if (defaultAddr.postalCode) setPostalCode(defaultAddr.postalCode);
      }
    } catch {
      // Keep summary fields if customer detail fails
    }
  };

  const handleAddSelectedProduct = () => {
    const target =
      products.find((p) => p.id === selectedProductId) ?? filteredProducts[0];
    if (!target) return;
    setItems((prev) => [...prev, makeProductLine(target)]);
    setFormErrors((prev) => {
      if (!prev.items) return prev;
      const next = { ...prev };
      delete next.items;
      return next;
    });
  };

  const handleAddCustomRow = () => {
    setItems((prev) => [...prev, makeEmptyCustomLine()]);
  };

  const handleUpdateLine = (rowId: string, patch: Partial<DraftOrderLine>) => {
    setItems((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveLine = (rowId: string) => {
    setItems((prev) => prev.filter((row) => row.rowId !== rowId));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedPhone = normalizeIranianPhone(customerPhone);
    const cleanedItems: ManualOrderItemInput[] = items.map(({ rowId: _rowId, ...rest }) => ({
      ...rest,
      key: `${rest.productId}-${rest.colorName}-${rest.storageLabel}`,
      nameFa: rest.nameFa.trim(),
      brand: rest.brand.trim() || 'سایر',
      colorName: rest.colorName.trim() || 'پیش‌فرض',
      storageLabel: rest.storageLabel.trim() || 'استاندارد',
      warranty: rest.warranty.trim() || 'گارانتی فروشگاه',
      qty: Math.max(1, Math.trunc(Number(rest.qty) || 1)),
      unitPrice: Math.max(0, Math.round(Number(rest.unitPrice) || 0)),
      originalUnitPrice: Math.max(
        Math.max(0, Math.round(Number(rest.unitPrice) || 0)),
        Math.round(Number(rest.originalUnitPrice ?? rest.unitPrice) || 0)
      ),
    }));

    const payload = {
      orderCode: toEnglishDigits(orderCode).trim() || generateManualOrderCode(),
      userId: userId || null,
      customerName: customerName.trim(),
      customerPhone: cleanedPhone,
      city: city.trim(),
      shippingAddress: shippingAddress.trim(),
      postalCode: toEnglishDigits(postalCode).trim() || '0000000000',
      deliverySlot,
      shippingCarrier,
      shippingMethod: shippingCarrier,
      paymentMethod,
      couponCode: toEnglishDigits(couponCode).trim().toUpperCase() || null,
      subtotal: totals.subtotal,
      productDiscount: totals.productDiscount,
      couponDiscount: totals.couponDiscount,
      shippingCost: totals.shippingCost,
      taxAmount: totals.taxAmount,
      totalAmount: totals.totalAmount,
      status,
      paymentStatus,
      shaparakRef:
        toEnglishDigits(shaparakRef).trim() ||
        (paymentStatus === 'paid' ? `MANUAL-${Date.now().toString().slice(-6)}` : ''),
      deliveryPin: String(Math.floor(1000 + Math.random() * 9000)),
      imeiSample: '',
      adminNote: adminNote.trim() || undefined,
      items: cleanedItems,
      createdAt: new Date().toISOString(),
    };

    const errors = validateManualOrderInput(payload);
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setFormErrors({});
    setServerError(null);
    setSaving(true);
    try {
      const res = await adminApi.createOrder(payload);
      const createdCode = res.order?.orderCode || payload.orderCode;

      if (notifyCustomer) {
        const selectedCustomer = customers.find((c) => c.id === payload.userId);
        void dispatchEventNotification(
          {
            eventType: 'order_created',
            channels: ['in_site', 'sms', 'email', 'push'],
            title: `ثبت سفارش #${createdCode}`,
            message: `${payload.customerName} گرامی، سفارش #${createdCode} به مبلغ ${formatToman(payload.totalAmount)} ثبت شد.`,
            link: `/orders?orderCode=${encodeURIComponent(createdCode)}`,
            targetUserId: payload.userId || null,
            targetUserName: payload.customerName,
            recipientEmail: selectedCustomer?.email || null,
            recipientPhone: payload.customerPhone,
            metadata: { orderCode: createdCode, totalAmount: payload.totalAmount },
          },
          { silentToast: true }
        );

        if (payload.paymentStatus === 'paid') {
          void dispatchEventNotification(
            {
              eventType: 'payment_success',
              channels: ['in_site', 'sms', 'email', 'push'],
              title: `تایید پرداخت سفارش #${createdCode}`,
              message: `پرداخت مبلغ ${formatToman(payload.totalAmount)} برای سفارش #${createdCode} با موفقیت ثبت شد.`,
              link: `/orders?orderCode=${encodeURIComponent(createdCode)}`,
              targetUserId: payload.userId || null,
              targetUserName: payload.customerName,
              recipientEmail: selectedCustomer?.email || null,
              recipientPhone: payload.customerPhone,
            },
            { silentToast: true }
          );
        }
      }

      pushToast({
        tone: 'success',
        title: 'سفارش دستی با موفقیت ثبت شد',
        description: `کد سفارش #${createdCode}`,
      });
      await onCreated(res.order);
      onClose();
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'خطا در ثبت سفارش دستی. لطفاً مقادیر را بررسی کنید.';
      setServerError(msg);
      pushToast({
        tone: 'error',
        title: 'ثبت سفارش دستی ناموفق بود',
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="ثبت سفارش دستی توسط مدیر"
      subtitle="ثبت سفارش تلفنی، حضوری یا اختصاصی همراه با انتخاب کالا و مشخصات ارسال"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            انصراف
          </Button>
          <Button type="submit" form="manual-order-form" variant="primary" loading={saving}>
            ثبت نهایی سفارش
          </Button>
        </>
      }
    >
      <form id="manual-order-form" onSubmit={handleSubmit} className="space-y-5">
        {serverError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
          >
            {serverError}
          </div>
        )}

        {/* Section 1: Customer Information */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#111315]">مشخصات خریدار و ارسال</h3>
            {customers.length > 0 && (
              <select
                aria-label="انتخاب از مشتریان ثبت‌شده"
                value={userId}
                onChange={(e) => void handleSelectCustomer(e.target.value)}
                className="h-8 max-w-[260px] px-2.5 rounded-lg border border-black/[0.14] bg-[#f6f6f7] text-[11px] text-[#111315] focus:bg-white focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="">انتخاب سریع از مشتریان موجود (اختیاری)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.email} ({toPersianDigits(c.phone || c.email)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label htmlFor="mo-customer-name" className="block text-xs font-medium text-[#111315] mb-1">
                نام و نام خانوادگی *
              </label>
              <input
                id="mo-customer-name"
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="مثال: علی محمدی"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.customerName && (
                <p className="mt-1 text-[11px] text-[#b42318]">{formErrors.customerName}</p>
              )}
            </div>

            <div>
              <label htmlFor="mo-customer-phone" className="block text-xs font-medium text-[#111315] mb-1">
                شماره موبایل *
              </label>
              <input
                id="mo-customer-phone"
                type="tel"
                dir="ltr"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.customerPhone && (
                <p className="mt-1 text-[11px] text-[#b42318]">{formErrors.customerPhone}</p>
              )}
            </div>

            <div>
              <label htmlFor="mo-city" className="block text-xs font-medium text-[#111315] mb-1">
                شهر مقصد *
              </label>
              <input
                id="mo-city"
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="تهران"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.city && (
                <p className="mt-1 text-[11px] text-[#b42318]">{formErrors.city}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="mo-address" className="block text-xs font-medium text-[#111315] mb-1">
                نشانی کامل تحویل *
              </label>
              <input
                id="mo-address"
                type="text"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="خیابان، کوچه، پلاک، واحد"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.shippingAddress && (
                <p className="mt-1 text-[11px] text-[#b42318]">{formErrors.shippingAddress}</p>
              )}
            </div>

            <div>
              <label htmlFor="mo-postal" className="block text-xs font-medium text-[#111315] mb-1">
                کد پستی (اختیاری)
              </label>
              <input
                id="mo-postal"
                type="text"
                dir="ltr"
                value={postalCode}
                onChange={(e) => setPostalCode(toEnglishDigits(e.target.value))}
                placeholder="1234567890"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          </div>
        </div>

        {/* Section 2: Line Items */}
        <div className="pt-4 border-t border-black/[0.08] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#111315]">اقلام سفارش *</h3>
            <button
              type="button"
              onClick={handleAddCustomRow}
              className="text-xs font-medium text-[#0f49bd] hover:underline"
            >
              + افزودن ردیف کالا با قیمت دلخواه
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.06] flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[160px]">
              <Search
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#7c818c]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <input
                type="search"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="جستجو در محصولات فروشگاه..."
                aria-label="جستجوی محصول برای سفارش دستی"
                className="w-full h-9 pr-8 pl-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <select
              aria-label="انتخاب محصول"
              value={selectedProductId}
              disabled={catalogLoading || filteredProducts.length === 0}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="flex-[1.4] min-w-[200px] h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              {catalogLoading ? (
                <option value="">در حال بارگذاری محصولات...</option>
              ) : filteredProducts.length === 0 ? (
                <option value="">محصولی یافت نشد</option>
              ) : (
                filteredProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nameFa} — {formatToman(p.price)} ({toPersianDigits(p.stockCount)} موجود)
                  </option>
                ))
              )}
            </select>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={filteredProducts.length === 0}
              onClick={handleAddSelectedProduct}
              icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              افزودن به سفارش
            </Button>
          </div>

          {formErrors.items && (
            <p className="text-xs text-[#b42318]">{formErrors.items}</p>
          )}

          {items.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-black/[0.14] text-center text-xs text-[#52565e]">
              هنوز کالایی انتخاب نشده است. از فهرست بالا محصول اضافه کنید یا ردیف دلخواه بسازید.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((row, idx) => (
                <div
                  key={row.rowId}
                  className="p-3 rounded-xl border border-black/[0.08] bg-white grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-medium text-[#52565e] mb-1">
                      عنوان کالا ({toPersianDigits(idx + 1)})
                    </label>
                    <input
                      type="text"
                      value={row.nameFa}
                      onChange={(e) => handleUpdateLine(row.rowId, { nameFa: e.target.value })}
                      placeholder="نام محصول"
                      className="w-full h-8 px-2.5 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#52565e] mb-1">
                      رنگ / حافظه
                    </label>
                    <input
                      type="text"
                      value={`${row.colorName}${row.storageLabel ? ` / ${row.storageLabel}` : ''}`}
                      onChange={(e) => {
                        const [c, s] = e.target.value.split('/').map((part) => part.trim());
                        handleUpdateLine(row.rowId, {
                          colorName: c || 'استاندارد',
                          storageLabel: s ?? '',
                        });
                      }}
                      className="w-full h-8 px-2.5 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-medium text-[#52565e] mb-1">
                      تعداد
                    </label>
                    <input
                      type="number"
                      min={1}
                      dir="ltr"
                      value={row.qty}
                      onChange={(e) =>
                        handleUpdateLine(row.rowId, {
                          qty: Math.max(1, Math.trunc(Number(toEnglishDigits(e.target.value)) || 1)),
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg border border-black/[0.14] text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-medium text-[#52565e] mb-1">
                      قیمت واحد (تومان)
                    </label>
                    <PriceInput
                      size="sm"
                      ariaLabel="قیمت واحد (تومان)"
                      value={row.unitPrice}
                      onChange={(val) => {
                        const nextPrice = val ?? 0;
                        handleUpdateLine(row.rowId, {
                          unitPrice: nextPrice,
                          originalUnitPrice: Math.max(nextPrice, row.originalUnitPrice ?? nextPrice),
                        });
                      }}
                    />
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveLine(row.rowId)}
                      aria-label="حذف قلم"
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#fef3f2] hover:text-[#b42318] transition-colors duration-150"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 3: Status, Shipping & Financials */}
        <div className="pt-4 border-t border-black/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="mo-code" className="block text-xs font-medium text-[#111315] mb-1">
              کد سفارش
            </label>
            <input
              id="mo-code"
              type="text"
              dir="ltr"
              value={orderCode}
              onChange={(e) => setOrderCode(toEnglishDigits(e.target.value).toUpperCase())}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <div>
            <label htmlFor="mo-status" className="block text-xs font-medium text-[#111315] mb-1">
              وضعیت پردازش سفارش
            </label>
            <select
              id="mo-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as OrderStatus)}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="paid">ثبت‌شده (آماده پردازش)</option>
              <option value="preparing">در حال آماده‌سازی</option>
              <option value="pending_payment">در انتظار پرداخت</option>
              <option value="shipped">ارسال‌شده</option>
              <option value="delivered">تحویل‌شده</option>
            </select>
          </div>

          <div>
            <label htmlFor="mo-payment" className="block text-xs font-medium text-[#111315] mb-1">
              وضعیت پرداخت
            </label>
            <select
              id="mo-payment"
              value={paymentStatus}
              onChange={(e) => setPaymentStatus(e.target.value as OrderPaymentStatus)}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              <option value="paid">پرداخت تاییدشده (واریز/کارت‌به‌کارت)</option>
              <option value="unpaid">پرداخت‌نشده (در انتظار تسویه)</option>
              <option value="not_required">بدون نیاز به پرداخت</option>
            </select>
          </div>

          <div>
            <label htmlFor="mo-shipping-carrier" className="block text-xs font-medium text-[#111315] mb-1">
              نحوه ارسال
            </label>
            <select
              id="mo-shipping-carrier"
              value={shippingCarrier}
              onChange={(e) => {
                const next = e.target.value;
                setShippingCarrier(next);
                const matched = shippingOptions.find((opt) => opt.code === next);
                setDeliverySlot(
                  matched
                    ? matched.deliverySlot
                    : next === 'tipax' || next === 'pishtaz'
                      ? 'standard'
                      : 'express'
                );
              }}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              {shippingOptions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[11px] text-[#52565e]">
              بازه ارسال: {DELIVERY_SLOT_LABELS[deliverySlot]}
            </p>
          </div>

          <div>
            <label htmlFor="mo-payment-method" className="block text-xs font-medium text-[#111315] mb-1">
              نحوه پرداخت
            </label>
            <select
              id="mo-payment-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            >
              {paymentOptions.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="mo-shipping" className="block text-xs font-medium text-[#111315] mb-1">
              هزینه ارسال (تومان)
            </label>
            <PriceInput
              id="mo-shipping"
              value={shippingCost}
              onChange={(val) => setShippingCost(val ?? 0)}
            />
          </div>

          <div>
            <label htmlFor="mo-tax" className="block text-xs font-medium text-[#111315] mb-1">
              مالیات (تومان — اختیاری)
            </label>
            <PriceInput
              id="mo-tax"
              value={taxAmount}
              onChange={(val) => setTaxAmount(val ?? 0)}
            />
            {formErrors.taxAmount && (
              <p className="mt-1 text-[11px] text-[#b42318]">{formErrors.taxAmount}</p>
            )}
          </div>

          <div>
            <label htmlFor="mo-discount" className="block text-xs font-medium text-[#111315] mb-1">
              تخفیف دستی / کوپن (تومان)
            </label>
            <PriceInput
              id="mo-discount"
              value={couponDiscount}
              onChange={(val) => {
                setAppliedCouponCode(null);
                setCouponFeedback(null);
                setCouponDiscount(val ?? 0);
              }}
            />
          </div>

          <div>
            <label htmlFor="mo-coupon-code" className="block text-xs font-medium text-[#111315] mb-1">
              کد کوپن (اختیاری)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="mo-coupon-code"
                type="text"
                dir="ltr"
                value={couponCode}
                onChange={(e) => {
                  setCouponCode(toEnglishDigits(e.target.value).toUpperCase());
                  if (appliedCouponCode) {
                    setAppliedCouponCode(null);
                    setCouponFeedback(null);
                  }
                }}
                placeholder="VIP10"
                className="flex-1 h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!couponCode.trim()}
                onClick={() => applyCouponByCode(couponCode, items, userId)}
              >
                اعمال کد
              </Button>
            </div>
            {couponFeedback && (
              <p
                className={`mt-1 text-[11px] tabular-nums-fa ${
                  couponFeedback.tone === 'error' ? 'text-[#b42318]' : 'text-[#027a48]'
                }`}
              >
                {couponFeedback.text}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="mo-shaparak" className="block text-xs font-medium text-[#111315] mb-1">
              شماره پیگیری واریز (اختیاری)
            </label>
            <input
              id="mo-shaparak"
              type="text"
              dir="ltr"
              value={shaparakRef}
              onChange={(e) => setShaparakRef(toEnglishDigits(e.target.value))}
              placeholder="شماره فیش یا شاپرک"
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <div>
            <label htmlFor="mo-note" className="block text-xs font-medium text-[#111315] mb-1">
              یادداشت مدیر (اختیاری)
            </label>
            <input
              id="mo-note"
              type="text"
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="ثبت تلفنی یا فروش حضوری"
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>
        </div>

        {/* Financial Summary */}
        <div className="p-4 rounded-xl bg-[#f6f6f7] border border-black/[0.08] flex flex-wrap items-center justify-between gap-4 text-xs tabular-nums-fa">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[#52565e]">
            <span>جمع کالاها: {formatToman(totals.itemsSellingTotal)}</span>
            {totals.couponDiscount > 0 && (
              <span className="text-[#b42318]">تخفیف: {formatToman(totals.couponDiscount)}</span>
            )}
            {totals.taxAmount > 0 && (
              <span>مالیات: {formatToman(totals.taxAmount)}</span>
            )}
            <span>ارسال: {totals.shippingCost > 0 ? formatToman(totals.shippingCost) : 'رایگان'}</span>
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-[#111315]">
              مبلغ نهایی سفارش:{' '}
              <span className="text-[#0f49bd]">{formatToman(totals.totalAmount)}</span>
            </div>
            <p className="text-[11px] text-[#52565e] mt-0.5">
              {formatTomanWords(totals.totalAmount)}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-[#111315] cursor-pointer">
          <input
            type="checkbox"
            checked={notifyCustomer}
            onChange={(e) => setNotifyCustomer(e.target.checked)}
            className="h-4 w-4 rounded border-black/[0.2] accent-[#0f49bd]"
          />
          <span>ارسال اعلان ثبت سفارش و وضعیت پرداخت به مشتری</span>
        </label>
      </form>
    </Modal>
  );
}
