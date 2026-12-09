import type {
  StoreBannerInput,
  StoreBannerPlacement,
  StoreCurrencyAndTaxSettings,
  StoreProviderStatus,
  StoreSettings,
} from '../types/admin';
import { isValidEmail, toEnglishDigits, toPersianDigits } from './formatters';

export type StoreSettingsTabKey =
  | 'identity'
  | 'contact'
  | 'currency'
  | 'checkout'
  | 'notifications'
  | 'storefront'
  | 'seo_maintenance';

export const SOCIAL_LINK_LABELS: ReadonlyArray<{
  key: keyof StoreSettings['contact']['socialLinks'];
  label: string;
  placeholder: string;
}> = [
  { key: 'instagram', label: 'اینستاگرام', placeholder: 'https://instagram.com/amirmobilestore' },
  { key: 'telegram', label: 'تلگرام', placeholder: 'https://t.me/amirmobilestore' },
  { key: 'whatsapp', label: 'واتساپ', placeholder: 'https://wa.me/989120000000' },
  { key: 'aparat', label: 'آپارات', placeholder: 'https://aparat.com/amirmobilestore' },
  { key: 'youtube', label: 'یوتیوب', placeholder: 'https://youtube.com/@amirmobilestore' },
  { key: 'linkedin', label: 'لینکدین', placeholder: 'https://linkedin.com/company/amirmobilestore' },
  { key: 'twitter', label: 'توییتر / X', placeholder: 'https://x.com/amirmobilestore' },
  { key: 'website', label: 'وب‌سایت یا دامنه دوم', placeholder: 'https://codenameamir.ir' },
];

export const BANNER_PLACEMENT_LABELS: Record<StoreBannerPlacement, string> = {
  top_bar: 'نوار بالای سایت (Top Bar)',
  home_middle: 'میانه صفحه اصلی (Home Middle)',
  home_bottom: 'انتهای صفحه اصلی (Home Bottom)',
  catalog_top: 'بالای صفحه کاتالوگ (Catalog Top)',
};

export const HOMEPAGE_SECTION_TOGGLES: ReadonlyArray<{
  key: keyof Pick<
    StoreSettings['homepage'],
    | 'showHeroSlider'
    | 'showCategoryStrip'
    | 'showFeaturedDeals'
    | 'showSpecialDiscountBanner'
    | 'showPopularProducts'
    | 'showBrandsSection'
    | 'showAnkerBanner'
    | 'showInstallmentsBanner'
    | 'showWhyUsSection'
    | 'showRecentlyViewed'
    | 'showBlogSection'
    | 'showTestimonials'
  >;
  label: string;
  description: string;
}> = [
  { key: 'showHeroSlider', label: 'اسلایدر اصلی (Hero Slider)', description: 'بنرهای بزرگ بالای صفحه نخست' },
  { key: 'showCategoryStrip', label: 'نوار دسته‌بندی‌ها', description: 'دسترسی سریع به دسته‌بندی گوشی و لوازم' },
  { key: 'showFeaturedDeals', label: 'پیشنهادهای شگفت‌انگیز', description: 'بخش محصولات تخفیف‌دار و ویژه روز' },
  { key: 'showSpecialDiscountBanner', label: 'بنر تخفیف ویژه', description: 'بنر تبلیغاتی کمپین فروش' },
  { key: 'showPopularProducts', label: 'محصولات پرفروش و محبوب', description: 'نمایش لیست پرفروش‌ترین گوشی‌ها' },
  { key: 'showBrandsSection', label: 'نوار برندهای منتخب', description: 'لوگوی برندهای رسمی موجود در فروشگاه' },
  { key: 'showAnkerBanner', label: 'بنر اختصاصی لوازم جانبی انکر', description: 'معرفی شارژر، پاوربانک و کابل انکر' },
  { key: 'showInstallmentsBanner', label: 'بنر خرید اقساطی اسنپ‌پی', description: 'اطلاع‌رسانی شرایط خرید اعتباری' },
  { key: 'showWhyUsSection', label: 'چرا فروشگاه موبایل امیر', description: 'ستون‌های اعتماد، گارانتی و ارسال فوری' },
  { key: 'showRecentlyViewed', label: 'بازدیدهای اخیر کاربر', description: 'نمایش آخرین محصولات مشاهده‌شده توسط مشتری' },
  { key: 'showBlogSection', label: 'مقالات و راهنمای خرید (وبلاگ)', description: 'آخرین نوشته‌های بررسی گوشی و اخبار' },
  { key: 'showTestimonials', label: 'دیدگاه‌ها و تجربه خریداران', description: 'نظرات تاییدشده مشتریان درباره خرید' },
];

