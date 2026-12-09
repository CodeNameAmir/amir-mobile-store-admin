import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Edit3,
  History,
  Mail,
  Package,
  Plus,
  RefreshCw,
  Search,
  Send,
  TicketPercent,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  AdminCustomerSummary,
  CouponDiscountType,
  CouponEmailRecipientMode,
  CouponInput,
  CouponItem,
  CouponRedemption,
  Product,
} from '../types/admin';
import { adminApi } from '../services/adminApi';
import { ApiError, isEndpointUnsupportedError } from '../services/apiClient';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import {
  COUPON_TYPE_LABELS,
  formatPersianDateTime,
  formatToman,
  formatTomanWords,
  isValidEmail,
  toEnglishDigits,
  toPersianDigits,
  validateCouponInput,
} from '../utils/formatters';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PriceInput } from '../components/ui/PriceInput';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { StatusTag } from '../components/ui/StatusBadge';
import { SwitchToggle } from '../components/ui/SwitchToggle';
import {
  EmptyState,
  EndpointUnsupportedState,
  ErrorState,
  LoadingSkeleton,
} from '../components/ui/StateViews';

const EMPTY_COUPON: CouponInput = {
  code: '',
  discountType: 'percent',
  discountValue: 10,
  maxDiscount: null,
  minOrderAmount: 0,
  isActive: true,
  firstPurchaseOnly: false,
  allowedUserIds: [],
  allowedProductIds: [],
  descriptionFa: '',
  startsAt: null,
  expiresAt: null,
  usageLimit: null,
  perUserLimit: null,
};

function toDateTimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toISOString().slice(0, 16);
}

