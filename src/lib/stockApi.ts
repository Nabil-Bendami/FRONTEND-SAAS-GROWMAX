import { api, API_BASE, getToken } from './apiClient';
import { money as formatMoney } from './format';
import i18n from '../i18n';

// Contract of Admin\API\StockProductController (routes /workspace/projects/{project}/stock/…).
export type StockType = { key: string; label: string; hint: string; prefix: string; attributes: { name: string; values: string[] }[] };
export type StockVariant = { id: number; name: string; reference: string; quantity: number; price: number | null; image: string | null };
export type StockHistoryEntry = { id: number; variant_id: number | null; code: string; comment: string; quantity: number; created_at: string | null };
/** Server-computed bucket: the threshold rule lives in config('seller.low_stock_threshold'). */
export type StockState = 'in_stock' | 'low_stock' | 'out_of_stock';
export type StockProduct = {
  id: number; code: string; name: string; description: string; image: string | null;
  quantity: number; buying_price: number | null; selling_price: number | null;
  active: boolean; is_variant: boolean; variants_count: number; stock_status: StockState;
  created_at: string | null; updated_at: string | null;
  variants?: StockVariant[];
  history?: StockHistoryEntry[];
};
export type StockMeta = {
  current_page: number; last_page: number; per_page: number; total: number;
  from: number | null; to: number | null; sort: StockSort; direction: StockDirection;
};
export type StockCatalog = {
  project: { id: string; name: string }; can_manage: boolean; total: number;
  low_stock_threshold: number; currency: string; types: StockType[]; data: StockProduct[]; meta: StockMeta;
};
export type StockKpis = {
  total_products: number; total_quantity: number; active_products: number;
  low_stock: number; out_of_stock: number; stock_value: number;
  outgoing_products: number; outgoing_variants: number; outgoing_quantity: number;
  low_stock_threshold: number; currency: string;
};

export type StockStatusFilter = 'all' | 'active' | 'inactive' | StockState;
export type StockSort = 'name' | 'code' | 'quantity' | 'buying_price' | 'selling_price' | 'active' | 'created_at';
export type StockDirection = 'asc' | 'desc';
export const STOCK_STATUSES: StockStatusFilter[] = ['all', 'active', 'inactive', 'in_stock', 'low_stock', 'out_of_stock'];
/** Mirrors StockProductController::PAGE_SIZES — any other value is rejected by the API. */
export const STOCK_PAGE_SIZES = [10, 25, 50, 100];

/** Filters shared by the listing, the KPI cards and the export. */
export type StockFilters = { search?: string; status?: StockStatusFilter; date_from?: string; date_to?: string };
export type StockQuery = StockFilters & { page?: number; per_page?: number; sort?: StockSort; direction?: StockDirection };

const base = (store: string) => `/api/v1/workspace/projects/${encodeURIComponent(store)}/stock`;
// `status: 'all'` is the server default; sending it would only lengthen cache keys.
const params = (query: StockQuery): Record<string, string | number> => Object.fromEntries(
  Object.entries(query).filter(([key, value]) => value !== undefined && value !== '' && !(key === 'status' && value === 'all')),
) as Record<string, string | number>;

export const stockApi = {
  list: (store: string, query: StockQuery = {}) => api.get<StockCatalog>(`${base(store)}/products`, { query: params(query) }),
  kpis: (store: string, filters: StockFilters = {}) => api.get<{ data: StockKpis }>(`${base(store)}/kpis`, { query: params(filters) }),
  get: (store: string, product: number | string) => api.get<{ data: StockProduct }>(`${base(store)}/products/${product}`),
  create: (store: string, body: FormData) => api.post<{ data: StockProduct }>(`${base(store)}/products`, body),
  // Multipart bodies cannot travel on PUT, so the form carries `_method=PUT` and is posted.
  update: (store: string, product: number | string, body: FormData) => api.post<{ data: StockProduct }>(`${base(store)}/products/${product}`, body),
  remove: (store: string, product: number | string) => api.delete<{ deleted: boolean }>(`${base(store)}/products/${product}`),
  sku: (store: string, type: string, values: string[]) => api.post<{ reference: string }>(`${base(store)}/sku`, { type, values }),
};

/**
 * Downloads the filtered catalogue as a spreadsheet.
 *
 * The endpoint answers a binary body, so it is fetched with the session bearer
 * rather than through `api`, which parses every response as JSON.
 */
export async function downloadStock(store: string, format: 'csv' | 'xlsx', filters: StockFilters = {}) {
  const token = getToken();
  const url = new URL(`${API_BASE}${base(store)}/export/${format}`);
  for (const [key, value] of Object.entries(params(filters))) url.searchParams.set(key, String(value));
  const response = await fetch(url, {
    headers: { Accept: 'application/octet-stream', Authorization: `Bearer ${token}`, 'X-Authorization': `Bearer ${token}`, 'Accept-Language': i18n.language },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { message?: string };
    throw new Error(body.message || i18n.t('seller.stock.exportFailed', { defaultValue: 'Export impossible. Réessayez.' }));
  }
  const blob = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = blob;
  link.download = `stock-${store}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blob), 1000);
}

/** Client-side twin of StockProductController::sku — e.g. ('VET', ['S', 'Noir']) → VET-S-NOIR. */
export const referenceFor = (prefix: string, values: string[]) => [prefix, ...values
  .map((value) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase())
  .filter(Boolean)].join('-');

export const money = (value: number | null | undefined, currency = 'MAD', fractionDigits = 2) => value === null || value === undefined
  ? '—' : formatMoney(value, currency, fractionDigits);

/** Text of a rich description, for cards and page summaries. */
export const plainText = (html: string) => {
  const box = document.createElement('div');
  box.innerHTML = html;
  return (box.textContent || '').replace(/\s+/g, ' ').trim();
};