export function createDefaultStoreProviderStatus(): StoreProviderStatus {
  return {
    email: {
      resendConfigured: false,
      fromAddress: 'noreply@codenameamir.ir',
      usingTestSender: true,
    },
    sms: {
      smsConfigured: false,
      provider: 'disabled',
      sender: null,
    },
  };
}

export function createDefaultStoreSettings(): StoreSettings {
  const defaultPhone = '021-88990011';
  const defaultFreeShippingThreshold = 5_000_000;
  const defaultAnnouncementText =
    'ارسال رایگان برای سفارش‌های بالای ۵ میلیون تومان با گارانتی ۱۸ ماهه و رجیستری رسمی همتا';

  return {
    identity: {
      storeName: 'فروشگاه موبایل امیر',
      storeNameEn: 'Amir Mobile Store',
      tagline: 'تضمین اصالت، رجیستری رسمی همتا و گارانتی معتبر ۱۸ ماهه',
      logoUrl: '/logo.png',
      faviconUrl: '/favicon.ico',
    },
    contact: {
      phone: defaultPhone,
      secondaryPhone: '0912-8899011',
      email: 'info@codenameamir.ir',
      supportEmail: 'support@codenameamir.ir',
      addressFa: 'تهران، خیابان جمهوری، تقاطع حافظ، مجتمع تجاری چارسو، طبقه دوم، واحد ۲۰۴',
      postalCode: '1134813511',
      mapUrl: 'https://maps.google.com/?q=35.6976,51.4092',
      socialLinks: {
        instagram: 'https://instagram.com/amirmobilestore',
        telegram: 'https://t.me/amirmobilestore',
        whatsapp: 'https://wa.me/989128899011',
        aparat: '',
        youtube: '',
        linkedin: '',
        twitter: '',
        website: 'https://codenameamir.ir',
      },
    },
    schedule: {
      workingDaysFa: 'شنبه تا پنجشنبه',
      workingHoursFa: '۱۰:۰۰ تا ۲۱:۰۰',
      supportHoursFa: 'شنبه تا پنجشنبه ۹:۳۰ تا ۲۰:۰۰ · جمعه ۱۱:۰۰ تا ۱۷:۰۰',
      holidayNotice: 'در روزهای تعطیل رسمی ارسال مرسولات در اولین روز کاری بعد انجام می‌شود.',
      holidays: [],
    },
    currencyAndTax: {
      currencyCode: 'IRT',
      currencyLabel: 'تومان',
      priceDisplayUnit: 'toman',
      priceDisplaySuffix: 'تومان',
      defaultNumeralMode: 'fa',
      tax: {
        enabled: false,
        ratePercent: 10,
        labelFa: 'مالیات بر ارزش افزوده',
        includedInPrices: true,
      },
    },
    checkout: {
      minOrderAmount: 0,
      freeShippingThreshold: defaultFreeShippingThreshold,
      allowGuestCheckout: true,
      paymentMethods: [
        {
          id: 'online_demo',
          label: 'پرداخت آنلاین اینترنتی',
          description: 'پرداخت امن با کلیه کارت‌های عضو شبکه شتاب',
          badgeText: 'پیشنهادی',
          isActive: true,
          minAmount: 10_000,
          maxAmount: null,
        },
        {
          id: 'snappay_demo',
          label: 'اسنپ‌پی (۴ قسط ماهانه)',
          description: 'خرید اقساطی ۴ قسطه بدون ضامن و چک',
          badgeText: '۴ قسط',
          isActive: true,
          minAmount: 500_000,
          maxAmount: 100_000_000,
        },
        {
          id: 'cod_demo',
          label: 'پرداخت در محل هنگام تحویل',
          description: 'تسویه با کارت‌خوان سیار هنگام تحویل مرسوله در شهر تهران',
          badgeText: 'تهران',
          isActive: true,
          minAmount: 0,
          maxAmount: 50_000_000,
        },
      ],
      shippingMethods: [
        {
          id: 'ship-tehran-courier',
          code: 'tehran_courier',
          label: 'پیک موتوری فوری شهر تهران',
          description: 'تحویل سریع همان‌روز با هماهنگی تلفنی در مناطق ۲۲ گانه تهران',
          deliverySlot: 'express',
          baseCostToman: 120_000,
          freeAboveToman: 10_000_000,
          estimatedDays: 'تحویل همان‌روز (۳ تا ۶ ساعت)',
          tehranOnly: true,
          isActive: true,
          sortOrder: 1,
        },
        {
          id: 'ship-tipax',
          code: 'tipax',
          label: 'تیپاکس (ارسال سریع بین‌شهری)',
          description: 'تحویل درب منزل ویژه مراکز استان‌ها و شهرهای بزرگ با بیمه کامل',
          deliverySlot: 'standard',
          baseCostToman: 145_000,
          freeAboveToman: 15_000_000,
          estimatedDays: '۱ تا ۲ روز کاری',
          tehranOnly: false,
          isActive: true,
          sortOrder: 2,
        },
        {
          id: 'ship-pishtaz',
          code: 'pishtaz',
          label: 'پست پیشتاز شرکت ملی پست',
          description: 'ارسال بیمه‌شده به تمام شهرها و روستاهای ایران با کد رهگیری پستی',
          deliverySlot: 'standard',
          baseCostToman: 85_000,
          freeAboveToman: defaultFreeShippingThreshold,
          estimatedDays: '۲ تا ۴ روز کاری',
          tehranOnly: false,
          isActive: true,
          sortOrder: 3,
        },
      ],
    },
    notifications: {
      sms: {
        enabled: false,
        provider: 'disabled',
        senderNumber: '',
        sendOnOrderPlaced: true,
        sendOnPaymentResult: true,
        sendOnStatusChanged: true,
        sendOnBackInStock: true,
        orderPlacedTemplate:
          'مشتری گرامی، سفارش شما با کد {orderCode} در {storeName} با موفقیت ثبت شد.',
        statusChangedTemplate:
          'وضعیت سفارش {orderCode} به «{status}» تغییر یافت. فروشگاه موبایل امیر',
      },
      email: {
        enabled: true,
        senderName: 'فروشگاه موبایل امیر',
        fromEmail: 'noreply@codenameamir.ir',
        replyToEmail: 'support@codenameamir.ir',
        sendOnOrderPlaced: true,
        sendOnPaymentResult: true,
        sendOnStatusChanged: true,
        sendOnWelcome: true,
        sendOnTicketCreated: true,
        sendOnTicketStatusChanged: true,
        sendOnTicketReply: true,
        footerSignature: 'با احترام، تیم پشتیبانی فروشگاه موبایل امیر',
      },
    },
    homepage: {
      heroAutoplaySeconds: 6,
      showHeroSlider: true,
      showCategoryStrip: true,
      showFeaturedDeals: true,
      showSpecialDiscountBanner: true,
      showPopularProducts: true,
      showBrandsSection: true,
      showAnkerBanner: true,
      showInstallmentsBanner: true,
      showWhyUsSection: true,
      showRecentlyViewed: true,
      showBlogSection: true,
      showTestimonials: true,
      featuredDealsTitle: 'پیشنهادهای شگفت‌انگیز امروز',
      featuredDealsSubtitle: 'تخفیف‌های محدود روی گوشی‌ها و گجت‌های منتخب با گارانتی ۱۸ ماهه',
      specialDiscountBannerBadge: 'جشنواره ویژه',
      specialDiscountBannerTitle: 'تخفیف ویژه خرید گوشی‌های پرچم‌دار',
      specialDiscountBannerBody: 'ارسال اکسپرس رایگان و بیمه اصالت کالا در سفارش‌های جشنواره',
      popularProductsTitle: 'محبوب‌ترین گوشی‌ها و لوازم جانبی',
      brandsTitle: 'برندهای رسمی موجود در فروشگاه',
      blogTitle: 'راهنمای خرید و بررسی تخصصی موبایل',
    },
    menus: {
      headerLinks: [
        { id: 'menu-phones', label: 'گوشی موبایل', href: '/catalog?category=phones', categoryId: 'phones', accent: false, isActive: true, sortOrder: 1 },
        { id: 'menu-tablets', label: 'تبلت', href: '/catalog?category=tablets', categoryId: 'tablets', accent: false, isActive: true, sortOrder: 2 },
        { id: 'menu-watches', label: 'ساعت هوشمند', href: '/catalog?category=smartwatches', categoryId: 'smartwatches', accent: false, isActive: true, sortOrder: 3 },
        { id: 'menu-audio', label: 'هدفون و ایرپاد', href: '/catalog?category=audio', categoryId: 'audio', accent: false, isActive: true, sortOrder: 4 },
        { id: 'menu-deals', label: 'پیشنهاد ویژه', href: '/catalog?deals=true', accent: true, isActive: true, sortOrder: 5 },
        { id: 'menu-blog', label: 'وبلاگ', href: '/blog', accent: false, isActive: true, sortOrder: 6 },
      ],
    },
    footer: {
      aboutTitle: 'درباره فروشگاه موبایل امیر',
      aboutText:
        'فروشگاه تخصصی موبایل امیر عرضه کننده گوشی‌های هوشمند آیفون، سامسونگ، شیائومی و لوازم جانبی اورجینال با ضمانت رجیستری رسمی همتا و ۱۸ ماه گارانتی شرکتی است.',
      copyrightText: 'تمامی حقوق مادی و معنوی این وب‌سایت متعلق به فروشگاه موبایل امیر است.',
      rightTagline: 'تضمین اصالت، رجیستری رسمی و ارسال سریع به سراسر ایران',
      showTrustPillars: true,
      showNewsletter: true,
      newsletterTitle: 'عضویت در خبرنامه تخفیف‌ها',
      newsletterDescription: 'از کاهش قیمت گوشی‌ها و کدهای تخفیف ویژه زودتر از همه باخبر شوید.',
      quickLinks: [
        { id: 'fql-1', label: 'فروشگاه و کاتالوگ', href: '/catalog', isActive: true },
        { id: 'fql-2', label: 'مقالات و راهنمای خرید', href: '/blog', isActive: true },
        { id: 'fql-3', label: 'درباره ما', href: '/about', isActive: true },
        { id: 'fql-4', label: 'تماس با ما', href: '/contact', isActive: true },
      ],
      customerServiceLinks: [
        { id: 'fcs-1', label: 'پیگیری سفارش', href: '/track-order', isActive: true },
        { id: 'fcs-2', label: 'پرسش‌های متداول', href: '/faq', isActive: true },
        { id: 'fcs-3', label: 'شرایط گارانتی و مرجوعی', href: '/warranty-terms', isActive: true },
        { id: 'fcs-4', label: 'حریم خصوصی', href: '/privacy', isActive: true },
      ],
    },
    maintenance: {
      enabled: false,
      allowAdminBypass: true,
      title: 'فروشگاه در حال به‌روزرسانی فنی است',
      message: 'برای ارائه خدمات بهتر در حال ارتقای سرورها هستیم. به‌زودی با دسترس‌پذیری کامل بازمی‌گردیم.',
      expectedReturnLabel: 'بازگشت تا ساعاتی دیگر',
    },
    messages: {
      announcementActive: true,
      announcementText: defaultAnnouncementText,
      announcementLink: '/catalog',
      topSecurityBadgeText: 'ضمانت اصالت و رجیستری رسمی همتا',
      holidayBannerMessage: 'به مناسبت تعطیلات رسمی، ارسال مرسولات از اولین روز کاری انجام خواهد شد.',
      cartNotice: 'قیمت نهایی سبد خرید تا ۱۵ دقیقه پس از ورود به صفحه تسویه رزرو می‌ماند.',
      checkoutNotice: 'لطفاً پیش از پرداخت، نشانی، کد پستی و شماره تماس گیرنده را دقیق بررسی کنید.',
      emptyCartMessage: 'سبد خرید شما در حال حاضر خالی است. برای انتخاب محصول به کاتالوگ بروید.',
      orderSuccessMessage: 'سفارش شما با موفقیت ثبت شد و کد رهگیری برایتان ارسال گردید.',
      outOfStockMessage: 'این محصول هم‌اکنون ناموجود است. می‌توانید در صف اطلاع‌رسانی موجودی ثبت‌نام کنید.',
    },
    supportPhone: defaultPhone,
    freeShippingThreshold: defaultFreeShippingThreshold,
    announcementText: defaultAnnouncementText,
  };
}