export function CouponsPage() {
  const { sendBulkBroadcast } = useNotifications();
  const { pushToast } = useToast();

  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [unsupported, setUnsupported] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState<CouponInput>(EMPTY_COUPON);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [notifySpecialDiscount, setNotifySpecialDiscount] = useState(false);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<CouponItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [historyCode, setHistoryCode] = useState<string | null>(null);
  const [redemptions, setRedemptions] = useState<CouponRedemption[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyUnsupported, setHistoryUnsupported] = useState(false);

  const [customers, setCustomers] = useState<AdminCustomerSummary[]>([]);
  const [customersLoading, setCustomersLoading] = useState(false);
  const [userPickerSearch, setUserPickerSearch] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(false);
  const [productPickerSearch, setProductPickerSearch] = useState('');

  const [emailModalCoupon, setEmailModalCoupon] = useState<CouponItem | null>(null);
  const [emailRecipientMode, setEmailRecipientMode] =
    useState<CouponEmailRecipientMode>('selected');
  const [emailSelectedUserIds, setEmailSelectedUserIds] = useState<string[]>([]);
  const [emailCustomerSearch, setEmailCustomerSearch] = useState('');
  const [customEmailsRaw, setCustomEmailsRaw] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailReplyTo, setEmailReplyTo] = useState('');
  const [defaultReplyToEmail, setDefaultReplyToEmail] = useState('');
  const [alsoNotifyInSite, setAlsoNotifyInSite] = useState(false);
  const [confirmAllCustomersEmail, setConfirmAllCustomersEmail] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailSubmitLockRef = useRef(false);

  const loadCustomersForPicker = useCallback(async () => {
    if (customers.length > 0 || customersLoading) return;
    setCustomersLoading(true);
    try {
      const res = await adminApi.listCustomers({ page: 1, pageSize: 100 });
      setCustomers(Array.isArray(res.items) ? res.items : []);
    } catch {
      // Optional customer list for targeting/emailing
    } finally {
      setCustomersLoading(false);
    }
  }, [customers.length, customersLoading]);

  const loadProductsForPicker = useCallback(async () => {
    if (products.length > 0 || productsLoading) return;
    setProductsLoading(true);
    try {
      const collected: Product[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const res = await adminApi.listProducts({ page, pageSize: 100 });
        const pageItems = Array.isArray(res.items) ? res.items : [];
        collected.push(...pageItems);
        const totalPages = Number(res.totalPages || 1);
        if (page >= totalPages || pageItems.length === 0) break;
      }
      setProducts(collected);
    } catch {
      // Optional product list for product-specific coupon targeting
    } finally {
      setProductsLoading(false);
    }
  }, [products.length, productsLoading]);

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    setUnsupported(false);
    try {
      const res = await adminApi.listCoupons();
      const loaded = Array.isArray(res.coupons) ? res.coupons : [];
      setCoupons(loaded);
      if (loaded.some((c) => (c.allowedProductIds?.length ?? 0) > 0 && !(c.allowedProducts?.length))) {
        void loadProductsForPicker();
      }
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setUnsupported(true);
      } else {
        setError(
          err instanceof ApiError
            ? err.message
            : 'خطا در دریافت فهرست کدهای تخفیف.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [loadProductsForPicker]);

  useEffect(() => {
    void loadCoupons();
    void adminApi
      .getGeneralStoreSettings()
      .then((res) => {
        const candidate = (
          res.settings.notifications?.email?.replyToEmail ||
          res.settings.contact?.supportEmail ||
          res.settings.contact?.email ||
          ''
        ).trim();
        if (candidate) {
          setDefaultReplyToEmail(candidate);
          setEmailReplyTo((prev) => prev || candidate);
        }
      })
      .catch(() => undefined);
  }, [loadCoupons]);

  const openCreateModal = () => {
    setEditingCode(null);
    setForm(EMPTY_COUPON);
    setNotifySpecialDiscount(false);
    setUserPickerSearch('');
    setProductPickerSearch('');
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
    void loadCustomersForPicker();
    void loadProductsForPicker();
  };

  const openEditModal = (coupon: CouponItem) => {
    setEditingCode(coupon.code);
    setForm({
      code: coupon.code,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscount: coupon.maxDiscount ?? null,
      minOrderAmount: coupon.minOrderAmount,
      isActive: coupon.isActive,
      firstPurchaseOnly: Boolean(coupon.firstPurchaseOnly),
      allowedUserIds:
        Array.isArray(coupon.allowedUserIds) && coupon.allowedUserIds.length > 0
          ? coupon.allowedUserIds
          : Array.isArray(coupon.allowedUsers)
            ? coupon.allowedUsers.map((u) => u.id)
            : [],
      allowedProductIds:
        Array.isArray(coupon.allowedProductIds) && coupon.allowedProductIds.length > 0
          ? coupon.allowedProductIds
          : Array.isArray(coupon.allowedProducts)
            ? coupon.allowedProducts.map((p) => p.id)
            : [],
      descriptionFa: coupon.descriptionFa,
      startsAt: toDateTimeLocalValue(coupon.startsAt) || null,
      expiresAt: toDateTimeLocalValue(coupon.expiresAt) || null,
      usageLimit: coupon.usageLimit ?? null,
      perUserLimit: coupon.perUserLimit ?? null,
    });
    setUserPickerSearch('');
    setProductPickerSearch('');
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
    void loadCustomersForPicker();
    void loadProductsForPicker();
  };

  const openEmailModal = (coupon: CouponItem) => {
    void loadCustomersForPicker();
    void loadProductsForPicker();
    const targetedIds =
      Array.isArray(coupon.allowedUserIds) && coupon.allowedUserIds.length > 0
        ? coupon.allowedUserIds
        : Array.isArray(coupon.allowedUsers)
          ? coupon.allowedUsers.map((u) => u.id)
          : [];
    const targetedProductIds =
      Array.isArray(coupon.allowedProductIds) && coupon.allowedProductIds.length > 0
        ? coupon.allowedProductIds
        : Array.isArray(coupon.allowedProducts)
          ? coupon.allowedProducts.map((p) => p.id)
          : [];
    const productNames = targetedProductIds
      .map(
        (pid) =>
          coupon.allowedProducts?.find((p) => p.id === pid)?.nameFa ||
          products.find((p) => p.id === pid)?.nameFa ||
          pid
      )
      .filter(Boolean);

    setEmailModalCoupon(coupon);
    setEmailRecipientMode(targetedIds.length > 0 ? 'targeted' : 'selected');
    setEmailSelectedUserIds(targetedIds);
    setEmailCustomerSearch('');
    setCustomEmailsRaw('');
    setEmailReplyTo(defaultReplyToEmail);
    setAlsoNotifyInSite(false);
    setConfirmAllCustomersEmail(false);
    setEmailError(null);
    const benefitText =
      coupon.discountType === 'percent'
        ? `${toPersianDigits(coupon.discountValue)}٪ تخفیف`
        : `${formatToman(coupon.discountValue)} (${formatTomanWords(coupon.discountValue)}) تخفیف`;
    setEmailSubject(`کد تخفیف اختصاصی فروشگاه موبایل امیر: ${coupon.code}`);
    setEmailMessage(
      [
        `مشتری گرامی،`,
        `کد تخفیف «${coupon.code}» با امتیاز ${benefitText} برای شما فعال شده است.`,
        productNames.length > 0
          ? `این کد تخفیف مخصوص خرید ${productNames.join('، ')} است.`
          : '',
        coupon.firstPurchaseOnly ? 'این کد ویژه اولین خرید شما در فروشگاه است.' : '',
        coupon.minOrderAmount > 0
          ? `حداقل مبلغ سفارش برای استفاده: ${formatToman(coupon.minOrderAmount)} (${formatTomanWords(coupon.minOrderAmount)})`
          : '',
        coupon.expiresAt ? `مهلت استفاده تا ${formatPersianDateTime(coupon.expiresAt)}` : '',
        'فروشگاه موبایل امیر',
      ]
        .filter(Boolean)
        .join('\n')
    );
  };

  const openHistoryModal = async (code: string) => {
    setHistoryCode(code);
    setRedemptions([]);
    setHistoryError(null);
    setHistoryUnsupported(false);
    setHistoryLoading(true);
    try {
      const res = await adminApi.listCouponRedemptions(code);
      setRedemptions(res.redemptions);
    } catch (err) {
      if (isEndpointUnsupportedError(err)) {
        setHistoryUnsupported(true);
      } else {
        setHistoryError(
          err instanceof ApiError ? err.message : 'خطا در دریافت تاریخچه مصرف کد تخفیف.'
        );
      }
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned: CouponInput = {
      code: toEnglishDigits(form.code).trim().toUpperCase(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue) || 0,
      maxDiscount:
        form.discountType === 'percent' && form.maxDiscount !== null && form.maxDiscount !== undefined
          ? Math.max(0, Number(form.maxDiscount) || 0)
          : null,
      minOrderAmount: Math.max(0, Number(form.minOrderAmount) || 0),
      isActive: Boolean(form.isActive),
      firstPurchaseOnly: Boolean(form.firstPurchaseOnly),
      allowedUserIds: Array.isArray(form.allowedUserIds) ? form.allowedUserIds : [],
      allowedProductIds: Array.isArray(form.allowedProductIds) ? form.allowedProductIds : [],
      descriptionFa: (form.descriptionFa || '').trim(),
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null,
      usageLimit:
        form.usageLimit !== null && form.usageLimit !== undefined
          ? Math.trunc(Number(form.usageLimit))
          : null,
      perUserLimit:
        form.perUserLimit !== null && form.perUserLimit !== undefined
          ? Math.trunc(Number(form.perUserLimit))
          : null,
    };

    const validation = validateCouponInput(cleaned);
    if (Object.keys(validation).length > 0) {
      setFormErrors(validation);
      return;
    }

    setFormErrors({});
    setServerError(null);
    setSaving(true);
    try {
      if (editingCode) {
        await adminApi.updateCoupon(editingCode, cleaned);
        pushToast({
          tone: 'success',
          title: 'کد تخفیف ویرایش شد',
          description: cleaned.code,
        });
      } else {
        await adminApi.createCoupon(cleaned);
        if (notifySpecialDiscount && cleaned.isActive) {
          const benefitText =
            cleaned.discountType === 'percent'
              ? `${toPersianDigits(cleaned.discountValue)}٪`
              : formatToman(cleaned.discountValue);
          void sendBulkBroadcast({
            eventType: 'special_discount',
            channels: ['in_site', 'push'],
            audienceMode:
              (cleaned.allowedUserIds?.length ?? 0) > 0 ? 'selected_users' : 'all_customers',
            recipientUserIds:
              (cleaned.allowedUserIds?.length ?? 0) > 0 ? cleaned.allowedUserIds : undefined,
            title: `تخفیف ویژه با کد ${cleaned.code}`,
            message:
              cleaned.descriptionFa ||
              `کد تخفیف ${cleaned.code} با امتیاز ${benefitText} تخفیف در فروشگاه موبایل امیر فعال شد.`,
            link: '/coupons',
          });
        }
        pushToast({
          tone: 'success',
          title: 'کد تخفیف جدید ثبت شد',
          description: cleaned.code,
        });
      }
      setModalOpen(false);
      await loadCoupons();
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : 'خطا در ذخیره کد تخفیف.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteCoupon(deleteTarget.code);
      pushToast({
        tone: 'success',
        title: 'کد تخفیف حذف شد',
        description: deleteTarget.code,
      });
      setDeleteTarget(null);
      await loadCoupons();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف کد تخفیف',
        description: err instanceof ApiError ? err.message : 'امکان حذف کد تخفیف وجود ندارد.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const filteredCoupons = coupons.filter((c) => {
    if (statusFilter === 'active' && !c.isActive) return false;
    if (statusFilter === 'inactive' && c.isActive) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.code.toLowerCase().includes(q) ||
      (c.descriptionFa || '').toLowerCase().includes(q)
    );
  });

  const filteredPickerCustomers = useMemo(() => {
    const q = userPickerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      `${c.fullName} ${c.email} ${c.phone} ${c.username || ''}`.toLowerCase().includes(q)
    );
  }, [customers, userPickerSearch]);

  const filteredPickerProducts = useMemo(() => {
    const q = productPickerSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((p) =>
      `${p.nameFa} ${p.nameEn} ${p.brand} ${p.id} ${p.slug}`.toLowerCase().includes(q)
    );
  }, [products, productPickerSearch]);

  const filteredEmailCustomers = useMemo(() => {
    const withEmail = customers.filter((c) => Boolean(c.email));
    const q = emailCustomerSearch.trim().toLowerCase();
    if (!q) return withEmail;
    return withEmail.filter((c) =>
      `${c.fullName} ${c.email} ${c.phone}`.toLowerCase().includes(q)
    );
  }, [customers, emailCustomerSearch]);

  const toggleAllowedUser = (userId: string) => {
    setForm((prev) => {
      const current = prev.allowedUserIds ?? [];
      return {
        ...prev,
        allowedUserIds: current.includes(userId)
          ? current.filter((id) => id !== userId)
          : [...current, userId],
      };
    });
  };

  const toggleAllowedProduct = (productId: string) => {
    setForm((prev) => {
      const current = prev.allowedProductIds ?? [];
      return {
        ...prev,
        allowedProductIds: current.includes(productId)
          ? current.filter((id) => id !== productId)
          : [...current, productId],
      };
    });
  };

  const handleSendCouponEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailModalCoupon || emailSubmitLockRef.current) return;
    if (!emailSubject.trim() || !emailMessage.trim()) {
      setEmailError('لطفاً عنوان و متن ایمیل را کامل وارد کنید.');
      return;
    }
    const cleanReplyTo = emailReplyTo.trim();
    if (cleanReplyTo && !isValidEmail(cleanReplyTo)) {
      setEmailError('نشانی ایمیل پاسخ (Reply-To) معتبر نیست.');
      return;
    }

    let customEmails: string[] | undefined;
    if (emailRecipientMode === 'custom') {
      const parsed = Array.from(
        new Set(
          customEmailsRaw
            .split(/[\n,;،\s]+/)
            .map((item) => item.trim().toLowerCase())
            .filter(Boolean)
        )
      );
      if (parsed.length === 0) {
        setEmailError('حداقل یک آدرس ایمیل معتبر وارد کنید.');
        return;
      }
      const invalid = parsed.filter((em) => !isValidEmail(em));
      if (invalid.length > 0) {
        setEmailError(`ایمیل نامعتبر: ${invalid[0]}`);
        return;
      }
      customEmails = parsed;
    }

    if (emailRecipientMode === 'selected' && emailSelectedUserIds.length === 0) {
      setEmailError('حداقل یک مشتری را برای ارسال ایمیل انتخاب کنید.');
      return;
    }

    if (
      (emailRecipientMode === 'all_customers' || emailRecipientMode === 'newsletter') &&
      !confirmAllCustomersEmail
    ) {
      setEmailError('برای ارسال گروهی به همه مشتریان یا مشترکین خبرنامه، تیک تایید ارسال همگانی را فعال کنید.');
      return;
    }

    setEmailError(null);
    emailSubmitLockRef.current = true;
    setSendingEmail(true);
    try {
      const targetUserIds =
        emailRecipientMode === 'targeted'
          ? emailModalCoupon.allowedUserIds
          : emailRecipientMode === 'selected'
            ? emailSelectedUserIds
            : undefined;

      const res = await adminApi.sendCouponEmail(emailModalCoupon.code, {
        recipientMode: emailRecipientMode,
        recipientUserIds: targetUserIds,
        recipientEmails: customEmails,
        subject: emailSubject.trim(),
        message: emailMessage.trim(),
        ...(cleanReplyTo ? { replyTo: cleanReplyTo, replyToEmail: cleanReplyTo } : {}),
      });
      const failedCount = res.failedCount ?? 0;
      if (res.sentCount === 0) {
        const fallbackDetail =
          failedCount > 0
            ? 'سرویس ارسال ایمیل (Resend) ارسال را رد کرد. فرستنده ایمیل (EMAIL_FROM / RESEND_FROM) و کلید RESEND_API_KEY را در سرور بررسی کنید.'
            : 'هیچ ایمیل معتبری برای ارسال یافت نشد.';
        setEmailError(
          res.message && !res.message.includes('0 مخاطب') ? res.message : fallbackDetail
        );
        return;
      }

      if (alsoNotifyInSite) {
        void sendBulkBroadcast({
          eventType: 'special_discount',
          channels: ['in_site'],
          audienceMode:
            emailRecipientMode === 'newsletter'
              ? 'newsletter'
              : emailRecipientMode === 'selected' || emailRecipientMode === 'targeted'
                ? 'selected_users'
                : emailRecipientMode === 'custom'
                  ? 'custom_contacts'
                  : 'all_customers',
          recipientUserIds: targetUserIds,
          customEmails,
          title: emailSubject.trim(),
          message: emailMessage.trim(),
          link: '/coupons',
        });
      }

      pushToast({
        tone: failedCount > 0 ? 'warning' : 'success',
        title:
          failedCount > 0
            ? 'ارسال ایمیل با خطای جزئی انجام شد'
            : 'ارسال ایمیل کد تخفیف انجام شد',
        description:
          res.message ||
          `کد ${emailModalCoupon.code} برای ${toPersianDigits(res.sentCount)} گیرنده ارسال شد${
            failedCount > 0 ? ` (${toPersianDigits(failedCount)} مورد ناموفق)` : ''
          }.`,
      });
      setEmailModalCoupon(null);
    } catch (err) {
      setEmailError(
        isEndpointUnsupportedError(err)
          ? 'مسیر POST /api/admin/coupons/:code/send-email هنوز در سرور بک‌اند ثبت نشده است.'
          : err instanceof ApiError
            ? err.message
            : 'خطا در ارسال ایمیل کد تخفیف.'
      );
    } finally {
      emailSubmitLockRef.current = false;
      setSendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#111315]">مدیریت کدهای تخفیف و کوپن‌ها</h1>
          <p className="mt-1 text-xs text-[#52565e]">
            تعریف تخفیف‌های درصدی و مبلغ ثابت، سقف تخفیف، حداقل سبد خرید و وضعیت فعال‌سازی
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadCoupons()}
            icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            به‌روزرسانی
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            ایجاد کد تخفیف
          </Button>
        </div>
      </div>

      <Card padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7c818c]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو با کد تخفیف یا شرح کمپین..."
              aria-label="جستجوی کد تخفیف"
              className="w-full h-9 pr-9 pl-3 rounded-lg border border-black/[0.14] bg-[#f6f6f7] text-xs text-[#111315] placeholder:text-[#7c818c] focus:bg-white focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <select
            aria-label="فیلتر وضعیت کد تخفیف"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
          >
            <option value="all">همه وضعیت‌ها</option>
            <option value="active">فقط کدهای فعال</option>
            <option value="inactive">فقط کدهای غیرفعال</option>
          </select>
        </div>
      </Card>

      <Card padding="md">
        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : unsupported ? (
          <EndpointUnsupportedState
            title="مدیریت کدهای تخفیف در سرور API هنوز فعال نشده است"
            description="رابط مدیریت کوپن‌ها آماده است، اما سرور هنوز Endpoint مدیریت کدهای تخفیف را ارائه نکرده است."
            endpointHint="GET /api/admin/coupons"
            onRetry={() => void loadCoupons()}
          />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadCoupons()} />
        ) : filteredCoupons.length === 0 ? (
          <EmptyState
            title="کد تخفیفی یافت نشد"
            description="اولین کد تخفیف فروشگاه را بسازید یا فیلترهای جستجو را تغییر دهید."
            icon={<TicketPercent className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
            action={
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ثبت کد تخفیف
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                  <th className="py-3 px-3">کد تخفیف</th>
                  <th className="py-3 px-3">نوع و مقدار</th>
                  <th className="py-3 px-3">سقف و حداقل</th>
                  <th className="py-3 px-3">میزان مصرف</th>
                  <th className="py-3 px-3">بازه اعتبار</th>
                  <th className="py-3 px-3">وضعیت</th>
                  <th className="py-3 px-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {filteredCoupons.map((coupon) => {
                  const isExpired =
                    Boolean(coupon.expiresAt) &&
                    new Date(coupon.expiresAt as string).getTime() < Date.now();
                  return (
                  <tr
                    key={coupon.code}
                    className="hover:bg-[#f7f8fa] transition-colors duration-150"
                  >
                    <td className="py-3 px-3">
                      <span className="font-mono font-semibold text-[#0f49bd]" dir="ltr">
                        {coupon.code}
                      </span>
                      {coupon.descriptionFa && (
                        <p className="text-[11px] text-[#52565e] mt-0.5 max-w-[220px] truncate">
                          {coupon.descriptionFa}
                        </p>
                      )}
                      <div className="mt-1 flex flex-wrap items-center gap-1">
                        {coupon.firstPurchaseOnly && (
                          <StatusTag tone="info">اولین خرید</StatusTag>
                        )}
                        {coupon.allowedProductIds && coupon.allowedProductIds.length > 0 ? (
                          <StatusTag tone="info">
                            {coupon.allowedProductIds.length === 1
                              ? `مخصوص: ${
                                  coupon.allowedProducts?.[0]?.nameFa ||
                                  products.find((p) => p.id === coupon.allowedProductIds?.[0])
                                    ?.nameFa ||
                                  '۱ کالا'
                                }`
                              : `مخصوص ${toPersianDigits(coupon.allowedProductIds.length)} کالا`}
                          </StatusTag>
                        ) : (
                          <span className="text-[10px] text-[#7c818c]">همه محصولات</span>
                        )}
                        {coupon.allowedUserIds && coupon.allowedUserIds.length > 0 ? (
                          <StatusTag tone="warning">
                            اختصاصی ({toPersianDigits(coupon.allowedUserIds.length)} کاربر)
                          </StatusTag>
                        ) : (
                          <span className="text-[10px] text-[#7c818c]">· همه کاربران</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                      <div>
                        <span className="font-semibold text-[#111315]">
                          {coupon.discountType === 'percent'
                            ? `${toPersianDigits(coupon.discountValue)}٪`
                            : formatToman(coupon.discountValue)}
                        </span>
                        <span className="mr-1.5 text-[11px] text-[#52565e]">
                          ({COUPON_TYPE_LABELS[coupon.discountType]})
                        </span>
                      </div>
                      {coupon.discountType === 'fixed' && coupon.discountValue > 0 && (
                        <p className="text-[10px] text-[#7c818c] mt-0.5">
                          {formatTomanWords(coupon.discountValue)}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#52565e] tabular-nums-fa">
                      <div>
                        سقف:{' '}
                        {coupon.maxDiscount && coupon.maxDiscount > 0
                          ? formatToman(coupon.maxDiscount)
                          : 'بدون سقف'}
                      </div>
                      <div className="text-[11px]">
                        حداقل:{' '}
                        {coupon.minOrderAmount > 0
                          ? formatToman(coupon.minOrderAmount)
                          : 'آزاد'}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa text-[#111315]">
                      <span>{toPersianDigits(coupon.usedCount ?? 0)}</span>
                      {coupon.usageLimit ? (
                        <span className="text-[#52565e]"> / {toPersianDigits(coupon.usageLimit)}</span>
                      ) : (
                        <span className="text-[#52565e]"> / نامحدود</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-[#52565e] tabular-nums-fa text-[11px]">
                      {coupon.expiresAt ? (
                        <span>تا {formatPersianDateTime(coupon.expiresAt)}</span>
                      ) : (
                        <span>بدون انقضا</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {isExpired ? (
                        <StatusTag tone="warning">منقضی‌شده</StatusTag>
                      ) : coupon.isActive ? (
                        <StatusTag tone="success">فعال</StatusTag>
                      ) : (
                        <StatusTag tone="neutral">غیرفعال</StatusTag>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-left">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEmailModal(coupon)}
                          icon={<Mail className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                        >
                          ارسال ایمیل
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => void openHistoryModal(coupon.code)}
                          icon={<History className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                        >
                          سابقه
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(coupon)}
                          aria-label={`ویرایش کد تخفیف ${coupon.code}`}
                          icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                        >
                          ویرایش
                        </Button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(coupon)}
                          aria-label={`حذف کد تخفیف ${coupon.code}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#fef3f2] hover:text-[#b42318] transition-colors duration-150"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingCode ? `ویرایش کد تخفیف ${editingCode}` : 'ایجاد کد تخفیف جدید'}
        subtitle="پیکربندی قوانین محاسبه تخفیف در سبد خرید مشتریان"
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              انصراف
            </Button>
            <Button type="submit" form="coupon-form" variant="primary" loading={saving}>
              {editingCode ? 'ذخیره تغییرات' : 'ثبت کد تخفیف'}
            </Button>
          </>
        }
      >
        <form id="coupon-form" onSubmit={handleSave} className="space-y-4">
          {serverError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
            >
              {serverError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="cp-code" className="block text-xs font-medium text-[#111315] mb-1.5">
                کد تخفیف *
              </label>
              <input
                id="cp-code"
                type="text"
                dir="ltr"
                disabled={Boolean(editingCode)}
                value={form.code}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    code: toEnglishDigits(e.target.value).toUpperCase(),
                  }))
                }
                placeholder="AMIR10"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] disabled:bg-[#f6f6f7] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.code && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.code}</p>
              )}
            </div>

            <div>
              <label htmlFor="cp-type" className="block text-xs font-medium text-[#111315] mb-1.5">
                نوع تخفیف *
              </label>
              <select
                id="cp-type"
                value={form.discountType}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    discountType: e.target.value as CouponDiscountType,
                  }))
                }
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="percent">درصدی (%)</option>
                <option value="fixed">مبلغ ثابت (تومان)</option>
              </select>
            </div>

            <div>
              <label htmlFor="cp-value" className="block text-xs font-medium text-[#111315] mb-1.5">
                {form.discountType === 'percent' ? 'درصد تخفیف (۱ تا ۱۰۰) *' : 'مبلغ تخفیف (تومان) *'}
              </label>
              {form.discountType === 'percent' ? (
                <input
                  id="cp-value"
                  type="number"
                  min={1}
                  max={100}
                  dir="ltr"
                  value={form.discountValue || ''}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      discountValue: Number(toEnglishDigits(e.target.value)) || 0,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                />
              ) : (
                <PriceInput
                  id="cp-value"
                  value={form.discountValue}
                  onChange={(val) => setForm((p) => ({ ...p, discountValue: val ?? 0 }))}
                  placeholder="مثلاً ۵۰۰٬۰۰۰"
                />
              )}
              {formErrors.discountValue && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.discountValue}</p>
              )}
            </div>

            <div>
              <label htmlFor="cp-max" className="block text-xs font-medium text-[#111315] mb-1.5">
                سقف مبلغ تخفیف (تومان)
              </label>
              <PriceInput
                id="cp-max"
                nullable
                disabled={form.discountType === 'fixed'}
                value={form.maxDiscount ?? null}
                onChange={(val) => setForm((p) => ({ ...p, maxDiscount: val }))}
                placeholder="اختیاری"
              />
              {formErrors.maxDiscount && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.maxDiscount}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cp-min-order" className="block text-xs font-medium text-[#111315] mb-1.5">
                حداقل مبلغ سبد خرید برای اعمال (تومان)
              </label>
              <PriceInput
                id="cp-min-order"
                value={form.minOrderAmount}
                onChange={(val) => setForm((p) => ({ ...p, minOrderAmount: val ?? 0 }))}
                placeholder="۰ (بدون حداقل)"
              />
              {formErrors.minOrderAmount && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.minOrderAmount}</p>
              )}
            </div>

            <div>
              <label htmlFor="cp-usage-limit" className="block text-xs font-medium text-[#111315] mb-1.5">
                سقف کل استفاده (اختیاری)
              </label>
              <input
                id="cp-usage-limit"
                type="number"
                min={1}
                dir="ltr"
                value={form.usageLimit ?? ''}
                onChange={(e) => {
                  const raw = toEnglishDigits(e.target.value).trim();
                  setForm((p) => ({ ...p, usageLimit: raw ? Number(raw) : null }));
                }}
                placeholder="نامحدود"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.usageLimit && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.usageLimit}</p>
              )}
            </div>

            <div>
              <label htmlFor="cp-user-limit" className="block text-xs font-medium text-[#111315] mb-1.5">
                محدودیت هر کاربر (اختیاری)
              </label>
              <input
                id="cp-user-limit"
                type="number"
                min={1}
                dir="ltr"
                value={form.perUserLimit ?? ''}
                onChange={(e) => {
                  const raw = toEnglishDigits(e.target.value).trim();
                  setForm((p) => ({ ...p, perUserLimit: raw ? Number(raw) : null }));
                }}
                placeholder="نامحدود"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.perUserLimit && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.perUserLimit}</p>
              )}
            </div>

            <div>
              <label htmlFor="cp-starts" className="block text-xs font-medium text-[#111315] mb-1.5">
                شروع اعتبار (اختیاری)
              </label>
              <input
                id="cp-starts"
                type="datetime-local"
                dir="ltr"
                value={form.startsAt || ''}
                onChange={(e) => setForm((p) => ({ ...p, startsAt: e.target.value || null }))}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="cp-expires" className="block text-xs font-medium text-[#111315] mb-1.5">
                پایان اعتبار / انقضا (اختیاری)
              </label>
              <input
                id="cp-expires"
                type="datetime-local"
                dir="ltr"
                value={form.expiresAt || ''}
                onChange={(e) => setForm((p) => ({ ...p, expiresAt: e.target.value || null }))}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              {formErrors.expiresAt && (
                <p className="mt-1 text-xs text-[#b42318]">{formErrors.expiresAt}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cp-desc" className="block text-xs font-medium text-[#111315] mb-1.5">
                توضیحات کمپین (فارسی)
              </label>
              <input
                id="cp-desc"
                type="text"
                value={form.descriptionFa || ''}
                onChange={(e) => setForm((p) => ({ ...p, descriptionFa: e.target.value }))}
                placeholder="مثال: تخفیف ویژه جشنواره پاییزه برای خرید گوشی"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div className="sm:col-span-2 p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#111315]">
                    مشتریان مجاز (اختصاصی برای یک یا چند کاربر)
                  </span>
                </div>
                <span className="text-[11px] text-[#52565e] tabular-nums-fa">
                  {(form.allowedUserIds ?? []).length > 0
                    ? `${toPersianDigits((form.allowedUserIds ?? []).length)} کاربر انتخاب‌شده`
                    : 'عمومی (همه مشتریان)'}
                </span>
              </div>
              <p className="text-[11px] text-[#52565e]">
                در صورت انتخاب یک یا چند مشتری، فقط همان کاربران امکان استفاده از این کد تخفیف را خواهند داشت. در صورت خالی ماندن، کد برای همه کاربران آزاد است.
              </p>

              {(form.allowedUserIds ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(form.allowedUserIds ?? []).map((uid) => {
                    const matched = customers.find((c) => c.id === uid);
                    return (
                      <span
                        key={uid}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-black/[0.1] text-[11px] text-[#111315]"
                      >
                        <span>{matched?.fullName || matched?.email || uid}</span>
                        <button
                          type="button"
                          onClick={() => toggleAllowedUser(uid)}
                          aria-label={`حذف ${matched?.fullName || uid}`}
                          className="text-[#52565e] hover:text-[#b42318]"
                        >
                          <X className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <input
                type="search"
                value={userPickerSearch}
                onChange={(e) => setUserPickerSearch(e.target.value)}
                placeholder="جستجوی نام، ایمیل یا موبایل مشتری..."
                aria-label="جستجوی مشتری برای تخصیص کد تخفیف"
                className="w-full h-8 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
              />

              <div className="max-h-36 overflow-y-auto rounded-lg border border-black/[0.08] bg-white divide-y divide-black/[0.05]">
                {customersLoading ? (
                  <p className="p-3 text-[11px] text-[#52565e]">در حال بارگذاری فهرست مشتریان...</p>
                ) : filteredPickerCustomers.length === 0 ? (
                  <p className="p-3 text-[11px] text-[#52565e]">مشتری مطابقی یافت نشد.</p>
                ) : (
                  filteredPickerCustomers.slice(0, 40).map((cust) => {
                    const checked = (form.allowedUserIds ?? []).includes(cust.id);
                    return (
                      <label
                        key={cust.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] hover:bg-[#f7f8fa] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAllowedUser(cust.id)}
                            className="h-3.5 w-3.5 accent-[#0f49bd]"
                          />
                          <span className="font-medium text-[#111315] truncate">
                            {cust.fullName || cust.email}
                          </span>
                        </span>
                        <span className="text-[#52565e] font-mono truncate max-w-[180px]" dir="ltr">
                          {cust.phone || cust.email}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="sm:col-span-2 p-3.5 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Package className="h-4 w-4 text-[#0f49bd]" strokeWidth={1.5} aria-hidden="true" />
                  <span className="text-xs font-semibold text-[#111315]">
                    محصولات مجاز (کد تخفیف مخصوص یک یا چند کالا)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {(form.allowedProductIds ?? []).length > 0 && (
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, allowedProductIds: [] }))}
                      className="text-[11px] text-[#0f49bd] hover:underline"
                    >
                      پاک کردن انتخاب‌ها
                    </button>
                  )}
                  <span className="text-[11px] text-[#52565e] tabular-nums-fa">
                    {(form.allowedProductIds ?? []).length > 0
                      ? `${toPersianDigits((form.allowedProductIds ?? []).length)} کالا انتخاب‌شده`
                      : 'همه محصولات فروشگاه'}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#52565e]">
                در صورت انتخاب یک یا چند کالا، تخفیف فقط روی قیمت همان کالاهای منتخب محاسبه و اعمال می‌شود و سایر محصولات سبد خرید تخفیف نمی‌گیرند. در صورت خالی ماندن، کد برای کل سبد خرید معتبر است.
              </p>

              {(form.allowedProductIds ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {(form.allowedProductIds ?? []).map((pid) => {
                    const matched = products.find((p) => p.id === pid);
                    return (
                      <span
                        key={pid}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-white border border-black/[0.1] text-[11px] text-[#111315]"
                      >
                        <span>{matched?.nameFa || pid}</span>
                        <button
                          type="button"
                          onClick={() => toggleAllowedProduct(pid)}
                          aria-label={`حذف ${matched?.nameFa || pid}`}
                          className="text-[#52565e] hover:text-[#b42318]"
                        >
                          <X className="h-3 w-3" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}

              <input
                type="search"
                value={productPickerSearch}
                onChange={(e) => setProductPickerSearch(e.target.value)}
                placeholder="جستجوی نام محصول، برند یا شناسه..."
                aria-label="جستجوی محصول برای کد تخفیف"
                className="w-full h-8 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] placeholder:text-[#7c818c] focus:outline-none focus:border-[#0f49bd]"
              />

              <div className="max-h-36 overflow-y-auto rounded-lg border border-black/[0.08] bg-white divide-y divide-black/[0.05]">
                {productsLoading ? (
                  <p className="p-3 text-[11px] text-[#52565e]">در حال بارگذاری فهرست کالاها...</p>
                ) : filteredPickerProducts.length === 0 ? (
                  <p className="p-3 text-[11px] text-[#52565e]">محصول مطابقی یافت نشد.</p>
                ) : (
                  filteredPickerProducts.slice(0, 40).map((prod) => {
                    const checked = (form.allowedProductIds ?? []).includes(prod.id);
                    return (
                      <label
                        key={prod.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] hover:bg-[#f7f8fa] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAllowedProduct(prod.id)}
                            className="h-3.5 w-3.5 accent-[#0f49bd]"
                          />
                          <span className="font-medium text-[#111315] truncate">
                            {prod.nameFa}
                          </span>
                        </span>
                        <span className="text-[#52565e] tabular-nums-fa shrink-0">
                          {formatToman(prod.price)}
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-black/[0.06] space-y-2.5">
              <SwitchToggle
                id="cp-first-purchase"
                checked={Boolean(form.firstPurchaseOnly)}
                onChange={(val) => setForm((p) => ({ ...p, firstPurchaseOnly: val }))}
                label="تخفیف اختصاصی اولین خرید (فقط برای مشتریانی که هنوز سفارش موفقی ثبت نکرده‌اند)"
              />
              <SwitchToggle
                id="cp-active"
                checked={form.isActive}
                onChange={(val) => setForm((p) => ({ ...p, isActive: val }))}
                label="کد تخفیف فعال و قابل استفاده در تسویه حساب"
              />
              {!editingCode && (
                <SwitchToggle
                  id="cp-notify-special"
                  checked={notifySpecialDiscount}
                  onChange={setNotifySpecialDiscount}
                  label="ارسال اعلان درون‌سایتی تخفیف ویژه پس از ثبت کد (بدون ارسال ایمیل)"
                />
              )}
            </div>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(historyCode)}
        onClose={() => setHistoryCode(null)}
        title={`سابقه مصرف کد تخفیف ${historyCode || ''}`}
        maxWidthClass="max-w-lg"
      >
        {historyLoading ? (
          <LoadingSkeleton rows={4} />
        ) : historyUnsupported ? (
          <EndpointUnsupportedState
            title="تاریخچه مصرف کوپن در سرور فعال نشده است"
            description="مسیر گزارش مصرف کوپن هنوز توسط بک‌اند ارائه نشده است."
            endpointHint={`GET /api/admin/coupons/${historyCode || ':code'}/redemptions`}
          />
        ) : historyError ? (
          <ErrorState message={historyError} />
        ) : redemptions.length === 0 ? (
          <EmptyState
            title="هنوز از این کد تخفیف استفاده نشده است"
            description="پس از ثبت سفارش با این کد، گزارش مصرف در اینجا نمایش داده می‌شود."
            icon={<History className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
          />
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {redemptions.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <p className="font-mono font-semibold text-[#0f49bd]" dir="ltr">
                    {item.orderCode}
                  </p>
                  <p className="text-[11px] text-[#52565e]">
                    {item.customerName || 'مشتری'} · {formatPersianDateTime(item.redeemedAt)}
                  </p>
                </div>
                <span className="font-semibold text-[#111315] tabular-nums-fa">
                  {formatToman(item.discountAmount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(emailModalCoupon)}
        onClose={() => setEmailModalCoupon(null)}
        title={`ارسال ایمیل کد تخفیف ${emailModalCoupon?.code || ''}`}
        subtitle="ارسال کد تخفیف به مشتریان منتخب، خریداران هدف یا مشترکین خبرنامه"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEmailModalCoupon(null)}
              disabled={sendingEmail}
            >
              انصراف
            </Button>
            <Button
              type="submit"
              form="coupon-email-form"
              variant="primary"
              loading={sendingEmail}
              icon={<Send className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              ارسال ایمیل کد تخفیف
            </Button>
          </>
        }
      >
        <form id="coupon-email-form" onSubmit={handleSendCouponEmail} className="space-y-4">
          {emailError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
            >
              {emailError}
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-[#111315] mb-2">گیرندگان ایمیل</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                ...(emailModalCoupon?.allowedUserIds?.length
                  ? [
                      {
                        value: 'targeted' as CouponEmailRecipientMode,
                        label: `کاربران اختصاصی این کد (${toPersianDigits(emailModalCoupon.allowedUserIds.length)} نفر)`,
                      },
                    ]
                  : []),
                {
                  value: 'selected' as CouponEmailRecipientMode,
                  label: 'انتخاب دستی مشتریان',
                },
                {
                  value: 'all_customers' as CouponEmailRecipientMode,
                  label: 'همه مشتریان دارای ایمیل',
                },
                {
                  value: 'newsletter' as CouponEmailRecipientMode,
                  label: 'مشترکین ایمیلی خبرنامه',
                },
                {
                  value: 'custom' as CouponEmailRecipientMode,
                  label: 'ورود دستی ایمیل‌ها',
                },
              ].map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors duration-150 ${
                    emailRecipientMode === opt.value
                      ? 'border-[#0f49bd] bg-[#eef3fc]/40 text-[#111315] font-medium'
                      : 'border-black/[0.1] bg-white text-[#52565e]'
                  }`}
                >
                  <input
                    type="radio"
                    name="coupon-email-mode"
                    checked={emailRecipientMode === opt.value}
                    onChange={() => {
                      setEmailRecipientMode(opt.value);
                      setConfirmAllCustomersEmail(false);
                      setEmailError(null);
                    }}
                    className="h-3.5 w-3.5 accent-[#0f49bd]"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          {emailRecipientMode === 'selected' && (
            <div className="p-3 rounded-xl border border-black/[0.08] bg-[#f6f6f7] space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[#52565e]">
                <span>انتخاب مشتریان ({toPersianDigits(emailSelectedUserIds.length)} نفر)</span>
                {emailSelectedUserIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setEmailSelectedUserIds([])}
                    className="text-[#0f49bd] hover:underline"
                  >
                    پاک کردن انتخاب‌ها
                  </button>
                )}
              </div>
              <input
                type="search"
                value={emailCustomerSearch}
                onChange={(e) => setEmailCustomerSearch(e.target.value)}
                placeholder="جستجوی نام یا ایمیل مشتری..."
                className="w-full h-8 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
              <div className="max-h-36 overflow-y-auto rounded-lg border border-black/[0.08] bg-white divide-y divide-black/[0.05]">
                {filteredEmailCustomers.slice(0, 50).map((cust) => {
                  const checked = emailSelectedUserIds.includes(cust.id);
                  return (
                    <label
                      key={cust.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[11px] hover:bg-[#f7f8fa] cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setEmailSelectedUserIds((prev) =>
                              prev.includes(cust.id)
                                ? prev.filter((id) => id !== cust.id)
                                : [...prev, cust.id]
                            )
                          }
                          className="h-3.5 w-3.5 accent-[#0f49bd]"
                        />
                        <span className="font-medium text-[#111315] truncate">
                          {cust.fullName || cust.email}
                        </span>
                      </span>
                      <span className="font-mono text-[#52565e]" dir="ltr">
                        {cust.email}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {emailRecipientMode === 'custom' && (
            <div>
              <label htmlFor="cp-custom-emails" className="block text-xs font-medium text-[#111315] mb-1.5">
                نشانی ایمیل‌ها (با کاما یا خط جدید جدا کنید)
              </label>
              <textarea
                id="cp-custom-emails"
                rows={3}
                dir="ltr"
                value={customEmailsRaw}
                onChange={(e) => setCustomEmailsRaw(e.target.value)}
                placeholder="ali@example.com, sara@example.com"
                className="w-full p-2.5 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          )}

          {(emailRecipientMode === 'all_customers' || emailRecipientMode === 'newsletter') && (
            <div className="p-3 rounded-lg bg-[#fffbeb] border border-[#fde68a] space-y-2">
              <p className="text-[11px] font-medium text-[#92400e]">
                {emailRecipientMode === 'all_customers'
                  ? 'هشدار ارسال همگانی: این ایمیل برای تمام مشتریان ثبت‌نام‌شده دارای ایمیل ارسال خواهد شد.'
                  : 'هشدار ارسال خبرنامه: این ایمیل برای تمام مشترکین ایمیلی خبرنامه ارسال خواهد شد.'}
              </p>
              <label className="flex items-center gap-2 text-xs text-[#111315] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmAllCustomersEmail}
                  onChange={(e) => setConfirmAllCustomersEmail(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0f49bd]"
                />
                <span>تایید می‌کنم این ایمیل به‌صورت گروهی برای همه ارسال شود</span>
              </label>
            </div>
          )}

          <div>
            <label htmlFor="cp-email-subject" className="block text-xs font-medium text-[#111315] mb-1.5">
              عنوان ایمیل *
            </label>
            <input
              id="cp-email-subject"
              type="text"
              value={emailSubject}
              onChange={(e) => setEmailSubject(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <div>
            <label htmlFor="cp-email-reply-to" className="block text-xs font-medium text-[#111315] mb-1.5">
              ایمیل پاسخ (Reply-To)
            </label>
            <input
              id="cp-email-reply-to"
              type="email"
              dir="ltr"
              value={emailReplyTo}
              onChange={(e) => setEmailReplyTo(e.target.value)}
              placeholder="support@codenameamir.ir"
              className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
            />
            <p className="mt-1 text-[11px] text-[#7c818c]">
              در صورت پاسخ مشتری به ایمیل کد تخفیف، پیام مستقیماً به این نشانی ارسال می‌شود.
            </p>
          </div>

          <div>
            <label htmlFor="cp-email-body" className="block text-xs font-medium text-[#111315] mb-1.5">
              متن پیام ایمیل *
            </label>
            <textarea
              id="cp-email-body"
              rows={5}
              value={emailMessage}
              onChange={(e) => setEmailMessage(e.target.value)}
              className="w-full p-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] leading-6 focus:outline-none focus:border-[#0f49bd]"
            />
          </div>

          <SwitchToggle
            id="cp-email-insite"
            checked={alsoNotifyInSite}
            onChange={setAlsoNotifyInSite}
            label="ثبت هم‌زمان اعلان درون‌سایتی برای همین گیرندگان"
          />
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="حذف کد تخفیف"
        description={`آیا از حذف کد تخفیف «${deleteTarget?.code || ''}» اطمینان دارید؟`}
        confirmLabel="حذف کد تخفیف"
      />
    </div>
  );
}
