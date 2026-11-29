import type { HomeHeroSlideDTO, HomeHeroSlideInput, Product } from '../types/admin';
import { computeDiscountPercent, formatToman, toPersianDigits } from './formatters';

export interface HomeSlideFormState {
  productId: string;
  badge: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
  image: string;
  discountBadge: string;
  captionTitle: string;
  captionSub: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ResolvedSlidePreviewDisplay {
  linkedProduct: Product | null;
  resolvedImage: string;
  isImageInherited: boolean;
  resolvedDiscountBadge: string;
  isDiscountInherited: boolean;
  resolvedCaptionTitle: string;
  resolvedCaptionSub: string;
  isCaptionSubAutoPrice: boolean;
}

export function createEmptySlideForm(nextSortOrder = 1): HomeSlideFormState {
  return {
    productId: '',
    badge: '',
    title: '',
    subtitle: '',
    ctaLabel: '',
    ctaHref: '',
    secondaryLabel: '',
    secondaryHref: '',
    image: '',
    discountBadge: '',
    captionTitle: '',
    captionSub: '',
    sortOrder: Math.max(1, Math.floor(nextSortOrder)),
    isActive: true,
  };
}

export function slideToFormState(slide: HomeHeroSlideDTO): HomeSlideFormState {
  return {
    productId: slide.productId ?? '',
    badge: slide.badge ?? '',
    title: slide.title ?? '',
    subtitle: slide.subtitle ?? '',
    ctaLabel: slide.ctaLabel ?? '',
    ctaHref: slide.ctaHref ?? '',
    secondaryLabel: slide.secondaryLabel ?? '',
    secondaryHref: slide.secondaryHref ?? '',
    image: slide.image ?? '',
    discountBadge: slide.discountBadge ?? '',
    captionTitle: slide.captionTitle ?? '',
    captionSub: slide.captionSub ?? '',
    sortOrder: slide.sortOrder >= 1 ? Math.floor(slide.sortOrder) : 1,
    isActive: Boolean(slide.isActive),
  };
}

export function buildHomeSlidePayload(form: HomeSlideFormState): HomeHeroSlideInput {
  const cleanProductId = form.productId.trim();
  const cleanDiscountBadge = form.discountBadge.trim();

  return {
    productId: cleanProductId || '',
    badge: form.badge.trim(),
    title: form.title.trim(),
    subtitle: form.subtitle.trim(),
    ctaLabel: form.ctaLabel.trim(),
    ctaHref: form.ctaHref.trim(),
    secondaryLabel: form.secondaryLabel.trim(),
    secondaryHref: form.secondaryHref.trim(),
    image: form.image.trim(),
    discountBadge: cleanDiscountBadge || '',
    captionTitle: form.captionTitle.trim(),
    captionSub: form.captionSub.trim(),
    sortOrder: Math.max(1, Math.floor(Number(form.sortOrder) || 1)),
    isActive: Boolean(form.isActive),
  };
}

export function sortHomeSlides(slides: HomeHeroSlideDTO[]): HomeHeroSlideDTO[] {
  return [...slides].sort((a, b) => a.sortOrder - b.sortOrder);
}

export function resequenceHomeSlides(slides: HomeHeroSlideDTO[]): HomeHeroSlideDTO[] {
  return slides.map((slide, idx) => ({
    ...slide,
    sortOrder: idx + 1,
  }));
}

export function reorderHomeSlides(
  slides: HomeHeroSlideDTO[],
  fromIndex: number,
  toIndex: number
): HomeHeroSlideDTO[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= slides.length ||
    toIndex >= slides.length ||
    fromIndex === toIndex
  ) {
    return slides;
  }
  const next = [...slides];
  const [moved] = next.splice(fromIndex, 1);
  if (!moved) return slides;
  next.splice(toIndex, 0, moved);
  return resequenceHomeSlides(next);
}

export function moveHomeSlideByStep(
  slides: HomeHeroSlideDTO[],
  slideId: string,
  direction: 'up' | 'down'
): HomeHeroSlideDTO[] {
  const index = slides.findIndex((s) => s.id === slideId);
  if (index === -1) return slides;
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= slides.length) return slides;
  return reorderHomeSlides(slides, index, targetIndex);
}

export function hasSlideOrderChanged(
  savedSlides: HomeHeroSlideDTO[],
  draftSlides: HomeHeroSlideDTO[]
): boolean {
  if (savedSlides.length !== draftSlides.length) return true;
  for (let i = 0; i < savedSlides.length; i += 1) {
    if (
      savedSlides[i].id !== draftSlides[i].id ||
      savedSlides[i].sortOrder !== draftSlides[i].sortOrder
    ) {
      return true;
    }
  }
  return false;
}