export function syncDerivedRootFields(settings: StoreSettings): StoreSettings {
  return {
    ...settings,
    supportPhone: settings.contact.phone,
    freeShippingThreshold: settings.checkout.freeShippingThreshold,
    announcementText: settings.messages.announcementText,
  };
}

const SAFE_DATA_IMAGE_RE =
  /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_FAVICON_DATA_IMAGE_RE =
  /^data:image\/(png|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=\s]+$/i;

export function isSafeStoreUrl(
  rawUrl: string,
  options?: { allowDataImage?: boolean; allowFaviconData?: boolean }
): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return true;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/') ||
    lower.startsWith('data:application/')
  ) {
    return false;
  }

  if (options?.allowFaviconData && SAFE_FAVICON_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed.length <= 600_000;
  }

  if (options?.allowDataImage && SAFE_DATA_IMAGE_RE.test(trimmed)) {
    return trimmed.length <= 2_500_000;
  }

  if (trimmed.startsWith('data:')) {
    return false;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true;
  }

  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

export function isValidJalaliDate(raw: string): boolean {
  const en = toEnglishDigits((raw || '').trim());
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(en);
  if (!match) return false;
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  return year >= 1300 && year <= 1500 && month >= 1 && month <= 12 && day >= 1 && day <= 31;
}

