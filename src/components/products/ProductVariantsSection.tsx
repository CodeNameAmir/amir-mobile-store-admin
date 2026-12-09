import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Boxes,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Grid3X3,
  Layers,
  Minus,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Warehouse as WarehouseIcon,
  X,
} from 'lucide-react';
import type {
  ProductColor,
  ProductVariant,
  ProductVariantInput,
  StorageVariant,
  Warehouse,
  WarehouseStockItem,
  WarrantyItem,
} from '../../types/admin';
import { adminApi } from '../../services/adminApi';
import { ApiError } from '../../services/apiClient';
import { useToast } from '../../context/ToastContext';
import { useRouter } from '../../router';
import {
  calculateProfitMargin,
  formatPersianNumber,
  formatToman,
  formatTomanWords,
  generateIdempotencyKey,
  toEnglishDigits,
  toPersianDigits,
  validateVariantInput,
} from '../../utils/formatters';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { PriceInput } from '../ui/PriceInput';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusTag } from '../ui/StatusBadge';
import { SwitchToggle } from '../ui/SwitchToggle';
import { EmptyState, ErrorState, LoadingSkeleton } from '../ui/StateViews';

export interface DraftProductVariant extends ProductVariantInput {
  draftId: string;
  initialStock: number;
  warehouseId?: string;
}

export interface ProductDefaultsForVariants {
  nameEn?: string;
  brand?: string;
  price?: number;
  originalPrice?: number | null;
  warrantyId?: string | null;
  colors?: ProductColor[];
  storageOptions?: StorageVariant[];
}

interface ProductVariantsSectionProps {
  mode?: 'create' | 'edit';
  productId: string;
  initialVariants?: ProductVariant[];
  productDefaults?: ProductDefaultsForVariants;
  draftVariants?: DraftProductVariant[];
  onDraftVariantsChange?: (next: DraftProductVariant[]) => void;
  onVariantsCountChange?: (count: number) => void;
}

interface ColorPreset {
  nameFa: string;
  nameEn: string;
  hex: string;
  code: string;
}

interface RegionPreset {
  id: string;
  label: string;
  simType: string;
  partNumber: string;
  code: string;
}

const COLOR_PRESETS: ColorPreset[] = [
  { nameFa: 'مشکی تیتانیوم', nameEn: 'Black Titanium', hex: '#1e293b', code: 'BLK' },
  { nameFa: 'سفید تیتانیوم', nameEn: 'White Titanium', hex: '#f8fafc', code: 'WHT' },
  { nameFa: 'تیتانیوم صحرایی', nameEn: 'Desert Titanium', hex: '#c2a98b', code: 'DSRT' },
  { nameFa: 'تیتانیوم طبیعی', nameEn: 'Natural Titanium', hex: '#9ca3af', code: 'NAT' },
  { nameFa: 'مشکی', nameEn: 'Black', hex: '#111315', code: 'BLK' },
  { nameFa: 'سفید', nameEn: 'White', hex: '#ffffff', code: 'WHT' },
  { nameFa: 'سرمه‌ای', nameEn: 'Navy Blue', hex: '#1e3a8a', code: 'NVY' },
  { nameFa: 'آبی', nameEn: 'Blue', hex: '#2563eb', code: 'BLU' },
  { nameFa: 'سبز', nameEn: 'Green', hex: '#166534', code: 'GRN' },
  { nameFa: 'نقره‌ای', nameEn: 'Silver', hex: '#cbd5e1', code: 'SLV' },
  { nameFa: 'طلایی', nameEn: 'Gold', hex: '#d4af37', code: 'GLD' },
  { nameFa: 'بنفش', nameEn: 'Purple', hex: '#7c3aed', code: 'PRP' },
  { nameFa: 'صورتی', nameEn: 'Pink', hex: '#ec4899', code: 'PNK' },
];

const STORAGE_PRESETS = ['64GB', '128GB', '256GB', '512GB', '1TB', '2TB'];
const RAM_PRESETS = ['4GB', '6GB', '8GB', '12GB', '16GB'];

const REGION_PRESETS: RegionPreset[] = [
  { id: 'zaa', label: 'دو سیم‌کارت ZAA', simType: 'دو سیم‌کارت فیزیکی', partNumber: 'ZA/A', code: 'ZAA' },
  { id: 'lla', label: 'تک سیم + eSIM (LLA)', simType: 'تک سیم‌کارت + eSIM', partNumber: 'LL/A', code: 'LLA' },
  { id: 'cha', label: 'دو سیم‌کارت CHA', simType: 'دو سیم‌کارت فیزیکی', partNumber: 'CH/A', code: 'CHA' },
  { id: 'global', label: 'پک گلوبال', simType: 'دو سیم‌کارت', partNumber: 'Global', code: 'GLB' },
  { id: 'vietnam', label: 'ویتنام', simType: 'دو سیم‌کارت', partNumber: 'Vietnam', code: 'VNM' },
  { id: 'hna', label: 'پک هند HNA', simType: 'دو سیم‌کارت', partNumber: 'HN/A', code: 'HNA' },
];

const PERSIAN_COLOR_CODE_MAP: Array<[string, string]> = [
  ['صحرا', 'DSRT'],
  ['طبیعی', 'NAT'],
  ['نچرال', 'NAT'],
  ['مشکی', 'BLK'],
  ['سیاه', 'BLK'],
  ['سفید', 'WHT'],
  ['سرمه', 'NVY'],
  ['آبی', 'BLU'],
  ['سبز', 'GRN'],
  ['نقره', 'SLV'],
  ['طلا', 'GLD'],
  ['بنفش', 'PRP'],
  ['صورتی', 'PNK'],
  ['قرمز', 'RED'],
  ['خاکستری', 'GRY'],
  ['نوک', 'GRY'],
  ['نارنجی', 'ORG'],
  ['زرد', 'YLW'],
];