export function validateHomeHeroSlideInput(
  input: Pick<HomeSlideFormState, 'title' | 'sortOrder' | 'ctaHref' | 'secondaryHref' | 'image'>
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (!input.title.trim() || input.title.trim().length < 2) {
    errors.title = 'تیتر اصلی اسلاید الزامی است (حداقل ۲ کاراکتر).';
  }

  if (!Number.isInteger(input.sortOrder) || input.sortOrder < 1) {
    errors.sortOrder = 'ترتیب نمایش باید عدد صحیح ۱ یا بزرگ‌تر باشد.';
  }

  const checkHref = (value: string, field: 'ctaHref' | 'secondaryHref') => {
    const trimmed = value.trim();
    if (!trimmed) return;
    if (
      !trimmed.startsWith('/') &&
      !trimmed.startsWith('https://') &&
      !trimmed.startsWith('http://')
    ) {
      errors[field] = 'لینک مقصد باید با / یا https:// شروع شود.';
    }
  };

  checkHref(input.ctaHref, 'ctaHref');
  checkHref(input.secondaryHref, 'secondaryHref');

  const img = input.image.trim();
  if (
    img &&
    !img.startsWith('/') &&
    !img.startsWith('https://') &&
    !img.startsWith('http://') &&
    !img.startsWith('data:image/')
  ) {
    errors.image = 'آدرس تصویر باید مسیر نسبی (/) یا نشانی معتبر http/https باشد.';
  }

  return errors;
}

export function resolveSlidePreviewDisplay(
  slide: Pick<
    HomeHeroSlideDTO,
    'productId' | 'image' | 'discountBadge' | 'captionTitle' | 'captionSub' | 'title'
  >,
  productsById: Map<string, Product> | Record<string, Product>
): ResolvedSlidePreviewDisplay {
  const cleanProductId = slide.productId?.trim() || '';
  const linkedProduct = cleanProductId
    ? productsById instanceof Map
      ? (productsById.get(cleanProductId) ?? null)
      : (productsById[cleanProductId] ?? null)
    : null;

  const customImage = slide.image.trim();
  const productImage = linkedProduct?.image?.trim() || '';
  const resolvedImage = customImage || productImage;
  const isImageInherited = !customImage && Boolean(productImage);

  const customDiscount = slide.discountBadge?.trim() || '';
  const productDiscountPercent = linkedProduct
    ? linkedProduct.discountPercent && linkedProduct.discountPercent > 0
      ? linkedProduct.discountPercent
      : computeDiscountPercent(linkedProduct.price, linkedProduct.originalPrice)
    : 0;
  const inheritedDiscountLabel =
    productDiscountPercent > 0 ? `${toPersianDigits(productDiscountPercent)}٪ تخفیف` : '';
  const resolvedDiscountBadge = customDiscount || inheritedDiscountLabel;
  const isDiscountInherited = !customDiscount && Boolean(inheritedDiscountLabel);

  const resolvedCaptionTitle =
    slide.captionTitle.trim() || linkedProduct?.nameFa || slide.title.trim() || 'پیشنهاد ویژه فروشگاه';

  const customCaptionSub = slide.captionSub.trim();
  const isCaptionSubAutoPrice = !customCaptionSub && Boolean(linkedProduct && linkedProduct.price > 0);
  const resolvedCaptionSub = customCaptionSub
    ? customCaptionSub
    : linkedProduct && linkedProduct.price > 0
      ? `شروع از ${formatToman(linkedProduct.price)}`
      : '';

  return {
    linkedProduct,
    resolvedImage,
    isImageInherited,
    resolvedDiscountBadge,
    isDiscountInherited,
    resolvedCaptionTitle,
    resolvedCaptionSub,
    isCaptionSubAutoPrice,
  };
}

export function applyProductAutofillToSlideForm(
  product: Product,
  current: HomeSlideFormState
): HomeSlideFormState {
  const productUrl = product.slug ? `/product/${product.slug}` : `/product/${product.id}`;
  return {
    ...current,
    productId: product.id,
    title: current.title.trim() ? current.title : product.nameFa,
    ctaLabel: current.ctaLabel.trim()
      ? current.ctaLabel
      : `خرید ${product.nameEn || product.nameFa}`,
    ctaHref: productUrl,
    captionTitle: current.captionTitle.trim() ? current.captionTitle : product.nameFa,
  };
}