export function formatStorePricePreview(
  amountToman: number,
  currencyAndTax: Pick<
    StoreCurrencyAndTaxSettings,
    'currencyCode' | 'currencyLabel' | 'priceDisplayUnit' | 'priceDisplaySuffix' | 'defaultNumeralMode'
  >
): string {
  const safeToman = Number.isFinite(amountToman) ? Math.max(0, amountToman) : 0;
  let value = safeToman;

  switch (currencyAndTax.priceDisplayUnit) {
    case 'thousand_toman':
      value = safeToman / 1_000;
      break;
    case 'million_toman':
      value = safeToman / 1_000_000;
      break;
    case 'rial':
      value = safeToman * 10;
      break;
    case 'toman':
    default:
      value = safeToman;
      break;
  }

  const isWhole = Math.abs(value - Math.round(value)) < 1e-6;
  const fixedStr = isWhole
    ? String(Math.round(value))
    : value.toFixed(2).replace(/\.?0+$/, '');

  const [intPart, decPart] = fixedStr.split('.');
  const sep = currencyAndTax.defaultNumeralMode === 'fa' ? '٬' : ',';
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const combined = decPart
    ? `${groupedInt}${currencyAndTax.defaultNumeralMode === 'fa' ? '٫' : '.'}${decPart}`
    : groupedInt;

  const digits =
    currencyAndTax.defaultNumeralMode === 'fa' ? toPersianDigits(combined) : toEnglishDigits(combined);

  const suffix =
    currencyAndTax.priceDisplaySuffix.trim() ||
    currencyAndTax.currencyLabel.trim() ||
    (currencyAndTax.currencyCode === 'IRR' ? 'ریال' : 'تومان');

  return `${digits} ${suffix}`;
}

