import type {
  NotificationChannel,
  NotificationChannelConfig,
  NotificationEventType,
  NotificationPreferences,
} from '../types/admin';
import { formatToman, ORDER_STATUS_LABELS, toEnglishDigits } from './formatters';

export const NOTIFICATION_EVENT_TYPES: readonly NotificationEventType[] = [
  'in_site',
  'order_created',
  'payment_success',
  'payment_failed',
  'order_status_changed',
  'order_shipped',
  'order_delivered',
  'price_drop',
  'back_in_stock',
  'special_discount',
  'review_submitted',
  'question_answered',
] as const;

export const NOTIFICATION_CHANNELS: readonly NotificationChannel[] = [
  'in_site',
  'sms',
  'email',
  'push',
] as const;

export interface NotificationEventMeta {
  type: NotificationEventType;
  label: string;
  description: string;
  tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
  defaultTitle: string;
  defaultMessage: string;
  defaultLink: string;
}

export const NOTIFICATION_EVENT_META: Record<NotificationEventType, NotificationEventMeta> = {
  in_site: {
    type: 'in_site',
    label: 'اعلان درون‌سایتی',
    description: 'پیام‌ها و اطلاعیه‌های عمومی در مرکز اعلان‌های کاربری',
    tone: 'info',
    defaultTitle: 'اطلاعیه جدید فروشگاه موبایل امیر',
    defaultMessage: 'پیام جدیدی در مرکز اعلان‌های شما ثبت شده است.',
    defaultLink: '/notifications',
  },
  order_created: {
    type: 'order_created',
    label: 'اعلان ثبت سفارش',
    description: 'هنگام ثبت سفارش جدید توسط مشتری یا مدیر',
    tone: 'info',
    defaultTitle: 'ثبت سفارش جدید',
    defaultMessage: 'سفارش شما با موفقیت ثبت شد و در صف بررسی قرار گرفت.',
    defaultLink: '/orders',
  },
  payment_success: {
    type: 'payment_success',
    label: 'اعلان پرداخت موفق',
    description: 'تایید واریز و تکمیل تراکنش درگاه شاپرک',
    tone: 'success',
    defaultTitle: 'پرداخت با موفقیت تایید شد',
    defaultMessage: 'تراکنش پرداخت سفارش شما با موفقیت تایید و ثبت گردید.',
    defaultLink: '/payments',
  },
  payment_failed: {
    type: 'payment_failed',
    label: 'اعلان پرداخت ناموفق',
    description: 'ناموفق بودن تراکنش درگاه یا نیاز به پرداخت مجدد',
    tone: 'danger',
    defaultTitle: 'پرداخت سفارش ناموفق بود',
    defaultMessage: 'تراکنش پرداخت تکمیل نشد. لطفاً برای نهایی کردن سفارش مجدداً اقدام کنید.',
    defaultLink: '/payments',
  },
  order_status_changed: {
    type: 'order_status_changed',
    label: 'اعلان تغییر وضعیت سفارش',
    description: 'تغییر مرحله پردازش سفارش (آماده‌سازی، مرجوعی یا لغو)',
    tone: 'warning',
    defaultTitle: 'تغییر وضعیت پردازش سفارش',
    defaultMessage: 'وضعیت سفارش شما توسط واحد پردازش فروشگاه به‌روزرسانی شد.',
    defaultLink: '/orders',
  },
  order_shipped: {
    type: 'order_shipped',
    label: 'اعلان ارسال سفارش',
    description: 'تحویل مرسوله به پست پیشتاز یا پیک همراه با کد رهگیری',
    tone: 'info',
    defaultTitle: 'سفارش شما ارسال شد',
    defaultMessage: 'مرسوله شما تحویل واحد ارسال گردید و در مسیر تحویل قرار دارد.',
    defaultLink: '/orders',
  },
  order_delivered: {
    type: 'order_delivered',
    label: 'اعلان تحویل سفارش',
    description: 'تحویل نهایی مرسوله به خریدار',
    tone: 'success',
    defaultTitle: 'سفارش به دست شما رسید',
    defaultMessage: 'مرسوله سفارش شما با موفقیت تحویل داده شد. از خرید شما سپاسگزاریم.',
    defaultLink: '/orders',
  },
  price_drop: {
    type: 'price_drop',
    label: 'اعلان کاهش قیمت',
    description: 'اطلاع‌رسانی کاهش قیمت کالاهای محبوب و لیست علاقه‌مندی‌ها',
    tone: 'success',
    defaultTitle: 'کاهش قیمت ویژه محصول',
    defaultMessage: 'قیمت محصول مورد نظر شما کاهش یافت و اکنون با نرخ جدید عرضه می‌شود.',
    defaultLink: '/products',
  },
  back_in_stock: {
    type: 'back_in_stock',
    label: 'اعلان موجود شدن محصول',
    description: 'موجود شدن کالاهای ناموجود برای مشتریان منتظر',
    tone: 'info',
    defaultTitle: 'محصول مورد نظر موجود شد',
    defaultMessage: 'کالای درخواستی شما هم‌اکنون در انبار موجود شد و قابل سفارش است.',
    defaultLink: '/back-in-stock',
  },
  special_discount: {
    type: 'special_discount',
    label: 'اعلان تخفیف‌های ویژه',
    description: 'کمپین‌های فصلی، کدهای تخفیف اختصاصی و پیشنهادهای ویژه',
    tone: 'warning',
    defaultTitle: 'تخفیف ویژه فروشگاه موبایل امیر',
    defaultMessage: 'پیشنهاد تخفیف ویژه جدید برای خرید گوشی و لوازم جانبی فعال شده است.',
    defaultLink: '/coupons',
  },
  review_submitted: {
    type: 'review_submitted',
    label: 'اعلان ثبت نظر',
    description: 'ثبت یا تایید و انتشار دیدگاه کاربر درباره محصول',
    tone: 'neutral',
    defaultTitle: 'ثبت و انتشار دیدگاه محصول',
    defaultMessage: 'دیدگاه شما درباره محصول بررسی و با موفقیت ثبت شد.',
    defaultLink: '/support?tab=reviews',
  },
  question_answered: {
    type: 'question_answered',
    label: 'اعلان پاسخ به پرسش',
    description: 'پاسخ‌گویی کارشناس به پرسش ثبت‌شده در صفحه محصول',
    tone: 'info',
    defaultTitle: 'پاسخ به پرسش شما ثبت شد',
    defaultMessage: 'کارشناسان فروشگاه موبایل امیر به پرسش شما درباره محصول پاسخ دادند.',
    defaultLink: '/support?tab=qa',
  },
};