function inferColorCode(colorFa?: string | null, colorEn?: string | null): string {
  const enClean = (colorEn || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (enClean.length >= 2) {
    return enClean.slice(0, 4);
  }
  const fa = (colorFa || '').trim();
  for (const [needle, code] of PERSIAN_COLOR_CODE_MAP) {
    if (fa.includes(needle)) return code;
  }
  return '';
}

function inferStorageCode(storage?: string | null): string {
  const clean = toEnglishDigits(storage || '').toUpperCase();
  if (!clean.trim()) return '';
  const tbMatch = clean.match(/(\d+)\s*(TB|ترا)/);
  if (tbMatch) return `${tbMatch[1]}TB`;
  const gbMatch = clean.match(/(\d+)\s*(GB|گیگ)?/);
  if (gbMatch) return `${gbMatch[1]}`;
  return clean.replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

function inferProductPrefix(productId: string, nameEn?: string, brand?: string): string {
  const raw = (productId || nameEn || brand || 'ITEM').trim().toUpperCase();
  const compact = raw
    .replace(/IPHONE/g, 'IP')
    .replace(/GALAXY/g, 'GLX')
    .replace(/SAMSUNG/g, 'SAM')
    .replace(/XIAOMI/g, 'XIA')
    .replace(/PRO-MAX|PROMAX|PRO MAX/g, 'PM')
    .replace(/ULTRA/g, 'U')
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 8);
  return compact || 'ITEM';
}

function buildUniqueSku(params: {
  productId: string;
  nameEn?: string;
  brand?: string;
  storage?: string | null;
  colorNameFa?: string | null;
  colorNameEn?: string | null;
  partNumber?: string | null;
  existingSkus: Set<string>;
}): string {
  const prefix = inferProductPrefix(params.productId, params.nameEn, params.brand);
  const stCode = inferStorageCode(params.storage);
  const colCode = inferColorCode(params.colorNameFa, params.colorNameEn);
  const pnCode = (params.partNumber || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

  const parts = [prefix, stCode, colCode, pnCode].filter(Boolean);
  const base = parts.join('-') || `${prefix}-VAR`;

  if (!params.existingSkus.has(base)) {
    return base;
  }
  let idx = 2;
  while (idx < 999) {
    const candidate = `${base}-${String(idx).padStart(2, '0')}`;
    if (!params.existingSkus.has(candidate)) {
      return candidate;
    }
    idx += 1;
  }
  return `${base}-${Date.now().toString().slice(-4)}`;
}

const EMPTY_VARIANT: ProductVariantInput = {
  sku: '',
  barcode: '',
  partNumber: '',
  colorNameFa: '',
  colorNameEn: '',
  colorHex: '#1e293b',
  storage: '',
  ram: '',
  simType: '',
  warrantyId: '',
  priceToman: 0,
  originalPriceToman: null,
  costPriceToman: null,
  isPublished: true,
};

interface MatrixRowDraft {
  key: string;
  included: boolean;
  sku: string;
  colorNameFa: string;
  colorNameEn: string;
  colorHex: string;
  storage: string;
  simType: string;
  partNumber: string;
  priceToman: number;
  initialStock: number;
}

export function ProductVariantsSection({
  mode = 'edit',
  productId,
  initialVariants,
  productDefaults,
  draftVariants = [],
  onDraftVariantsChange,
  onVariantsCountChange,
}: ProductVariantsSectionProps) {
  const isCreateMode = mode === 'create' || !productId.trim();
  const { pushToast } = useToast();
  const { navigate } = useRouter();

  const [variants, setVariants] = useState<ProductVariant[]>(initialVariants ?? []);
  const [warranties, setWarranties] = useState<WarrantyItem[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseStockItems, setWarehouseStockItems] = useState<WarehouseStockItem[]>([]);
  const [loading, setLoading] = useState(!isCreateMode && !initialVariants);
  const [error, setError] = useState<string | null>(null);

  // Single Variant Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVariant, setEditingVariant] = useState<ProductVariant | null>(null);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductVariantInput>(EMPTY_VARIANT);
  const [skuManuallyEdited, setSkuManuallyEdited] = useState(false);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [modalStockQty, setModalStockQty] = useState<number>(0);
  const [modalWarehouseId, setModalWarehouseId] = useState<string>('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Inline Quick Stock Editor state (in table row)
  const [inlineStockTargetId, setInlineStockTargetId] = useState<string | null>(null);
  const [inlineStockQtyInput, setInlineStockQtyInput] = useState<string>('0');
  const [inlineStockWarehouseId, setInlineStockWarehouseId] = useState<string>('');
  const [busyStockId, setBusyStockId] = useState<string | null>(null);
  const [busyPublishId, setBusyPublishId] = useState<string | null>(null);

  // Delete dialog state
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    sku: string;
    isDraft: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Visual Bulk Matrix Builder state
  const [matrixOpen, setMatrixOpen] = useState(false);
  const [selectedMatrixColors, setSelectedMatrixColors] = useState<ColorPreset[]>([]);
  const [customColorFa, setCustomColorFa] = useState('');
  const [customColorHex, setCustomColorHex] = useState('#1e293b');
  const [selectedMatrixStorages, setSelectedMatrixStorages] = useState<string[]>(['256GB']);
  const [customStorageInput, setCustomStorageInput] = useState('');
  const [selectedMatrixRegions, setSelectedMatrixRegions] = useState<RegionPreset[]>([]);
  const [matrixBasePrice, setMatrixBasePrice] = useState<number>(0);
  const [matrixDefaultStock, setMatrixDefaultStock] = useState<number>(1);
  const [matrixWarrantyId, setMatrixWarrantyId] = useState<string>('');
  const [matrixWarehouseId, setMatrixWarehouseId] = useState<string>('');
  const [matrixRows, setMatrixRows] = useState<MatrixRowDraft[]>([]);
  const [matrixCreating, setMatrixCreating] = useState(false);
  const [matrixResultMsg, setMatrixResultMsg] = useState<string | null>(null);

  const primaryWarehouseId = useMemo(() => {
    const active = warehouses.find((w) => w.isActive !== false);
    return active?.id || warehouses[0]?.id || '';
  }, [warehouses]);

  const loadAuxMetadata = useCallback(async () => {
    const [warRes, whRes, wsRes] = await Promise.all([
      adminApi.listWarranties().catch(() => ({ warranties: [] as WarrantyItem[] })),
      adminApi.listWarehouses().catch(() => ({ warehouses: [] as Warehouse[] })),
      !isCreateMode && productId
        ? adminApi.listWarehouseStock({ productId }).catch(() => ({ stock: [] as WarehouseStockItem[], total: 0 }))
        : Promise.resolve({ stock: [] as WarehouseStockItem[], total: 0 }),
    ]);
    setWarranties(Array.isArray(warRes.warranties) ? warRes.warranties : []);
    setWarehouses(Array.isArray(whRes.warehouses) ? whRes.warehouses : []);
    setWarehouseStockItems(Array.isArray(wsRes.stock) ? wsRes.stock : []);
  }, [isCreateMode, productId]);

  const loadData = useCallback(async (silent = false) => {
    if (isCreateMode) {
      await loadAuxMetadata();
      return;
    }
    if (!productId) return;
    if (!silent) {
      setLoading(true);
    }
    setError(null);
    try {
      const [varRes, warRes, whRes, wsRes] = await Promise.all([
        adminApi.listProductVariants(productId),
        adminApi.listWarranties().catch(() => ({ warranties: [] as WarrantyItem[] })),
        adminApi.listWarehouses().catch(() => ({ warehouses: [] as Warehouse[] })),
        adminApi.listWarehouseStock({ productId }).catch(() => ({ stock: [] as WarehouseStockItem[], total: 0 })),
      ]);
      setVariants(Array.isArray(varRes.variants) ? varRes.variants : []);
      setWarranties(Array.isArray(warRes.warranties) ? warRes.warranties : []);
      setWarehouses(Array.isArray(whRes.warehouses) ? whRes.warehouses : []);
      setWarehouseStockItems(Array.isArray(wsRes.stock) ? wsRes.stock : []);
    } catch (err) {
      if (!silent) {
        setError(err instanceof ApiError ? err.message : 'خطا در دریافت تنوع‌های کالا.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [isCreateMode, loadAuxMetadata, productId]);

  useEffect(() => {
    if (isCreateMode) {
      setLoading(false);
      void loadAuxMetadata();
      return;
    }
    if (initialVariants) {
      setVariants(initialVariants);
      setLoading(false);
      void loadData(true);
    } else {
      void loadData(false);
    }
  }, [isCreateMode, initialVariants, loadAuxMetadata, loadData]);

  // Notify parent of total variant count
  const activeCount = isCreateMode ? draftVariants.length : variants.length;
  useEffect(() => {
    onVariantsCountChange?.(activeCount);
  }, [activeCount, onVariantsCountChange]);

  const warrantyMap = useMemo(
    () => new Map(warranties.map((w) => [w.id, w.providerName])),
    [warranties]
  );

  const stockByVariantMap = useMemo(() => {
    const map = new Map<string, WarehouseStockItem[]>();
    for (const item of warehouseStockItems) {
      const list = map.get(item.variantId) || [];
      list.push(item);
      map.set(item.variantId, list);
    }
    return map;
  }, [warehouseStockItems]);

  const existingSkus = useMemo(() => {
    const source = isCreateMode ? draftVariants : variants;
    return new Set(source.map((v) => v.sku.toUpperCase()));
  }, [isCreateMode, draftVariants, variants]);

  // Merge product's custom colors with curated mobile color presets
  const mergedColorPresets = useMemo<ColorPreset[]>(() => {
    const list: ColorPreset[] = [];
    const seen = new Set<string>();
    for (const pc of productDefaults?.colors || []) {
      const nameFa = (pc.name || '').trim();
      if (!nameFa || seen.has(nameFa)) continue;
      seen.add(nameFa);
      list.push({
        nameFa,
        nameEn: pc.id || '',
        hex: pc.hex || '#1e293b',
        code: inferColorCode(nameFa, pc.id),
      });
    }
    for (const preset of COLOR_PRESETS) {
      if (seen.has(preset.nameFa)) continue;
      seen.add(preset.nameFa);
      list.push(preset);
    }
    return list;
  }, [productDefaults?.colors]);

  const mergedStoragePresets = useMemo<string[]>(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    for (const opt of productDefaults?.storageOptions || []) {
      const label = (opt.label || '').trim();
      if (!label || seen.has(label)) continue;
      seen.add(label);
      list.push(label);
    }
    for (const st of STORAGE_PRESETS) {
      if (seen.has(st)) continue;
      seen.add(st);
      list.push(st);
    }
    return list;
  }, [productDefaults?.storageOptions]);

  const getDefaultWarehouseForVariant = useCallback(
    (variantId: string) => {
      const rows = stockByVariantMap.get(variantId) || [];
      if (rows.length > 0) {
        const sorted = [...rows].sort((a, b) => b.availableQty - a.availableQty);
        return sorted[0].warehouseId;
      }
      return primaryWarehouseId;
    },
    [primaryWarehouseId, stockByVariantMap]
  );

  const getWarehouseStockRow = useCallback(
    (variantId: string, warehouseId: string): { onHand: number; reserved: number; available: number } => {
      const rows = stockByVariantMap.get(variantId) || [];
      const match = rows.find((r) => r.warehouseId === warehouseId);
      if (match) {
        return {
          onHand: match.quantityOnHand,
          reserved: match.reservedQty,
          available: match.availableQty,
        };
      }
      return { onHand: 0, reserved: 0, available: 0 };
    },
    [stockByVariantMap]
  );

  const computeAutoSku = useCallback(
    (nextForm: Pick<ProductVariantInput, 'storage' | 'colorNameFa' | 'colorNameEn' | 'partNumber'>, excludeSku?: string) => {
      const skuSet = new Set(existingSkus);
      if (excludeSku) skuSet.delete(excludeSku.toUpperCase());
      return buildUniqueSku({
        productId,
        nameEn: productDefaults?.nameEn,
        brand: productDefaults?.brand,
        storage: nextForm.storage,
        colorNameFa: nextForm.colorNameFa,
        colorNameEn: nextForm.colorNameEn,
        partNumber: nextForm.partNumber,
        existingSkus: skuSet,
      });
    },
    [existingSkus, productDefaults?.brand, productDefaults?.nameEn, productId]
  );

  const updateFormWithAutoSku = (patch: Partial<ProductVariantInput>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch };
      if (!editingVariant && !editingDraftId && !skuManuallyEdited) {
        next.sku = computeAutoSku(next);
      }
      return next;
    });
  };

  const openCreateModal = () => {
    const defaultWarranty =
      productDefaults?.warrantyId || warranties.find((w) => w.isActive)?.id || '';
    const defaultStorage = productDefaults?.storageOptions?.[0]?.label || '';
    const defaultColor = productDefaults?.colors?.[0];
    const baseForm: ProductVariantInput = {
      ...EMPTY_VARIANT,
      colorNameFa: defaultColor?.name || '',
      colorNameEn: defaultColor?.id || '',
      colorHex: defaultColor?.hex || '#1e293b',
      storage: defaultStorage,
      warrantyId: defaultWarranty,
      priceToman: productDefaults?.price && productDefaults.price > 0 ? productDefaults.price : 0,
      originalPriceToman:
        productDefaults?.originalPrice && productDefaults.originalPrice > 0
          ? productDefaults.originalPrice
          : null,
    };
    baseForm.sku = computeAutoSku(baseForm);
    setEditingVariant(null);
    setEditingDraftId(null);
    setSkuManuallyEdited(false);
    setShowAdvancedFields(false);
    setForm(baseForm);
    setModalStockQty(1);
    setModalWarehouseId(primaryWarehouseId);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const openDuplicateModal = (source: {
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
  }) => {
    const baseForm: ProductVariantInput = {
      sku: '',
      barcode: '',
      partNumber: source.partNumber || '',
      colorNameFa: source.colorNameFa || '',
      colorNameEn: source.colorNameEn || '',
      colorHex: source.colorHex || '#1e293b',
      storage: source.storage || '',
      ram: source.ram || '',
      simType: source.simType || '',
      warrantyId: source.warrantyId || '',
      priceToman: source.priceToman,
      originalPriceToman: source.originalPriceToman ?? null,
      costPriceToman: source.costPriceToman ?? null,
      isPublished: source.isPublished,
    };
    baseForm.sku = computeAutoSku(baseForm);
    setEditingVariant(null);
    setEditingDraftId(null);
    setSkuManuallyEdited(false);
    setShowAdvancedFields(Boolean(source.costPriceToman || source.ram));
    setForm(baseForm);
    setModalStockQty(1);
    setModalWarehouseId(primaryWarehouseId);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const openEditModal = (v: ProductVariant) => {
    const whId = getDefaultWarehouseForVariant(v.id);
    const whStock = whId ? getWarehouseStockRow(v.id, whId) : { available: v.availableStock, onHand: v.availableStock, reserved: 0 };
    const effectiveAvail = (stockByVariantMap.get(v.id)?.length ?? 0) > 0 ? whStock.available : v.availableStock;

    setEditingVariant(v);
    setEditingDraftId(null);
    setSkuManuallyEdited(true);
    setShowAdvancedFields(Boolean(v.costPriceToman || v.barcode || v.ram || v.colorNameEn));
    setForm({
      sku: v.sku,
      barcode: v.barcode || '',
      partNumber: v.partNumber || '',
      colorNameFa: v.colorNameFa || '',
      colorNameEn: v.colorNameEn || '',
      colorHex: v.colorHex || '#1e293b',
      storage: v.storage || '',
      ram: v.ram || '',
      simType: v.simType || '',
      warrantyId: v.warrantyId || '',
      priceToman: v.priceToman,
      originalPriceToman: v.originalPriceToman ?? null,
      costPriceToman: v.costPriceToman ?? null,
      isPublished: v.isPublished,
    });
    setModalWarehouseId(whId);
    setModalStockQty(effectiveAvail);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const openEditDraftModal = (d: DraftProductVariant) => {
    setEditingVariant(null);
    setEditingDraftId(d.draftId);
    setSkuManuallyEdited(true);
    setShowAdvancedFields(Boolean(d.costPriceToman || d.barcode || d.ram || d.colorNameEn));
    setForm({
      sku: d.sku,
      barcode: d.barcode || '',
      partNumber: d.partNumber || '',
      colorNameFa: d.colorNameFa || '',
      colorNameEn: d.colorNameEn || '',
      colorHex: d.colorHex || '#1e293b',
      storage: d.storage || '',
      ram: d.ram || '',
      simType: d.simType || '',
      warrantyId: d.warrantyId || '',
      priceToman: d.priceToman,
      originalPriceToman: d.originalPriceToman ?? null,
      costPriceToman: d.costPriceToman ?? null,
      isPublished: d.isPublished,
    });
    setModalWarehouseId(d.warehouseId || primaryWarehouseId);
    setModalStockQty(d.initialStock);
    setFormErrors({});
    setServerError(null);
    setModalOpen(true);
  };

  const applyVariantStockAdjustment = async (params: {
    variantId: string;
    sku: string;
    warehouseId: string;
    targetAvailableQty: number;
    noteFa?: string;
  }) => {
    const cleanWh = params.warehouseId.trim() || primaryWarehouseId;
    if (!cleanWh) {
      throw new Error('هیچ انبار فعالی برای ثبت موجودی پیدا نشد. ابتدا در بخش «انبار و موجودی» یک انبار بسازید.');
    }

    const row = getWarehouseStockRow(params.variantId, cleanWh);
    const hasRowsInMap = (stockByVariantMap.get(params.variantId)?.length ?? 0) > 0;
    const currentOnHand = hasRowsInMap ? row.onHand : 0;
    const currentReserved = hasRowsInMap ? row.reserved : 0;
    const targetOnHand = Math.max(currentReserved, Math.max(0, Math.trunc(params.targetAvailableQty)) + currentReserved);
    const delta = targetOnHand - currentOnHand;

    if (delta === 0) return false;

    await adminApi.createStockMovement({
      warehouseId: cleanWh,
      variantId: params.variantId,
      movementType: currentOnHand === 0 && delta > 0 ? 'opening_balance' : 'inventory_adjustment',
      quantityChange: delta,
      noteFa: params.noteFa || `تنظیم موجودی تنوع ${params.sku} از صفحه محصول`,
      idempotencyKey: generateIdempotencyKey(),
    });
    return true;
  };

  const saveSingleVariant = async (addAnotherAfter: boolean) => {
    const cleaned: ProductVariantInput = {
      sku: form.sku.trim().toUpperCase(),
      barcode: form.barcode?.trim() ? form.barcode.trim() : null,
      partNumber: form.partNumber?.trim() ? form.partNumber.trim() : null,
      colorNameFa: form.colorNameFa?.trim() ? form.colorNameFa.trim() : null,
      colorNameEn: form.colorNameEn?.trim() ? form.colorNameEn.trim() : null,
      colorHex: form.colorHex?.trim() ? form.colorHex.trim() : null,
      storage: form.storage?.trim() ? form.storage.trim() : null,
      ram: form.ram?.trim() ? form.ram.trim() : null,
      simType: form.simType?.trim() ? form.simType.trim() : null,
      warrantyId: form.warrantyId?.trim() ? form.warrantyId.trim() : null,
      priceToman: Math.max(0, Math.round(Number(form.priceToman) || 0)),
      originalPriceToman:
        form.originalPriceToman && form.originalPriceToman > 0
          ? Math.round(form.originalPriceToman)
          : null,
      costPriceToman:
        form.costPriceToman !== null && form.costPriceToman !== undefined && form.costPriceToman >= 0
          ? Math.round(form.costPriceToman)
          : null,
      isPublished: Boolean(form.isPublished),
    };

    const validation = validateVariantInput(cleaned);
    if (Object.keys(validation).length > 0) {
      setFormErrors(validation);
      return;
    }

    const desiredStock = Math.max(0, Math.floor(Number(modalStockQty) || 0));

    // Draft Mode (Create Product)
    if (isCreateMode) {
      const duplicateSku = draftVariants.some(
        (d) => d.sku.toUpperCase() === cleaned.sku && d.draftId !== editingDraftId
      );
      if (duplicateSku) {
        setFormErrors({ sku: 'این کد SKU قبلاً در لیست تنوع‌ها ثبت شده است.' });
        return;
      }

      if (editingDraftId) {
        onDraftVariantsChange?.(
          draftVariants.map((d) =>
            d.draftId === editingDraftId
              ? {
                  ...cleaned,
                  draftId: editingDraftId,
                  initialStock: desiredStock,
                  warehouseId: modalWarehouseId || primaryWarehouseId,
                }
              : d
          )
        );
        pushToast({ tone: 'success', title: 'تنوع پیش‌نویس ویرایش شد', description: cleaned.sku });
      } else {
        const newDraft: DraftProductVariant = {
          ...cleaned,
          draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          initialStock: desiredStock,
          warehouseId: modalWarehouseId || primaryWarehouseId,
        };
        onDraftVariantsChange?.([...draftVariants, newDraft]);
        pushToast({ tone: 'success', title: 'تنوع به لیست محصول اضافه شد', description: cleaned.sku });
      }

      if (addAnotherAfter && !editingDraftId) {
        const nextSet = new Set(existingSkus);
        nextSet.add(cleaned.sku);
        const resetForm: ProductVariantInput = {
          ...cleaned,
          colorNameFa: '',
          colorNameEn: '',
          barcode: '',
          sku: buildUniqueSku({
            productId,
            nameEn: productDefaults?.nameEn,
            brand: productDefaults?.brand,
            storage: cleaned.storage,
            partNumber: cleaned.partNumber,
            existingSkus: nextSet,
          }),
        };
        setForm(resetForm);
        setSkuManuallyEdited(false);
        setFormErrors({});
        setServerError(null);
      } else {
        setModalOpen(false);
      }
      return;
    }

    // Edit Mode (Live API)
    setFormErrors({});
    setServerError(null);
    setSaving(true);
    try {
      if (editingVariant) {
        await adminApi.updateVariant(editingVariant.id, cleaned);
        let stockMsg = '';
        const targetWh = modalWarehouseId || getDefaultWarehouseForVariant(editingVariant.id);
        const currentAvail = targetWh
          ? (stockByVariantMap.get(editingVariant.id)?.length ?? 0) > 0
            ? getWarehouseStockRow(editingVariant.id, targetWh).available
            : editingVariant.availableStock
          : editingVariant.availableStock;

        if (desiredStock !== currentAvail) {
          if (!targetWh) {
            await loadData(true);
            const msg = 'تغییرات تنوع ذخیره شد اما برای تغییر موجودی، ابتدا باید یک انبار فعال تعریف شود.';
            setServerError(msg);
            pushToast({
              tone: 'warning',
              title: 'مشخصات تنوع ذخیره شد اما موجودی تغییر نکرد',
              description: msg,
            });
            return;
          }
          try {
            const changed = await applyVariantStockAdjustment({
              variantId: editingVariant.id,
              sku: cleaned.sku,
              warehouseId: targetWh,
              targetAvailableQty: desiredStock,
            });
            if (changed) {
              stockMsg = ` · موجودی: ${toPersianDigits(desiredStock)} عدد`;
            }
          } catch (stockErr) {
            const stockErrMsg =
              stockErr instanceof ApiError
                ? stockErr.message
                : stockErr instanceof Error
                  ? stockErr.message
                  : 'خطا در تغییر موجودی';
            await loadData(true);
            setServerError(
              `مشخصات و قیمت تنوع «${cleaned.sku}» ذخیره شد، اما تغییر موجودی در سرور با خطا مواجه شد: ${stockErrMsg}`
            );
            pushToast({
              tone: 'warning',
              title: 'مشخصات تنوع ذخیره شد اما موجودی تغییر نکرد',
              description: stockErrMsg,
            });
            return;
          }
        }

        pushToast({
          tone: 'success',
          title: 'تغییرات تنوع ذخیره شد',
          description: `${cleaned.sku}${stockMsg}`,
        });
      } else {
        const res = await adminApi.createProductVariant(productId, cleaned);
        let stockMsg = '';
        if (desiredStock > 0) {
          const targetWh = modalWarehouseId || primaryWarehouseId;
          if (targetWh) {
            try {
              await adminApi.createStockMovement({
                warehouseId: targetWh,
                variantId: res.variant.id,
                movementType: 'opening_balance',
                quantityChange: desiredStock,
                noteFa: `موجودی اولیه هنگام ایجاد تنوع ${cleaned.sku}`,
                idempotencyKey: generateIdempotencyKey(),
              });
              stockMsg = ` · موجودی اولیه: ${toPersianDigits(desiredStock)} عدد`;
            } catch (stockErr) {
              const stockErrMsg =
                stockErr instanceof ApiError
                  ? stockErr.message
                  : stockErr instanceof Error
                    ? stockErr.message
                    : 'خطا در ثبت موجودی اولیه';
              setEditingVariant(res.variant);
              setSkuManuallyEdited(true);
              await loadData(true);
              setServerError(
                `تنوع «${res.variant.sku}» با موجودی ۰ ثبت شد، اما ثبت موجودی در سرور با خطا مواجه شد: ${stockErrMsg}`
              );
              pushToast({
                tone: 'warning',
                title: 'تنوع ثبت شد اما موجودی اولیه اعمال نشد',
                description: stockErrMsg,
              });
              return;
            }
          } else {
            pushToast({
              tone: 'warning',
              title: 'تنوع ثبت شد اما انباری برای ثبت موجودی وجود ندارد',
              description: 'ابتدا از بخش «انبار و موجودی» یک انبار تعریف کنید.',
            });
          }
        }
        pushToast({
          tone: 'success',
          title: 'تنوع جدید ایجاد شد',
          description: `${cleaned.sku}${stockMsg}`,
        });
      }

      await loadData();

      if (addAnotherAfter && !editingVariant) {
        const nextSet = new Set(existingSkus);
        nextSet.add(cleaned.sku);
        const resetForm: ProductVariantInput = {
          ...cleaned,
          colorNameFa: '',
          colorNameEn: '',
          barcode: '',
          sku: buildUniqueSku({
            productId,
            nameEn: productDefaults?.nameEn,
            brand: productDefaults?.brand,
            storage: cleaned.storage,
            partNumber: cleaned.partNumber,
            existingSkus: nextSet,
          }),
        };
        setForm(resetForm);
        setSkuManuallyEdited(false);
        setFormErrors({});
        setServerError(null);
      } else {
        setModalOpen(false);
      }
    } catch (err) {
      setServerError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'خطا در ذخیره تنوع کالا.'
      );
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    await saveSingleVariant(false);
  };

  // Inline quick stock handlers
  const handleQuickStepStock = async (
    variant: ProductVariant,
    stepDelta: number
  ) => {
    const whId = getDefaultWarehouseForVariant(variant.id);
    if (!whId) {
      pushToast({
        tone: 'warning',
        title: 'انباری برای تغییر موجودی یافت نشد',
        description: 'ابتدا در صفحه «انبار و موجودی» یک انبار فعال بسازید.',
      });
      return;
    }
    const row = getWarehouseStockRow(variant.id, whId);
    const hasRows = (stockByVariantMap.get(variant.id)?.length ?? 0) > 0;
    const currentAvail = hasRows ? row.available : variant.availableStock;
    const nextTarget = Math.max(0, currentAvail + stepDelta);
    if (nextTarget === currentAvail) return;

    setBusyStockId(variant.id);
    try {
      await applyVariantStockAdjustment({
        variantId: variant.id,
        sku: variant.sku,
        warehouseId: whId,
        targetAvailableQty: nextTarget,
      });
      pushToast({
        tone: 'success',
        title: `موجودی ${variant.sku} به‌روزرسانی شد`,
        description: `موجودی فعلی: ${toPersianDigits(nextTarget)} عدد`,
      });
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در تغییر موجودی',
        description: err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setBusyStockId(null);
    }
  };

  const openInlineStockEditor = (variant: ProductVariant) => {
    const whId = getDefaultWarehouseForVariant(variant.id);
    const row = whId ? getWarehouseStockRow(variant.id, whId) : { available: variant.availableStock, onHand: variant.availableStock, reserved: 0 };
    const hasRows = (stockByVariantMap.get(variant.id)?.length ?? 0) > 0;
    const currentAvail = hasRows ? row.available : variant.availableStock;
    setInlineStockTargetId(variant.id);
    setInlineStockWarehouseId(whId);
    setInlineStockQtyInput(String(currentAvail));
  };

  const submitInlineStockEditor = async (variant: ProductVariant) => {
    const targetAvail = Math.max(0, Math.floor(Number(toEnglishDigits(inlineStockQtyInput)) || 0));
    const whId = inlineStockWarehouseId || getDefaultWarehouseForVariant(variant.id);
    if (!whId) {
      pushToast({
        tone: 'warning',
        title: 'انباری برای تغییر موجودی یافت نشد',
        description: 'ابتدا از منوی «انبار و موجودی» یک انبار تعریف کنید.',
      });
      return;
    }

    setBusyStockId(variant.id);
    try {
      const changed = await applyVariantStockAdjustment({
        variantId: variant.id,
        sku: variant.sku,
        warehouseId: whId,
        targetAvailableQty: targetAvail,
      });
      setInlineStockTargetId(null);
      if (changed) {
        pushToast({
          tone: 'success',
          title: `موجودی ${variant.sku} ثبت شد`,
          description: `موجودی قابل فروش: ${toPersianDigits(targetAvail)} عدد`,
        });
        await loadData();
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در تغییر موجودی تنوع',
        description: err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setBusyStockId(null);
    }
  };

  const handleTogglePublished = async (v: ProductVariant) => {
    setBusyPublishId(v.id);
    try {
      await adminApi.updateVariant(v.id, { isPublished: !v.isPublished });
      pushToast({
        tone: 'success',
        title: !v.isPublished ? `تنوع ${v.sku} منتشر شد` : `تنوع ${v.sku} به پیش‌نویس تغییر یافت`,
      });
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در تغییر وضعیت انتشار',
        description: err instanceof ApiError ? err.message : 'لطفاً دوباره تلاش کنید.',
      });
    } finally {
      setBusyPublishId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.isDraft) {
      onDraftVariantsChange?.(draftVariants.filter((d) => d.draftId !== deleteTarget.id));
      pushToast({ tone: 'success', title: 'تنوع از لیست حذف شد', description: deleteTarget.sku });
      setDeleteTarget(null);
      return;
    }

    setDeleting(true);
    try {
      await adminApi.deleteVariant(deleteTarget.id);
      pushToast({
        tone: 'success',
        title: 'تنوع کالا حذف شد',
        description: deleteTarget.sku,
      });
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'خطا در حذف تنوع کالا',
        description: err instanceof ApiError ? err.message : 'امکان حذف این تنوع وجود ندارد.',
      });
    } finally {
      setDeleting(false);
    }
  };

  // Visual Matrix Builder helpers
  const rebuildMatrixRows = useCallback(
    (
      colors: ColorPreset[],
      storages: string[],
      regions: RegionPreset[],
      basePrice: number,
      defaultStock: number
    ) => {
      const effectiveColors =
        colors.length > 0 ? colors : [{ nameFa: '', nameEn: '', hex: '#1e293b', code: '' }];
      const effectiveStorages = storages.length > 0 ? storages : [''];
      const effectiveRegions =
        regions.length > 0
          ? regions
          : [{ id: 'none', label: '', simType: '', partNumber: '', code: '' }];

      const usedSkus = new Set(existingSkus);
      const nextRows: MatrixRowDraft[] = [];

      for (const c of effectiveColors) {
        for (const st of effectiveStorages) {
          for (const reg of effectiveRegions) {
            const sku = buildUniqueSku({
              productId,
              nameEn: productDefaults?.nameEn,
              brand: productDefaults?.brand,
              storage: st,
              colorNameFa: c.nameFa,
              colorNameEn: c.nameEn,
              partNumber: reg.partNumber,
              existingSkus: usedSkus,
            });
            usedSkus.add(sku);
            nextRows.push({
              key: `${c.nameFa}-${st}-${reg.id}-${sku}`,
              included: true,
              sku,
              colorNameFa: c.nameFa,
              colorNameEn: c.nameEn,
              colorHex: c.hex,
              storage: st,
              simType: reg.simType,
              partNumber: reg.partNumber,
              priceToman: basePrice,
              initialStock: defaultStock,
            });
          }
        }
      }
      setMatrixRows(nextRows);
    },
    [existingSkus, productDefaults?.brand, productDefaults?.nameEn, productId]
  );

  const openMatrixModal = () => {
    const initColors: ColorPreset[] =
      (productDefaults?.colors || []).filter((c) => c.name?.trim()).length > 0
        ? (productDefaults?.colors || [])
            .filter((c) => c.name?.trim())
            .map((c) => ({
              nameFa: c.name.trim(),
              nameEn: c.id || '',
              hex: c.hex || '#1e293b',
              code: inferColorCode(c.name, c.id),
            }))
        : [COLOR_PRESETS[0], COLOR_PRESETS[1]];

    const initStorages =
      (productDefaults?.storageOptions || []).filter((s) => s.label?.trim()).length > 0
        ? (productDefaults?.storageOptions || []).map((s) => s.label.trim()).filter(Boolean)
        : ['256GB'];

    const initPrice =
      productDefaults?.price && productDefaults.price > 0 ? productDefaults.price : 0;
    const initWarranty =
      productDefaults?.warrantyId || warranties.find((w) => w.isActive)?.id || '';

    setSelectedMatrixColors(initColors);
    setSelectedMatrixStorages(initStorages);
    setSelectedMatrixRegions([]);
    setMatrixBasePrice(initPrice);
    setMatrixDefaultStock(1);
    setMatrixWarrantyId(initWarranty);
    setMatrixWarehouseId(primaryWarehouseId);
    setMatrixResultMsg(null);
    rebuildMatrixRows(initColors, initStorages, [], initPrice, 1);
    setMatrixOpen(true);
  };

  const toggleMatrixColor = (preset: ColorPreset) => {
    const exists = selectedMatrixColors.some((c) => c.nameFa === preset.nameFa);
    const next = exists
      ? selectedMatrixColors.filter((c) => c.nameFa !== preset.nameFa)
      : [...selectedMatrixColors, preset];
    setSelectedMatrixColors(next);
    rebuildMatrixRows(next, selectedMatrixStorages, selectedMatrixRegions, matrixBasePrice, matrixDefaultStock);
  };

  const addCustomMatrixColor = () => {
    const clean = customColorFa.trim();
    if (!clean) return;
    if (selectedMatrixColors.some((c) => c.nameFa === clean)) {
      setCustomColorFa('');
      return;
    }
    const next = [
      ...selectedMatrixColors,
      {
        nameFa: clean,
        nameEn: '',
        hex: customColorHex || '#1e293b',
        code: inferColorCode(clean, ''),
      },
    ];
    setSelectedMatrixColors(next);
    setCustomColorFa('');
    rebuildMatrixRows(next, selectedMatrixStorages, selectedMatrixRegions, matrixBasePrice, matrixDefaultStock);
  };

  const toggleMatrixStorage = (st: string) => {
    const exists = selectedMatrixStorages.includes(st);
    const next = exists
      ? selectedMatrixStorages.filter((s) => s !== st)
      : [...selectedMatrixStorages, st];
    setSelectedMatrixStorages(next);
    rebuildMatrixRows(selectedMatrixColors, next, selectedMatrixRegions, matrixBasePrice, matrixDefaultStock);
  };

  const addCustomMatrixStorage = () => {
    const clean = customStorageInput.trim();
    if (!clean) return;
    if (selectedMatrixStorages.includes(clean)) {
      setCustomStorageInput('');
      return;
    }
    const next = [...selectedMatrixStorages, clean];
    setSelectedMatrixStorages(next);
    setCustomStorageInput('');
    rebuildMatrixRows(selectedMatrixColors, next, selectedMatrixRegions, matrixBasePrice, matrixDefaultStock);
  };

  const toggleMatrixRegion = (reg: RegionPreset) => {
    const exists = selectedMatrixRegions.some((r) => r.id === reg.id);
    const next = exists
      ? selectedMatrixRegions.filter((r) => r.id !== reg.id)
      : [...selectedMatrixRegions, reg];
    setSelectedMatrixRegions(next);
    rebuildMatrixRows(selectedMatrixColors, selectedMatrixStorages, next, matrixBasePrice, matrixDefaultStock);
  };

  const includedMatrixRows = useMemo(
    () => matrixRows.filter((r) => r.included),
    [matrixRows]
  );

  const handleGenerateMatrix = async () => {
    if (includedMatrixRows.length === 0) {
      setMatrixResultMsg('حداقل یک ردیف تنوع را برای ساخت انتخاب کنید.');
      return;
    }
    const invalidPriceRow = includedMatrixRows.find((r) => !Number.isFinite(r.priceToman) || r.priceToman <= 0);
    if (invalidPriceRow) {
      setMatrixResultMsg(`قیمت فروش برای تنوع ${invalidPriceRow.sku} باید بزرگ‌تر از صفر باشد.`);
      return;
    }
    const invalidSkuRow = includedMatrixRows.find((r) => !r.sku.trim() || r.sku.trim().length < 2);
    if (invalidSkuRow) {
      setMatrixResultMsg('کد SKU تمام ردیف‌های انتخاب‌شده باید حداقل ۲ کاراکتر باشد.');
      return;
    }

    if (isCreateMode) {
      const seen = new Set(existingSkus);
      const additions: DraftProductVariant[] = [];
      for (const row of includedMatrixRows) {
        const cleanSku = row.sku.trim().toUpperCase();
        if (seen.has(cleanSku)) continue;
        seen.add(cleanSku);
        additions.push({
          draftId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sku: cleanSku,
          colorNameFa: row.colorNameFa || null,
          colorNameEn: row.colorNameEn || null,
          colorHex: row.colorHex || null,
          storage: row.storage || null,
          simType: row.simType || null,
          partNumber: row.partNumber || null,
          warrantyId: matrixWarrantyId || null,
          priceToman: Math.round(row.priceToman),
          isPublished: true,
          initialStock: Math.max(0, Math.floor(row.initialStock || 0)),
          warehouseId: matrixWarehouseId || primaryWarehouseId,
        });
      }
      onDraftVariantsChange?.([...draftVariants, ...additions]);
      pushToast({
        tone: 'success',
        title: `${toPersianDigits(additions.length)} تنوع به لیست اضافه شد`,
      });
      setMatrixOpen(false);
      return;
    }

    setMatrixCreating(true);
    setMatrixResultMsg(null);
    let created = 0;
    const errs: string[] = [];
    const targetWh = matrixWarehouseId || primaryWarehouseId;

    for (const row of includedMatrixRows) {
      const cleanSku = row.sku.trim().toUpperCase();
      try {
        const res = await adminApi.createProductVariant(productId, {
          sku: cleanSku,
          colorNameFa: row.colorNameFa || null,
          colorNameEn: row.colorNameEn || null,
          colorHex: row.colorHex || null,
          storage: row.storage || null,
          simType: row.simType || null,
          partNumber: row.partNumber || null,
          warrantyId: matrixWarrantyId || null,
          priceToman: Math.round(row.priceToman),
          isPublished: true,
        });
        created += 1;
        if (row.initialStock > 0 && targetWh) {
          try {
            await adminApi.createStockMovement({
              warehouseId: targetWh,
              variantId: res.variant.id,
              movementType: 'opening_balance',
              quantityChange: Math.floor(row.initialStock),
              noteFa: `موجودی اولیه هنگام ساخت گروهی تنوع ${cleanSku}`,
              idempotencyKey: generateIdempotencyKey(),
            });
          } catch (stockErr) {
            errs.push(
              `${cleanSku}: تنوع با موجودی ۰ ساخته شد اما ثبت موجودی خطا داد (${
                stockErr instanceof ApiError ? stockErr.message : 'خطای سرور'
              })`
            );
          }
        }
      } catch (err) {
        errs.push(`${cleanSku}: ${err instanceof ApiError ? err.message : 'خطا'}`);
      }
    }

    setMatrixCreating(false);
    if (created > 0) {
      pushToast({
        tone: 'success',
        title: `${toPersianDigits(created)} تنوع با موفقیت ایجاد شد`,
      });
      await loadData();
    }
    if (errs.length > 0) {
      setMatrixResultMsg(`موارد ناموفق (${toPersianDigits(errs.length)}): ${errs.slice(0, 3).join(' | ')}`);
    } else {
      setMatrixOpen(false);
    }
  };

  // Summary metrics
  const summaryStats = useMemo(() => {
    const list = isCreateMode
      ? draftVariants.map((d) => ({ price: d.priceToman, stock: d.initialStock }))
      : variants.map((v) => ({ price: v.priceToman, stock: v.availableStock }));
    const totalStock = list.reduce((sum, x) => sum + x.stock, 0);
    const prices = list.map((x) => x.price).filter((p) => p > 0);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    return { count: list.length, totalStock, minPrice, maxPrice };
  }, [draftVariants, isCreateMode, variants]);

  const liveMargin = calculateProfitMargin(form.priceToman, form.costPriceToman);

  return (
    <Card padding="lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-black/[0.06]">
        <div>
          <h2 className="text-sm font-semibold text-[#111315]">
            تنوع‌ها، قیمت‌گذاری و موجودی هر تنوع
          </h2>
          <p className="mt-0.5 text-xs text-[#52565e]">
            هر رنگ، ظرفیت یا ریجن را با قیمت و موجودی مستقل تعریف کنید و موجودی هر تنوع را مستقیماً از همین جدول تغییر دهید
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isCreateMode && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadData()}
              icon={<RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
            >
              به‌روزرسانی
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={openMatrixModal}
            icon={<Grid3X3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            ساخت گروهی (رنگ × حافظه)
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
          >
            افزودن تنوع جدید
          </Button>
        </div>
      </div>

      {/* Create mode info banner */}
      {isCreateMode && (
        <div className="mb-4 p-3 rounded-xl bg-[#eef3fc] border border-[#c7d7f8] flex flex-wrap items-center justify-between gap-2 text-xs text-[#0f49bd]">
          <span>
            تنوع‌هایی که در اینجا اضافه می‌کنید، بلافاصله پس از زدن دکمه «ثبت و انتشار محصول» به‌صورت خودکار با قیمت و موجودی اولیه در سیستم ثبت می‌شوند.
          </span>
          {draftVariants.length > 0 && (
            <span className="font-semibold tabular-nums-fa">
              {toPersianDigits(draftVariants.length)} تنوع آماده ثبت
            </span>
          )}
        </div>
      )}

      {/* Missing warehouse warning */}
      {!loading && warehouses.length === 0 && (
        <div className="mb-4 p-3 rounded-xl bg-[#fef3c7]/60 border border-[#f59e0b]/30 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400e]">
          <div className="flex items-center gap-2">
            <WarehouseIcon className="h-4 w-4 shrink-0" strokeWidth={1.5} aria-hidden="true" />
            <span>
              برای ثبت یا تغییر موجودی تنوع‌ها، حداقل یک انبار فعال لازم است.
            </span>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate('/inventory?tab=warehouses')}
          >
            تعریف انبار در بخش انبارداری
          </Button>
        </div>
      )}

      {/* Summary Strip */}
      {!loading && !error && summaryStats.count > 0 && (
        <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="px-3.5 py-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06] flex items-center justify-between">
            <span className="text-xs text-[#52565e]">تعداد تنوع‌ها</span>
            <span className="text-sm font-semibold text-[#111315] tabular-nums-fa">
              {toPersianDigits(summaryStats.count)} تنوع
            </span>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06] flex items-center justify-between">
            <span className="text-xs text-[#52565e]">مجموع موجودی همه تنوع‌ها</span>
            <span
              className={`text-sm font-semibold tabular-nums-fa ${
                summaryStats.totalStock > 0 ? 'text-[#166534]' : 'text-[#b42318]'
              }`}
            >
              {toPersianDigits(summaryStats.totalStock)} عدد
            </span>
          </div>
          <div className="px-3.5 py-2.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06] flex items-center justify-between">
            <span className="text-xs text-[#52565e]">بازه قیمت تنوع‌ها</span>
            <span className="text-xs font-semibold text-[#0f49bd] tabular-nums-fa">
              {summaryStats.minPrice === summaryStats.maxPrice
                ? formatToman(summaryStats.minPrice)
                : `${formatToman(summaryStats.minPrice, false)} تا ${formatToman(summaryStats.maxPrice)}`}
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadData()} />
      ) : isCreateMode ? (
        draftVariants.length === 0 ? (
          <EmptyState
            title="هنوز تنوعی اضافه نکرده‌اید"
            description="می‌توانید همین حالا رنگ‌ها، ظرفیت‌ها، قیمت و موجودی اولیه هر تنوع را خیلی سریع با کلیک اضافه کنید."
            icon={<Layers className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
            action={
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={openMatrixModal}
                  icon={<Grid3X3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  ساخت گروهی سریع
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={openCreateModal}
                  icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  افزودن اولین تنوع
                </Button>
              </div>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                  <th className="py-3 px-3">رنگ و مشخصات</th>
                  <th className="py-3 px-3">کد SKU</th>
                  <th className="py-3 px-3">گارانتی</th>
                  <th className="py-3 px-3">قیمت فروش</th>
                  <th className="py-3 px-3">موجودی اولیه</th>
                  <th className="py-3 px-3">وضعیت</th>
                  <th className="py-3 px-3 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-xs">
                {draftVariants.map((d) => {
                  const wName = d.warrantyId ? warrantyMap.get(d.warrantyId) : null;
                  return (
                    <tr key={d.draftId} className="hover:bg-[#f7f8fa] transition-colors duration-150">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          {d.colorHex && (
                            <span
                              className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: d.colorHex }}
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-medium text-[#111315]">
                            {d.colorNameFa || d.colorNameEn || 'بدون رنگ'}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#52565e] mt-0.5">
                          {[d.storage, d.ram, d.simType, d.partNumber].filter(Boolean).join(' · ') || '—'}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono font-medium text-[#0f49bd]" dir="ltr">
                          {d.sku}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-[#52565e] max-w-[160px]">
                        <span className="line-clamp-2">{wName || '—'}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                        <p className="font-semibold text-[#111315]">{formatToman(d.priceToman)}</p>
                        <p className="text-[10px] text-[#7c818c]">{formatTomanWords(d.priceToman)}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                        <div className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white p-0.5">
                          <button
                            type="button"
                            aria-label="کاهش موجودی"
                            disabled={d.initialStock <= 0}
                            onClick={() =>
                              onDraftVariantsChange?.(
                                draftVariants.map((item) =>
                                  item.draftId === d.draftId
                                    ? { ...item, initialStock: Math.max(0, item.initialStock - 1) }
                                    : item
                                )
                              )
                            }
                            className="h-6 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-[#f1f2f4] disabled:opacity-35"
                          >
                            <Minus className="h-3 w-3" strokeWidth={1.75} />
                          </button>
                          <input
                            type="number"
                            min={0}
                            dir="ltr"
                            aria-label={`موجودی اولیه ${d.sku}`}
                            value={d.initialStock}
                            onChange={(e) => {
                              const next = Math.max(0, Math.floor(Number(toEnglishDigits(e.target.value)) || 0));
                              onDraftVariantsChange?.(
                                draftVariants.map((item) =>
                                  item.draftId === d.draftId ? { ...item, initialStock: next } : item
                                )
                              );
                            }}
                            className="w-12 h-6 text-center text-xs font-semibold text-[#111315] focus:outline-none"
                          />
                          <button
                            type="button"
                            aria-label="افزایش موجودی"
                            onClick={() =>
                              onDraftVariantsChange?.(
                                draftVariants.map((item) =>
                                  item.draftId === d.draftId
                                    ? { ...item, initialStock: item.initialStock + 1 }
                                    : item
                                )
                              )
                            }
                            className="h-6 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-[#f1f2f4]"
                          >
                            <Plus className="h-3 w-3" strokeWidth={1.75} />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onDraftVariantsChange?.(
                              draftVariants.map((item) =>
                                item.draftId === d.draftId
                                  ? { ...item, isPublished: !item.isPublished }
                                  : item
                              )
                            )
                          }
                          title="برای تغییر وضعیت انتشار کلیک کنید"
                        >
                          {d.isPublished ? (
                            <StatusTag tone="success">منتشرشده</StatusTag>
                          ) : (
                            <StatusTag tone="neutral">پیش‌نویس</StatusTag>
                          )}
                        </button>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-left">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditDraftModal(d)}
                            icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                          >
                            ویرایش
                          </Button>
                          <button
                            type="button"
                            onClick={() => openDuplicateModal(d)}
                            title="کپی از این تنوع"
                            aria-label={`کپی تنوع ${d.sku}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#f1f2f4] hover:text-[#111315] transition-colors duration-150"
                          >
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({ id: d.draftId, sku: d.sku, isDraft: true })
                            }
                            aria-label={`حذف تنوع ${d.sku}`}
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
        )
      ) : variants.length === 0 ? (
        <EmptyState
          title="هنوز تنوع کالایی ثبت نشده است"
          description="برای فروش بر اساس رنگ، ظرفیت، پارت‌نامبر و کنترل موجودی دقیق هر مدل، اولین تنوع را اضافه کنید."
          icon={<Layers className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />}
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={openMatrixModal}
                icon={<Grid3X3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ساخت گروهی سریع
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={openCreateModal}
                icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
              >
                ثبت اولین تنوع
              </Button>
            </div>
          }
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-black/[0.08] text-xs font-medium text-[#52565e]">
                <th className="py-3 px-3">تنوع و کد SKU</th>
                <th className="py-3 px-3">گارانتی</th>
                <th className="py-3 px-3">قیمت فروش / سود</th>
                <th className="py-3 px-3">موجودی قابل فروش</th>
                <th className="py-3 px-3">وضعیت</th>
                <th className="py-3 px-3 text-left">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] text-xs">
              {variants.map((v) => {
                const margin = calculateProfitMargin(v.priceToman, v.costPriceToman);
                const wName = v.warrantyName || (v.warrantyId ? warrantyMap.get(v.warrantyId) : null);
                const whRows = stockByVariantMap.get(v.id) || [];
                const isEditingInlineStock = inlineStockTargetId === v.id;
                const isStockBusy = busyStockId === v.id;

                return (
                  <tr key={v.id} className="hover:bg-[#f7f8fa] transition-colors duration-150 align-middle">
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        {v.colorHex && (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: v.colorHex }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="font-medium text-[#111315]">
                          {v.colorNameFa || v.colorNameEn || 'بدون رنگ'}
                        </span>
                        {(v.storage || v.simType) && (
                          <span className="text-[11px] text-[#52565e]">
                            · {[v.storage, v.ram, v.simType].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-[#0f49bd] mt-1" dir="ltr">
                        {v.sku}
                        {v.partNumber ? ` · P/N: ${v.partNumber}` : ''}
                      </p>
                    </td>

                    <td className="py-3 px-3 text-[#52565e] max-w-[160px]">
                      <span className="line-clamp-2">{wName || '—'}</span>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                      <p className="font-semibold text-[#111315]">{formatToman(v.priceToman)}</p>
                      <p className="text-[10px] text-[#7c818c]">{formatTomanWords(v.priceToman)}</p>
                      {margin ? (
                        <p
                          className={`text-[11px] font-medium mt-0.5 ${
                            margin.profitToman >= 0 ? 'text-[#166534]' : 'text-[#b42318]'
                          }`}
                        >
                          سود: {formatPersianNumber(margin.profitToman)} ت ({toPersianDigits(margin.marginPercent)}٪)
                        </p>
                      ) : v.originalPriceToman && v.originalPriceToman > v.priceToman ? (
                        <p className="text-[11px] text-[#7c818c] line-through">
                          {formatToman(v.originalPriceToman, false)}
                        </p>
                      ) : null}
                    </td>

                    {/* Direct Inline Stock Control */}
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums-fa">
                      {isEditingInlineStock ? (
                        <div className="p-2 rounded-xl bg-white border border-[#0f49bd]/40 shadow-sm space-y-2 min-w-[200px]">
                          {warehouses.length > 1 && (
                            <select
                              aria-label="انتخاب انبار"
                              value={inlineStockWarehouseId}
                              onChange={(e) => {
                                const nextWh = e.target.value;
                                setInlineStockWarehouseId(nextWh);
                                const r = getWarehouseStockRow(v.id, nextWh);
                                setInlineStockQtyInput(String(r.available));
                              }}
                              className="w-full h-7 px-2 rounded border border-black/[0.14] bg-[#f6f6f7] text-[11px] text-[#111315]"
                            >
                              {warehouses.map((wh) => (
                                <option key={wh.id} value={wh.id}>
                                  {wh.nameFa} ({toPersianDigits(getWarehouseStockRow(v.id, wh.id).available)})
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              dir="ltr"
                              autoFocus
                              aria-label={`موجودی جدید ${v.sku}`}
                              value={inlineStockQtyInput}
                              onChange={(e) => setInlineStockQtyInput(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void submitInlineStockEditor(v);
                                } else if (e.key === 'Escape') {
                                  setInlineStockTargetId(null);
                                }
                              }}
                              className="w-20 h-7 px-2 rounded border border-black/[0.18] bg-white text-xs font-semibold text-[#111315] text-center focus:outline-none focus:border-[#0f49bd]"
                            />
                            <button
                              type="button"
                              disabled={isStockBusy}
                              onClick={() => void submitInlineStockEditor(v)}
                              aria-label="ثبت موجودی"
                              className="h-7 px-2 rounded bg-[#0f49bd] text-white text-[11px] font-medium hover:bg-[#0b3a99] disabled:opacity-50 inline-flex items-center gap-1"
                            >
                              <Check className="h-3 w-3" strokeWidth={2} />
                              ثبت
                            </button>
                            <button
                              type="button"
                              disabled={isStockBusy}
                              onClick={() => setInlineStockTargetId(null)}
                              aria-label="انصراف"
                              className="h-7 w-7 rounded border border-black/[0.12] text-[#52565e] hover:bg-[#f1f2f4] inline-flex items-center justify-center"
                            >
                              <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-black/[0.1] bg-white p-0.5">
                            <button
                              type="button"
                              disabled={isStockBusy || v.availableStock <= 0 || warehouses.length === 0}
                              onClick={() => void handleQuickStepStock(v, -1)}
                              title="کاهش ۱ عدد"
                              aria-label={`کاهش موجودی ${v.sku}`}
                              className="h-6 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-[#f1f2f4] disabled:opacity-35"
                            >
                              <Minus className="h-3 w-3" strokeWidth={1.75} />
                            </button>

                            <button
                              type="button"
                              disabled={isStockBusy || warehouses.length === 0}
                              onClick={() => openInlineStockEditor(v)}
                              title="کلیک کنید تا عدد موجودی را مستقیماً تغییر دهید"
                              className={`h-6 px-2 rounded text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                                v.availableStock === 0
                                  ? 'text-[#b42318] hover:bg-[#fef3f2]'
                                  : v.availableStock <= 3
                                    ? 'text-[#9a4a06] hover:bg-[#fef3c7]/50'
                                    : 'text-[#166534] hover:bg-[#eef3fc]'
                              } disabled:opacity-60`}
                            >
                              <Boxes className="h-3 w-3 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                              <span>
                                {isStockBusy
                                  ? '...'
                                  : v.availableStock > 0
                                    ? `${toPersianDigits(v.availableStock)} عدد`
                                    : 'ناموجود'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={isStockBusy || warehouses.length === 0}
                              onClick={() => void handleQuickStepStock(v, 1)}
                              title="افزایش ۱ عدد"
                              aria-label={`افزایش موجودی ${v.sku}`}
                              className="h-6 w-6 inline-flex items-center justify-center rounded text-[#52565e] hover:bg-[#f1f2f4] disabled:opacity-35"
                            >
                              <Plus className="h-3 w-3" strokeWidth={1.75} />
                            </button>
                          </div>

                          {whRows.length > 1 && (
                            <p className="text-[10px] text-[#7c818c]">
                              {whRows
                                .map((r) => `${r.warehouseNameFa}: ${toPersianDigits(r.availableQty)}`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyPublishId === v.id}
                        onClick={() => void handleTogglePublished(v)}
                        title="برای تغییر وضعیت انتشار کلیک کنید"
                        className="disabled:opacity-50"
                      >
                        {v.isPublished ? (
                          <StatusTag tone="success">منتشرشده</StatusTag>
                        ) : (
                          <StatusTag tone="neutral">پیش‌نویس</StatusTag>
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-3 whitespace-nowrap text-left">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => openEditModal(v)}
                          aria-label={`ویرایش تنوع ${v.sku}`}
                          icon={<Edit3 className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                        >
                          ویرایش
                        </Button>
                        <button
                          type="button"
                          onClick={() => openDuplicateModal(v)}
                          title="کپی از این تنوع برای ساخت تنوع مشابه"
                          aria-label={`کپی تنوع ${v.sku}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#52565e] hover:bg-[#f1f2f4] hover:text-[#111315] transition-colors duration-150"
                        >
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({ id: v.id, sku: v.sku, isDraft: false })
                          }
                          aria-label={`حذف تنوع ${v.sku}`}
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

      {/* Easy Add / Edit Single Variant Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingVariant
            ? `ویرایش تنوع ${editingVariant.sku}`
            : editingDraftId
              ? 'ویرایش تنوع پیش‌نویس'
              : 'افزودن تنوع جدید کالا'
        }
        subtitle="رنگ، ظرفیت، قیمت و موجودی تنوع را با انتخاب سریع یا تایپ دستی ثبت کنید"
        maxWidthClass="max-w-2xl"
        footer={
          <div className="w-full flex flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              انصراف
            </Button>
            <div className="flex flex-wrap items-center gap-2">
              {!editingVariant && !editingDraftId && (
                <Button
                  type="button"
                  variant="secondary"
                  loading={saving}
                  onClick={() => void saveSingleVariant(true)}
                  icon={<Plus className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />}
                >
                  ثبت و افزودن تنوع بعدی
                </Button>
              )}
              <Button type="submit" form="variant-form" variant="primary" loading={saving}>
                {editingVariant || editingDraftId ? 'ذخیره تغییرات تنوع' : 'ثبت تنوع'}
              </Button>
            </div>
          </div>
        }
      >
        <form id="variant-form" onSubmit={handleSave} className="space-y-5">
          {serverError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]"
            >
              {serverError}
            </div>
          )}

          {/* Step 1: Quick Color Picker */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label htmlFor="var-color-fa" className="text-xs font-semibold text-[#111315]">
                ۱. رنگ تنوع
              </label>
              <span className="text-[11px] text-[#7c818c]">کلیک کنید یا نام دلخواه بنویسید</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {mergedColorPresets.map((preset) => {
                const selected = form.colorNameFa === preset.nameFa;
                return (
                  <button
                    key={preset.nameFa}
                    type="button"
                    onClick={() =>
                      updateFormWithAutoSku({
                        colorNameFa: preset.nameFa,
                        colorNameEn: preset.nameEn || form.colorNameEn,
                        colorHex: preset.hex,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors duration-150 ${
                      selected
                        ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                        : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{preset.nameFa}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="انتخابگر رنگ تنوع"
                value={form.colorHex || '#1e293b'}
                onChange={(e) => setForm((p) => ({ ...p, colorHex: e.target.value }))}
                className="h-9 w-10 rounded-lg border border-black/[0.14] p-0.5 cursor-pointer bg-white shrink-0"
              />
              <input
                id="var-color-fa"
                type="text"
                value={form.colorNameFa || ''}
                onChange={(e) => updateFormWithAutoSku({ colorNameFa: e.target.value })}
                placeholder="نام فارسی رنگ (مثال: تیتانیوم صحرایی)"
                className="flex-1 h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>
          </div>

          {/* Step 2: Storage & Region/SIM */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-black/[0.06]">
            <div className="space-y-2">
              <label htmlFor="var-storage" className="block text-xs font-semibold text-[#111315]">
                ۲. حافظه داخلی / نسخه
              </label>
              <div className="flex flex-wrap gap-1.5">
                {mergedStoragePresets.map((st) => {
                  const selected = form.storage === st;
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => updateFormWithAutoSku({ storage: st })}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors duration-150 ${
                        selected
                          ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                          : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
              </div>
              <input
                id="var-storage"
                type="text"
                value={form.storage || ''}
                onChange={(e) => updateFormWithAutoSku({ storage: e.target.value })}
                placeholder="مثلاً 256GB یا ۲۵۶ گیگابایت"
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="var-sim" className="block text-xs font-semibold text-[#111315]">
                ۳. ریجن / نوع سیم‌کارت (اختیاری)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {REGION_PRESETS.map((reg) => {
                  const selected =
                    form.partNumber === reg.partNumber && form.simType === reg.simType;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() =>
                        updateFormWithAutoSku({
                          simType: reg.simType,
                          partNumber: reg.partNumber,
                        })
                      }
                      className={`h-7 px-2.5 rounded-lg border text-[11px] font-medium transition-colors duration-150 ${
                        selected
                          ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                          : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  id="var-sim"
                  type="text"
                  value={form.simType || ''}
                  onChange={(e) => setForm((p) => ({ ...p, simType: e.target.value }))}
                  placeholder="نوع سیم‌کارت"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
                <input
                  id="var-part"
                  type="text"
                  dir="ltr"
                  value={form.partNumber || ''}
                  onChange={(e) => updateFormWithAutoSku({ partNumber: e.target.value })}
                  placeholder="ZA/A, LL/A"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
              </div>
            </div>
          </div>

          {/* Step 3: Pricing, Stock & Warranty */}
          <div className="pt-3 border-t border-black/[0.06] space-y-4">
            <h3 className="text-xs font-semibold text-[#111315]">۴. قیمت‌گذاری، موجودی انبار و گارانتی</h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="var-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                  قیمت فروش (تومان) *
                </label>
                <PriceInput
                  id="var-price"
                  value={form.priceToman}
                  onChange={(val) => setForm((p) => ({ ...p, priceToman: val ?? 0 }))}
                  placeholder="مثلاً ۶۵٬۰۰۰٬۰۰۰"
                />
                {formErrors.priceToman && (
                  <p className="mt-1 text-xs text-[#b42318]">{formErrors.priceToman}</p>
                )}
              </div>

              <div>
                <label htmlFor="var-orig-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                  قیمت قبل از تخفیف (تومان)
                </label>
                <PriceInput
                  id="var-orig-price"
                  nullable
                  value={form.originalPriceToman ?? null}
                  onChange={(val) => setForm((p) => ({ ...p, originalPriceToman: val }))}
                  placeholder="اختیاری"
                />
                {formErrors.originalPriceToman && (
                  <p className="mt-1 text-xs text-[#b42318]">{formErrors.originalPriceToman}</p>
                )}
              </div>

              {/* Editable Stock Field */}
              <div className="p-3 rounded-xl bg-[#f6f6f7] border border-black/[0.08] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="var-stock-qty" className="text-xs font-semibold text-[#111315]">
                    موجودی قابل فروش (عدد)
                  </label>
                  <div className="flex items-center gap-1">
                    {[0, 1, 5, 10].map((presetQty) => (
                      <button
                        key={presetQty}
                        type="button"
                        onClick={() => setModalStockQty(presetQty)}
                        className={`h-6 px-2 rounded text-[11px] font-medium transition-colors ${
                          modalStockQty === presetQty
                            ? 'bg-[#0f49bd] text-white'
                            : 'bg-white border border-black/[0.1] text-[#52565e] hover:text-[#111315]'
                        }`}
                      >
                        {toPersianDigits(presetQty)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="var-stock-qty"
                    type="number"
                    min={0}
                    dir="ltr"
                    value={modalStockQty}
                    onChange={(e) =>
                      setModalStockQty(
                        Math.max(0, Math.floor(Number(toEnglishDigits(e.target.value)) || 0))
                      )
                    }
                    className="w-28 h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs font-semibold text-[#111315] text-center tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
                  />
                  {warehouses.length > 1 ? (
                    <select
                      aria-label="انبار ثبت موجودی"
                      value={modalWarehouseId}
                      onChange={(e) => {
                        const nextWh = e.target.value;
                        setModalWarehouseId(nextWh);
                        if (editingVariant) {
                          const r = getWarehouseStockRow(editingVariant.id, nextWh);
                          setModalStockQty(r.available);
                        }
                      }}
                      className="flex-1 h-9 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                    >
                      {warehouses.map((wh) => (
                        <option key={wh.id} value={wh.id}>
                          {wh.nameFa}
                          {editingVariant
                            ? ` (فعلی: ${toPersianDigits(getWarehouseStockRow(editingVariant.id, wh.id).available)})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  ) : warehouses.length === 1 ? (
                    <span className="text-[11px] text-[#52565e]">
                      انبار: {warehouses[0].nameFa}
                    </span>
                  ) : (
                    <span className="text-[11px] text-[#9a4a06]">
                      انبار فعالی تعریف نشده است
                    </span>
                  )}
                </div>

                {editingVariant && modalWarehouseId && (() => {
                  const r = getWarehouseStockRow(editingVariant.id, modalWarehouseId);
                  return r.reserved > 0 ? (
                    <p className="text-[11px] text-[#9a4a06]">
                      توجه: {toPersianDigits(r.reserved)} عدد در سفارش‌های در حال پردازش رزرو شده است.
                    </p>
                  ) : null;
                })()}
              </div>

              <div>
                <label htmlFor="var-warranty" className="block text-xs font-medium text-[#111315] mb-1.5">
                  شرکت گارانتی
                </label>
                <select
                  id="var-warranty"
                  value={form.warrantyId || ''}
                  onChange={(e) => setForm((p) => ({ ...p, warrantyId: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                >
                  <option value="">انتخاب گارانتی (اختیاری)</option>
                  {warranties.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.providerName} ({toPersianDigits(w.durationMonths)} ماه)
                      {!w.isActive ? ' [غیرفعال]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Step 4: SKU & Publish + Collapsible Advanced Details */}
          <div className="pt-3 border-t border-black/[0.06] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="var-sku" className="text-xs font-medium text-[#111315]">
                    کد تنوع یکتا (SKU) *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setSkuManuallyEdited(false);
                      setForm((p) => ({
                        ...p,
                        sku: computeAutoSku(p, editingVariant?.sku),
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#0f49bd] hover:underline"
                  >
                    <Sparkles className="h-3 w-3" strokeWidth={1.5} />
                    <span>تولید خودکار</span>
                  </button>
                </div>
                <input
                  id="var-sku"
                  type="text"
                  dir="ltr"
                  value={form.sku}
                  onChange={(e) => {
                    setSkuManuallyEdited(true);
                    setForm((p) => ({ ...p, sku: e.target.value }));
                  }}
                  placeholder="IP16PM-256-DSRT-ZAA"
                  className="w-full h-9 px-3 rounded-lg border border-black/[0.14] font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                />
                {formErrors.sku && <p className="mt-1 text-xs text-[#b42318]">{formErrors.sku}</p>}
              </div>

              <div className="pb-1">
                <SwitchToggle
                  id="var-published"
                  checked={form.isPublished}
                  onChange={(val) => setForm((p) => ({ ...p, isPublished: val }))}
                  label="انتشار تنوع در فروشگاه"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAdvancedFields((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52565e] hover:text-[#111315] transition-colors"
            >
              {showAdvancedFields ? (
                <ChevronUp className="h-3.5 w-3.5" strokeWidth={1.5} />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              )}
              <span>جزئیات تکمیلی اختیاری (قیمت خرید تمام‌شده، حافظه رم، بارکد)</span>
            </button>

            {showAdvancedFields && (
              <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="var-cost-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                    قیمت خرید / تمام‌شده (تومان)
                  </label>
                  <PriceInput
                    id="var-cost-price"
                    nullable
                    value={form.costPriceToman ?? null}
                    onChange={(val) => setForm((p) => ({ ...p, costPriceToman: val }))}
                    placeholder="اختیاری"
                    hint={
                      liveMargin
                        ? `سود: ${formatPersianNumber(liveMargin.profitToman)} ت (${toPersianDigits(liveMargin.marginPercent)}٪)`
                        : 'فقط برای محاسبه سود در پنل مدیریت'
                    }
                  />
                  {formErrors.costPriceToman && (
                    <p className="mt-1 text-xs text-[#b42318]">{formErrors.costPriceToman}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="var-ram" className="block text-xs font-medium text-[#111315] mb-1.5">
                    حافظه رم (RAM)
                  </label>
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {RAM_PRESETS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setForm((p) => ({ ...p, ram: r }))}
                        className={`h-6 px-2 rounded border text-[10px] font-medium ${
                          form.ram === r
                            ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                            : 'bg-white border-black/[0.12] text-[#52565e]'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <input
                    id="var-ram"
                    type="text"
                    value={form.ram || ''}
                    onChange={(e) => setForm((p) => ({ ...p, ram: e.target.value }))}
                    placeholder="۸ گیگابایت"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>

                <div>
                  <label htmlFor="var-barcode" className="block text-xs font-medium text-[#111315] mb-1.5">
                    بارکد کالا
                  </label>
                  <input
                    id="var-barcode"
                    type="text"
                    dir="ltr"
                    value={form.barcode || ''}
                    onChange={(e) => setForm((p) => ({ ...p, barcode: e.target.value }))}
                    placeholder="195949821234"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white font-mono text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>

                <div>
                  <label htmlFor="var-color-en" className="block text-xs font-medium text-[#111315] mb-1.5">
                    نام انگلیسی رنگ (برای کد SKU)
                  </label>
                  <input
                    id="var-color-en"
                    type="text"
                    dir="ltr"
                    value={form.colorNameEn || ''}
                    onChange={(e) => updateFormWithAutoSku({ colorNameEn: e.target.value })}
                    placeholder="Desert Titanium"
                    className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
                  />
                </div>
              </div>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
        loading={deleting}
        title="حذف تنوع کالا"
        description={`آیا از حذف تنوع «${deleteTarget?.sku || ''}» اطمینان دارید؟`}
        confirmLabel="حذف تنوع"
      />

      {/* Visual Bulk Matrix Builder Modal */}
      <Modal
        open={matrixOpen}
        onClose={() => setMatrixOpen(false)}
        title="ساخت گروهی تنوع‌ها (انتخاب با کلیک)"
        subtitle="رنگ‌ها و ظرفیت‌ها را انتخاب کنید و قیمت و موجودی هر ردیف را قبل از ثبت ویرایش کنید"
        maxWidthClass="max-w-4xl"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMatrixOpen(false)}
              disabled={matrixCreating}
            >
              بستن
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={matrixCreating}
              disabled={includedMatrixRows.length === 0}
              onClick={() => void handleGenerateMatrix()}
            >
              ایجاد {toPersianDigits(includedMatrixRows.length)} تنوع انتخاب‌شده
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {matrixResultMsg && (
            <div className="p-3 rounded-lg bg-[#fef3f2] border border-[#fecaca] text-xs font-medium text-[#b42318]">
              {matrixResultMsg}
            </div>
          )}

          {/* 1. Visual Color Picker */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#111315]">
                ۱. انتخاب رنگ‌ها ({toPersianDigits(selectedMatrixColors.length)} رنگ)
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label="رنگ دلخواه"
                  value={customColorHex}
                  onChange={(e) => setCustomColorHex(e.target.value)}
                  className="h-7 w-7 rounded border border-black/[0.14] p-0.5 cursor-pointer bg-white"
                />
                <input
                  type="text"
                  value={customColorFa}
                  onChange={(e) => setCustomColorFa(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomMatrixColor();
                    }
                  }}
                  placeholder="رنگ دلخواه..."
                  className="w-28 h-7 px-2 rounded-lg border border-black/[0.14] text-[11px]"
                />
                <Button type="button" variant="outline" size="sm" onClick={addCustomMatrixColor}>
                  افزودن
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {mergedColorPresets.map((preset) => {
                const selected = selectedMatrixColors.some((c) => c.nameFa === preset.nameFa);
                return (
                  <button
                    key={preset.nameFa}
                    type="button"
                    onClick={() => toggleMatrixColor(preset)}
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                      selected
                        ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                        : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: preset.hex }}
                      aria-hidden="true"
                    />
                    <span>{preset.nameFa}</span>
                  </button>
                );
              })}
              {selectedMatrixColors
                .filter((c) => !mergedColorPresets.some((p) => p.nameFa === c.nameFa))
                .map((c) => (
                  <button
                    key={c.nameFa}
                    type="button"
                    onClick={() => toggleMatrixColor(c)}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd] text-xs font-medium"
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                      style={{ backgroundColor: c.hex }}
                      aria-hidden="true"
                    />
                    <span>{c.nameFa}</span>
                  </button>
                ))}
            </div>
          </div>

          {/* 2. Storage & Region */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-black/[0.06]">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#111315]">۲. انتخاب حافظه‌ها</span>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={customStorageInput}
                    onChange={(e) => setCustomStorageInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomMatrixStorage();
                      }
                    }}
                    placeholder="ظرفیت دلخواه..."
                    className="w-24 h-7 px-2 rounded-lg border border-black/[0.14] text-[11px]"
                  />
                  <Button type="button" variant="outline" size="sm" onClick={addCustomMatrixStorage}>
                    +
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {mergedStoragePresets.map((st) => {
                  const selected = selectedMatrixStorages.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => toggleMatrixStorage(st)}
                      className={`h-8 px-3 rounded-lg border text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                          : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                      }`}
                    >
                      {st}
                    </button>
                  );
                })}
                {selectedMatrixStorages
                  .filter((st) => !mergedStoragePresets.includes(st))
                  .map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => toggleMatrixStorage(st)}
                      className="h-8 px-3 rounded-lg border bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd] text-xs font-medium"
                    >
                      {st}
                    </button>
                  ))}
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-[#111315]">
                ۳. ریجن / نوع سیم‌کارت (اختیاری)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {REGION_PRESETS.map((reg) => {
                  const selected = selectedMatrixRegions.some((r) => r.id === reg.id);
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => toggleMatrixRegion(reg)}
                      className={`h-8 px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-[#eef3fc] border-[#0f49bd] text-[#0f49bd]'
                          : 'bg-white border-black/[0.12] text-[#111315] hover:bg-[#f6f6f7]'
                      }`}
                    >
                      {reg.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Shared Defaults */}
          <div className="p-3.5 rounded-xl bg-[#f6f6f7] border border-black/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label htmlFor="mx-price" className="block text-xs font-medium text-[#111315] mb-1.5">
                قیمت پایه تنوع‌ها (تومان)
              </label>
              <PriceInput
                id="mx-price"
                value={matrixBasePrice}
                onChange={(val) => {
                  const nextPrice = val ?? 0;
                  setMatrixBasePrice(nextPrice);
                  setMatrixRows((prev) =>
                    prev.map((row) => ({ ...row, priceToman: nextPrice }))
                  );
                }}
                placeholder="مثلاً ۶۵٬۰۰۰٬۰۰۰"
              />
            </div>

            <div>
              <label htmlFor="mx-stock" className="block text-xs font-medium text-[#111315] mb-1.5">
                موجودی اولیه هر تنوع
              </label>
              <input
                id="mx-stock"
                type="number"
                min={0}
                dir="ltr"
                value={matrixDefaultStock}
                onChange={(e) => {
                  const nextStock = Math.max(
                    0,
                    Math.floor(Number(toEnglishDigits(e.target.value)) || 0)
                  );
                  setMatrixDefaultStock(nextStock);
                  setMatrixRows((prev) =>
                    prev.map((row) => ({ ...row, initialStock: nextStock }))
                  );
                }}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs font-semibold text-[#111315] tabular-nums-fa focus:outline-none focus:border-[#0f49bd]"
              />
            </div>

            <div>
              <label htmlFor="mx-warranty" className="block text-xs font-medium text-[#111315] mb-1.5">
                گارانتی پیش‌فرض
              </label>
              <select
                id="mx-warranty"
                value={matrixWarrantyId}
                onChange={(e) => setMatrixWarrantyId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315] focus:outline-none focus:border-[#0f49bd]"
              >
                <option value="">بدون گارانتی</option>
                {warranties.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.providerName} ({toPersianDigits(w.durationMonths)} ماه)
                  </option>
                ))}
              </select>
            </div>

            {warehouses.length > 1 && (
              <div className="sm:col-span-3">
                <label htmlFor="mx-warehouse" className="block text-xs font-medium text-[#111315] mb-1">
                  انبار ثبت موجودی اولیه
                </label>
                <select
                  id="mx-warehouse"
                  value={matrixWarehouseId}
                  onChange={(e) => setMatrixWarehouseId(e.target.value)}
                  className="w-full sm:w-64 h-8 px-2.5 rounded-lg border border-black/[0.14] bg-white text-xs text-[#111315]"
                >
                  {warehouses.map((wh) => (
                    <option key={wh.id} value={wh.id}>
                      {wh.nameFa} ({wh.code})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* 4. Editable Preview Table */}
          <div className="rounded-xl border border-black/[0.08] overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#f6f6f7] border-b border-black/[0.06] flex items-center justify-between text-xs">
              <span className="font-semibold text-[#111315]">
                پیش‌نمایش ترکیب‌ها ({toPersianDigits(includedMatrixRows.length)} مورد انتخاب‌شده)
              </span>
              <span className="text-[11px] text-[#52565e]">
                می‌توانید قیمت یا موجودی هر ردیف را جداگانه تغییر دهید
              </span>
            </div>

            {matrixRows.length === 0 ? (
              <p className="p-4 text-xs text-[#7c818c] text-center">
                حداقل یک رنگ یا یک ظرفیت را از بالا انتخاب کنید.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead className="sticky top-0 bg-white border-b border-black/[0.08] text-[11px] text-[#52565e]">
                    <tr>
                      <th className="py-2 px-2.5 w-8">ثبت</th>
                      <th className="py-2 px-2.5">مشخصات تنوع</th>
                      <th className="py-2 px-2.5">کد SKU</th>
                      <th className="py-2 px-2.5 w-40">قیمت فروش (تومان)</th>
                      <th className="py-2 px-2.5 w-24">موجودی اولیه</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {matrixRows.map((row) => (
                      <tr key={row.key} className={row.included ? 'bg-white' : 'bg-[#f6f6f7] opacity-55'}>
                        <td className="py-2 px-2.5">
                          <input
                            type="checkbox"
                            checked={row.included}
                            onChange={(e) =>
                              setMatrixRows((prev) =>
                                prev.map((item) =>
                                  item.key === row.key ? { ...item, included: e.target.checked } : item
                                )
                              )
                            }
                            className="h-4 w-4 rounded accent-[#0f49bd]"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-1.5">
                            {row.colorHex && (
                              <span
                                className="h-3 w-3 rounded-full border border-black/15 shrink-0"
                                style={{ backgroundColor: row.colorHex }}
                              />
                            )}
                            <span className="font-medium text-[#111315]">
                              {[row.colorNameFa, row.storage, row.partNumber]
                                .filter(Boolean)
                                .join(' · ') || 'استاندارد'}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="text"
                            dir="ltr"
                            value={row.sku}
                            onChange={(e) =>
                              setMatrixRows((prev) =>
                                prev.map((item) =>
                                  item.key === row.key ? { ...item, sku: e.target.value } : item
                                )
                              )
                            }
                            className="w-full h-7 px-2 rounded border border-black/[0.12] font-mono text-[11px] text-[#0f49bd]"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <PriceInput
                            size="sm"
                            showWords={false}
                            value={row.priceToman}
                            onChange={(val) =>
                              setMatrixRows((prev) =>
                                prev.map((item) =>
                                  item.key === row.key ? { ...item, priceToman: val ?? 0 } : item
                                )
                              )
                            }
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="number"
                            min={0}
                            dir="ltr"
                            value={row.initialStock}
                            onChange={(e) => {
                              const qty = Math.max(
                                0,
                                Math.floor(Number(toEnglishDigits(e.target.value)) || 0)
                              );
                              setMatrixRows((prev) =>
                                prev.map((item) =>
                                  item.key === row.key ? { ...item, initialStock: qty } : item
                                )
                              );
                            }}
                            className="w-20 h-8 px-2 rounded-lg border border-black/[0.14] text-xs font-semibold text-center tabular-nums-fa"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </Card>
  );
}