export interface StoreSettingsValidationResult {
  errors: Record<string, string>;
  tabErrors: Record<StoreSettingsTabKey, number>;
}

const TAB_FOR_FIELD_PREFIX: Array<[string, StoreSettingsTabKey]> = [
  ['identity.', 'identity'],
  ['contact.', 'contact'],
  ['schedule.', 'contact'],
  ['currencyAndTax.', 'currency'],
  ['checkout.', 'checkout'],
  ['notifications.', 'notifications'],
  ['homepage.', 'storefront'],
  ['menus.', 'storefront'],
  ['footer.', 'storefront'],
  ['maintenance.', 'seo_maintenance'],
  ['messages.', 'seo_maintenance'],
];

export function validateStoreSettings(settings: StoreSettings): StoreSettingsValidationResult {
  const errors: Record<string, string> = {};

  // Tab 1: Identity
  if (!settings.identity.storeName.trim() || settings.identity.storeName.trim().length < 2) {
    errors['identity.storeName'] = 'نام فارسی فروشگاه الزامی است (حداقل ۲ کاراکتر).';
  }
  if (!isSafeStoreUrl(settings.identity.logoUrl, { allowDataImage: true })) {
    errors['identity.logoUrl'] = 'نشانی لوگو باید مسیر معتبر سایت، https:// یا تصویر DataURL مجاز باشد.';
  }
  if (!isSafeStoreUrl(settings.identity.faviconUrl, { allowFaviconData: true })) {
    errors['identity.faviconUrl'] =
      'نشانی فاوآیکون باید مسیر معتبر سایت، https:// یا فایل PNG/ICO مجاز باشد.';
  }

  // Tab 2: Contact & Schedule
  if (settings.contact.email.trim() && !isValidEmail(settings.contact.email)) {
    errors['contact.email'] = 'نشانی ایمیل اصلی فروشگاه معتبر نیست.';
  }
  if (settings.contact.supportEmail.trim() && !isValidEmail(settings.contact.supportEmail)) {
    errors['contact.supportEmail'] = 'نشانی ایمیل پشتیبانی معتبر نیست.';
  }
  if (!isSafeStoreUrl(settings.contact.mapUrl)) {
    errors['contact.mapUrl'] = 'لینک نقشه باید با https:// یا / شروع شود.';
  }
  for (const item of SOCIAL_LINK_LABELS) {
    const val = settings.contact.socialLinks[item.key] || '';
    if (!isSafeStoreUrl(val)) {
      errors[`contact.socialLinks.${item.key}`] = `نشانی ${item.label} معتبر نیست.`;
    }
  }
  settings.schedule.holidays.forEach((h, idx) => {
    if (!h.title.trim()) {
      errors[`schedule.holidays.${idx}.title`] = 'عنوان مناسبت تعطیل الزامی است.';
    }
    if (!isValidJalaliDate(h.dateJalali)) {
      errors[`schedule.holidays.${idx}.dateJalali`] =
        'تاریخ شمسی باید با فرمت ۱۴۰۰/۰۱/۰۱ وارد شود.';
    }
  });

  // Tab 3: Currency & Tax
  if (
    !Number.isFinite(settings.currencyAndTax.tax.ratePercent) ||
    settings.currencyAndTax.tax.ratePercent < 0 ||
    settings.currencyAndTax.tax.ratePercent > 50
  ) {
    errors['currencyAndTax.tax.ratePercent'] = 'نرخ مالیات باید عددی بین ۰ تا ۵۰ درصد باشد.';
  }
  if (settings.currencyAndTax.tax.enabled && !settings.currencyAndTax.tax.labelFa.trim()) {
    errors['currencyAndTax.tax.labelFa'] = 'عنوان نمایشی مالیات هنگام فعال بودن الزامی است.';
  }

  // Tab 4: Checkout & Shipping
  if (
    !Number.isFinite(settings.checkout.minOrderAmount) ||
    settings.checkout.minOrderAmount < 0 ||
    !Number.isInteger(settings.checkout.minOrderAmount)
  ) {
    errors['checkout.minOrderAmount'] = 'حداقل مبلغ سفارش باید عدد صحیح غیرمنفی باشد.';
  }
  if (
    !Number.isFinite(settings.checkout.freeShippingThreshold) ||
    settings.checkout.freeShippingThreshold < 0 ||
    !Number.isInteger(settings.checkout.freeShippingThreshold)
  ) {
    errors['checkout.freeShippingThreshold'] = 'آستانه ارسال رایگان باید عدد صحیح غیرمنفی باشد.';
  }
  settings.checkout.paymentMethods.forEach((pm, idx) => {
    if (!pm.label.trim()) {
      errors[`checkout.paymentMethods.${idx}.label`] = 'عنوان روش پرداخت الزامی است.';
    }
    if (pm.minAmount !== null && (!Number.isFinite(pm.minAmount) || pm.minAmount < 0)) {
      errors[`checkout.paymentMethods.${idx}.minAmount`] = 'حداقل مبلغ نمی‌تواند منفی باشد.';
    }
    if (pm.maxAmount !== null && (!Number.isFinite(pm.maxAmount) || pm.maxAmount < 0)) {
      errors[`checkout.paymentMethods.${idx}.maxAmount`] = 'حداکثر مبلغ نمی‌تواند منفی باشد.';
    }
    if (
      pm.minAmount !== null &&
      pm.maxAmount !== null &&
      Number.isFinite(pm.minAmount) &&
      Number.isFinite(pm.maxAmount) &&
      pm.maxAmount < pm.minAmount
    ) {
      errors[`checkout.paymentMethods.${idx}.maxAmount`] =
        'حداکثر مبلغ نمی‌تواند کمتر از حداقل مبلغ باشد.';
    }
  });
  settings.checkout.shippingMethods.forEach((sm, idx) => {
    if (!sm.label.trim()) {
      errors[`checkout.shippingMethods.${idx}.label`] = 'عنوان روش ارسال الزامی است.';
    }
    if (!Number.isFinite(sm.baseCostToman) || sm.baseCostToman < 0) {
      errors[`checkout.shippingMethods.${idx}.baseCostToman`] =
        'هزینه پایه ارسال نمی‌تواند منفی باشد.';
    }
    if (
      sm.freeAboveToman !== null &&
      (!Number.isFinite(sm.freeAboveToman) || sm.freeAboveToman < 0)
    ) {
      errors[`checkout.shippingMethods.${idx}.freeAboveToman`] =
        'سقف ارسال رایگان نمی‌تواند منفی باشد.';
    }
  });

  // Tab 5: Notifications
  if (
    settings.notifications.email.fromEmail.trim() &&
    !isValidEmail(settings.notifications.email.fromEmail)
  ) {
    errors['notifications.email.fromEmail'] = 'ایمیل فرستنده (From Email) معتبر نیست.';
  }
  if (
    settings.notifications.email.replyToEmail.trim() &&
    !isValidEmail(settings.notifications.email.replyToEmail)
  ) {
    errors['notifications.email.replyToEmail'] = 'ایمیل پاسخ (Reply-To) معتبر نیست.';
  }

  // Tab 6: Storefront (Homepage, Menus, Footer)
  if (
    !Number.isInteger(settings.homepage.heroAutoplaySeconds) ||
    settings.homepage.heroAutoplaySeconds < 2 ||
    settings.homepage.heroAutoplaySeconds > 20
  ) {
    errors['homepage.heroAutoplaySeconds'] = 'زمان تعویض خودکار اسلایدر باید بین ۲ تا ۲۰ ثانیه باشد.';
  }
  settings.menus.headerLinks.forEach((link, idx) => {
    if (!link.label.trim()) {
      errors[`menus.headerLinks.${idx}.label`] = 'عنوان لینک منو الزامی است.';
    }
    if (!link.href.trim() || !isSafeStoreUrl(link.href)) {
      errors[`menus.headerLinks.${idx}.href`] = 'آدرس لینک منو نامعتبر است.';
    }
  });
  settings.footer.quickLinks.forEach((link, idx) => {
    if (!link.label.trim()) {
      errors[`footer.quickLinks.${idx}.label`] = 'عنوان لینک الزامی است.';
    }
    if (!link.href.trim() || !isSafeStoreUrl(link.href)) {
      errors[`footer.quickLinks.${idx}.href`] = 'آدرس لینک نامعتبر است.';
    }
  });
  settings.footer.customerServiceLinks.forEach((link, idx) => {
    if (!link.label.trim()) {
      errors[`footer.customerServiceLinks.${idx}.label`] = 'عنوان لینک الزامی است.';
    }
    if (!link.href.trim() || !isSafeStoreUrl(link.href)) {
      errors[`footer.customerServiceLinks.${idx}.href`] = 'آدرس لینک نامعتبر است.';
    }
  });

  // Tab 7: Maintenance & Messages
  if (settings.maintenance.enabled) {
    if (!settings.maintenance.title.trim()) {
      errors['maintenance.title'] = 'عنوان صفحه تعمیر و نگهداری الزامی است.';
    }
    if (!settings.maintenance.message.trim()) {
      errors['maintenance.message'] = 'پیام توضیحی حالت تعمیر و نگهداری الزامی است.';
    }
  }
  if (!isSafeStoreUrl(settings.messages.announcementLink)) {
    errors['messages.announcementLink'] = 'لینک نوار اطلاع‌رسانی معتبر نیست.';
  }

  const tabErrors: Record<StoreSettingsTabKey, number> = {
    identity: 0,
    contact: 0,
    currency: 0,
    checkout: 0,
    notifications: 0,
    storefront: 0,
    seo_maintenance: 0,
  };

  for (const field of Object.keys(errors)) {
    const found = TAB_FOR_FIELD_PREFIX.find(([prefix]) => field.startsWith(prefix));
    if (found) {
      tabErrors[found[1]] += 1;
    }
  }

  return { errors, tabErrors };
}