export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_site: 'درون‌سایتی',
  sms: 'پیامک',
  email: 'ایمیل',
  push: 'اعلان Push',
};

export function createDefaultNotificationPreferences(): NotificationPreferences {
  const defaultChannels: NotificationChannelConfig = {
    inSite: true,
    sms: true,
    email: true,
    push: true,
  };

  const events = {} as Record<NotificationEventType, NotificationChannelConfig>;
  for (const eventType of NOTIFICATION_EVENT_TYPES) {
    events[eventType] = {
      inSite: true,
      sms:
        eventType === 'order_created' ||
        eventType === 'payment_success' ||
        eventType === 'payment_failed' ||
        eventType === 'order_shipped' ||
        eventType === 'order_delivered' ||
        eventType === 'back_in_stock',
      email: true,
      push:
        eventType !== 'review_submitted',
    };
  }

  return {
    enabled: true,
    channels: defaultChannels,
    events,
    quietHoursEnabled: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '08:00',
    browserPushSubscribed: false,
  };
}

export function isChannelAllowedForEvent(
  prefs: NotificationPreferences,
  eventType: NotificationEventType,
  channel: NotificationChannel
): boolean {
  if (!prefs.enabled) return false;
  const channelKey = channel === 'in_site' ? 'inSite' : channel;
  if (!prefs.channels[channelKey]) return false;
  const eventConfig = prefs.events[eventType];
  if (!eventConfig) return true;
  return Boolean(eventConfig[channelKey]);
}