export function validateStoreBannerInput(input: StoreBannerInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.title.trim() || input.title.trim().length < 2) {
    errors.title = 'عنوان بنر الزامی است (حداقل ۲ کاراکتر).';
  }
  if (!input.imageUrl.trim()) {
    errors.imageUrl = 'نشانی یا فایل تصویر بنر الزامی است.';
  } else if (!isSafeStoreUrl(input.imageUrl, { allowDataImage: true })) {
    errors.imageUrl = 'نشانی تصویر بنر نامعتبر یا غیرایمن است.';
  }
  if (input.linkUrl.trim() && !isSafeStoreUrl(input.linkUrl)) {
    errors.linkUrl = 'لینک هدف بنر باید با / یا https:// شروع شود.';
  }
  if (!Number.isInteger(input.sortOrder) || input.sortOrder < 0) {
    errors.sortOrder = 'ترتیب نمایش باید عدد صحیح غیرمنفی باشد.';
  }
  return errors;
}

export async function compressLogoFileToDataUrl(file: File, maxDim = 512): Promise<string> {
  const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);
  if (!allowedMimes.has(file.type)) {
    throw new Error('فرمت لوگو باید PNG، JPEG یا WebP باشد.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('حجم فایل لوگو نباید بیشتر از ۵ مگابایت باشد.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('خواندن تصویر انتخاب‌شده ناموفق بود.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || maxDim) * scale));
    const targetH = Math.max(1, Math.round((img.height || maxDim) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('مرورگر امکان پردازش تصویر را ندارد.');
    }
    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outputMime =
      file.type === 'image/png'
        ? 'image/png'
        : file.type === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

    let dataUrl = canvas.toDataURL(outputMime, 0.86);
    if (dataUrl.length > 600_000 && outputMime === 'image/png') {
      dataUrl = canvas.toDataURL('image/webp', 0.85);
    }
    if (!isSafeStoreUrl(dataUrl, { allowDataImage: true })) {
      throw new Error('خروجی تصویر فشرده‌شده از حد مجاز فراتر رفت.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function readFaviconFileToDataUrl(file: File): Promise<string> {
  const nameLower = file.name.toLowerCase();
  const isIco =
    file.type === 'image/x-icon' ||
    file.type === 'image/vnd.microsoft.icon' ||
    nameLower.endsWith('.ico');
  const isPng = file.type === 'image/png' || nameLower.endsWith('.png');

  if (!isIco && !isPng) {
    throw new Error('فرمت فاوآیکون باید PNG یا ICO باشد.');
  }
  if (file.size > 256 * 1024) {
    throw new Error('حجم فاوآیکون نباید بیشتر از ۲۵۶ کیلوبایت باشد.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('خواندن فایل فاوآیکون ناموفق بود.'));
      }
    };
    reader.onerror = () => reject(new Error('خواندن فایل فاوآیکون با خطا مواجه شد.'));
    reader.readAsDataURL(file);
  });

  if (!isSafeStoreUrl(dataUrl, { allowFaviconData: true })) {
    throw new Error('فرمت باینری فاوآیکون مجاز نیست.');
  }
  return dataUrl;
}