export function filterChannelsByPreferences(
  prefs: NotificationPreferences,
  eventType: NotificationEventType,
  requested: NotificationChannel[]
): NotificationChannel[] {
  return requested.filter((ch) => isChannelAllowedForEvent(prefs, eventType, ch));
}

export function normalizeIranianMobile(raw: string): string {
  const digits = toEnglishDigits(raw).replace(/[\s\-()]/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^\+989\d{9}$/.test(digits)) return `0${digits.slice(3)}`;
  if (/^00989\d{9}$/.test(digits)) return `0${digits.slice(4)}`;
  if (/^989\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return digits;
}

export function isValidIranianMobile(raw: string): boolean {
  return /^09\d{9}$/.test(normalizeIranianMobile(raw));
}

export function calculateSmsSegments(text: string): {
  length: number;
  isUnicode: boolean;
  perPart: number;
  parts: number;
} {
  const clean = text || '';
  const length = clean.length;
  // Detect non-ASCII GSM characters (e.g. Persian script)
  const isUnicode = /[^\x20-\x7E\r\n]/.test(clean);
  if (length === 0) {
    return { length: 0, isUnicode, perPart: isUnicode ? 70 : 160, parts: 0 };
  }
  const singleLimit = isUnicode ? 70 : 160;
  const multiLimit = isUnicode ? 67 : 153;
  if (length <= singleLimit) {
    return { length, isUnicode, perPart: singleLimit, parts: 1 };
  }
  return {
    length,
    isUnicode,
    perPart: multiLimit,
    parts: Math.ceil(length / multiLimit),
  };
}

export function buildOrderEventMessage(params: {
  orderCode: string;
  customerName?: string;
  status?: string;
  trackingCode?: string | null;
  totalAmount?: number;
}): { eventType: NotificationEventType; title: string; message: string } {
  const code = params.orderCode.replace(/^#/, '');
  const greeting = params.customerName ? `${params.customerName} گرامی، ` : '';
  const st = params.status || 'paid';

  if (st === 'shipped') {
    return {
      eventType: 'order_shipped',
      title: `ارسال سفارش #${code}`,
      message: `${greeting}سفارش #${code} ارسال شد.${
        params.trackingCode ? ` کد رهگیری مرسوله: ${params.trackingCode}` : ''
      }`,
    };
  }
  if (st === 'delivered') {
    return {
      eventType: 'order_delivered',
      title: `تحویل سفارش #${code}`,
      message: `${greeting}سفارش #${code} با موفقیت تحویل داده شد. از همراهی شما سپاسگزاریم.`,
    };
  }
  const statusLabel =
    ORDER_STATUS_LABELS[st as keyof typeof ORDER_STATUS_LABELS] || st;
  return {
    eventType: 'order_status_changed',
    title: `تغییر وضعیت سفارش #${code}`,
    message: `${greeting}وضعیت سفارش #${code} به «${statusLabel}» تغییر یافت.${
      params.trackingCode ? ` کد رهگیری: ${params.trackingCode}` : ''
    }`,
  };
}

export function buildPriceDropEventMessage(params: {
  productName: string;
  oldPrice: number;
  newPrice: number;
}): { title: string; message: string; discountPercent: number } {
  const drop = Math.max(0, params.oldPrice - params.newPrice);
  const discountPercent =
    params.oldPrice > 0 ? Math.round((drop / params.oldPrice) * 100) : 0;
  return {
    title: `کاهش قیمت ${params.productName}`,
    message: `قیمت «${params.productName}» از ${formatToman(params.oldPrice)} به ${formatToman(
      params.newPrice
    )} کاهش یافت.`,
    discountPercent,
  };
}
