/**
 * Typed wrappers over the existing Seller Laravel endpoints.
 *
 * The backend response envelopes are inconsistent by history ({data}, {orders},
 * {operators}, {success,message:{orders}}…). They are normalised here so React
 * components never branch on envelope shape.
 */
import { api } from './apiClient';
import type { Order, OrderItem, OrderStatus, DeliveryStatus, Store } from '../types/domain';
import type { MemberInput, OperatorAccessRole } from './members';

/* ------------------------------------------------------------------ auth */

export interface LoginSession {
  token: string;
  user: { id: number; email: string; first_name?: string; last_name?: string; lang?: string; is_admin?: number | string | boolean; is_manager?: number | string | boolean };
}

export async function login(email: string, password: string): Promise<LoginSession> {
  const body = await api.post<{ token: string; user: LoginSession['user'] }>(
    '/api/v1/adminLogin',
    { email, password },
    { auth: false },
  );
  return { token: body.token, user: body.user };
}

export function logout(): Promise<unknown> {
  return api.get('/api/v1/adminLogout');
}

/* --------------------------------------------------------------- profile */

export interface AdminProfile {
  user: {
    id: number;
    first_name?: string;
    last_name?: string;
    email: string;
    phone?: string;
    image?: string | null;
    is_admin?: number | boolean;
  };
  owner: { id: number; name?: string; email?: string; phone?: string; logo?: string | null } | null;
  userImagePath?: string;
}

export function fetchAdminProfile(): Promise<AdminProfile> {
  return api.get<AdminProfile>('/api/v1/getAdminProfile');
}

/** Own account (GET/POST /api/v1/profile) — the `users` row of the session. */
export interface UserProfile {
  id: number; username: string | null; first_name: string | null; last_name: string | null; email: string;
  contact_number: string | null; address: string | null; lang: string | null; is_admin: boolean; image: string | null;
}
export interface UserProfileInput {
  first_name: string; last_name: string; contact_number: string; address: string; lang: string;
  current_password?: string; password?: string; password_confirmation?: string; image?: File | null; remove_image?: boolean;
}
export function fetchProfile(): Promise<UserProfile> {
  return api.get<{ data: UserProfile }>('/api/v1/profile').then((b) => b.data);
}
export function updateProfile(input: UserProfileInput): Promise<{ message: string; data: UserProfile }> {
  const form = new FormData();
  form.set('first_name', input.first_name.trim());
  form.set('last_name', input.last_name.trim());
  form.set('contact_number', input.contact_number.trim());
  form.set('address', input.address.trim());
  if (input.lang) form.set('lang', input.lang);
  if (input.password) {
    form.set('current_password', input.current_password ?? '');
    form.set('password', input.password);
    form.set('password_confirmation', input.password_confirmation ?? '');
  }
  if (input.image) form.set('image', input.image);
  if (input.remove_image) form.set('remove_image', '1');
  return api.post('/api/v1/profile', form);
}

/* ------------------------------------------------------------- workspace */

export function fetchProjects(): Promise<Store[]> {
  return api.get<{ data: Store[] }>('/api/v1/workspace/projects').then((body) => body.data ?? []);
}

/* ------------------------------------------------------------------ users */

export interface SellerUser {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  email_verified: boolean;
  status: string;
  is_admin: string;
  username?: string;
  phone?: string;
  is_manager?: boolean;
  access_roles?: OperatorAccessRole[];
  store_ids?: Array<string | number>;
  visible_statuses?: string[];
  handled_statuses?: string[];
  created_at?: string;
  updated_at?: string;
  solde_confirmed_coins?: number;
}

export function fetchUsers(): Promise<SellerUser[]> {
  return api.get<{ success: boolean; data: SellerUser[] }>('/api/v1/users').then((b) => b.data ?? []);
}

export function deleteMember(id: string): Promise<{ success: boolean; message: string }> {
  return api.delete(`/api/v1/users/${encodeURIComponent(id)}`);
}

export function saveMember(input: MemberInput & { password?: string }, id?: string): Promise<{ success: boolean; id: number }> {
  return id ? api.put(`/api/v1/users/${encodeURIComponent(id)}`, input) : api.post('/api/v1/users', input);
}

export function setMemberStatus(id: string, status: 'active' | 'suspended'): Promise<{ success: boolean }> {
  return api.put(`/api/v1/users/${encodeURIComponent(id)}/status`, { status });
}

export interface Operator {
  id: number;
  first_name?: string;
  last_name?: string;
  email?: string;
  [key: string]: unknown;
}

export function fetchOperators(): Promise<Operator[]> {
  return api.get<{ operators: Operator[] }>('/api/v1/getOperators').then((b) => b.operators ?? []);
}

/* -------------------------------------------------------------- countries */

export function fetchCountries(): Promise<string[]> {
  return api.get<string[]>('/api/v1/countries').then((b) => (Array.isArray(b) ? b : []));
}

export function fetchCities(country: string): Promise<string[]> {
  return api
    .get<string[]>(`/api/v1/countries/${encodeURIComponent(country)}/cities`)
    .then((b) => (Array.isArray(b) ? b : []));
}

/* ------------------------------------------------------------- dashboard */

export interface DashboardPayload {
  scope: { project_id: number | null; from: string | null; to: string | null };
  totals: {
    orders: number;
    confirmed_orders: number;
    delivered_orders: number;
    returned_orders: number;
  };
  /** null means "not computable yet" (no denominator) — never render it as 0 %. */
  rates: { confirmation: number | null; delivery: number | null; return: number | null };
  revenue: {
    confirmed: number;
    delivered: number;
    returned: number;
    total: number;
    currency: string | null;
  };
  status_breakdown: Array<{
    status_id: number;
    name: string;
    label: string;
    color: string | null;
    count: number;
  }>;
  top_products: Array<{
    product_id: number | null;
    name: string;
    quantity: number;
    orders_count: number;
  }>;
  /** Grouped counts per store / operator / carrier (id null = unassigned). */
  by_project: DashboardBreakdownRow[];
  by_operator: DashboardBreakdownRow[];
  by_company: DashboardBreakdownRow[];
}

export interface DashboardBreakdownRow {
  id: number | null;
  label: string;
  count: number;
  confirmed: number;
  delivered: number;
  returned: number;
}

export function fetchDashboard(params: {
  projectId?: string | null;
  operatorId?: string | null;
  from?: string | null;
  to?: string | null;
} = {}): Promise<DashboardPayload> {
  return api
    .get<{ data: DashboardPayload }>('/api/v1/dashboard', {
      query: {
        project_id: params.projectId && params.projectId !== 'all' ? params.projectId : undefined,
        operator_id: params.operatorId && params.operatorId !== 'all' ? params.operatorId : undefined,
        from: params.from ?? undefined,
        to: params.to ?? undefined,
      },
    })
    .then((b) => b.data);
}

/* ---------------------------------------------------------------- orders */

/** One row of `GET /api/v1/ordersList`, as selected by OrderApiController. */
export interface OrderListRow {
  order_id: number;
  project_id: number | null;
  project_name?: string | null;
  order_status_id: number | null;
  order_status?: string | null;
  order_status_color?: string | null;
  current_statut?: string | null;
  created_at?: string | null;
  assigned_to?: number | null;
  source?: string | null;
  code_value?: string | null;
  city_value?: string | null;
  phone_value?: string | null;
  ca_value?: string | null;
  customer_value?: string | null;
  [key: string]: unknown;
}

export interface Paginated<T> {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

export interface OrdersFilters {
  orderSource?: string;
  project_id?: string;
  status_confirm?: number;
  status_delivery?: number;
  status_company?: string;
  city?: string;
  tearm?: string;
  phone?: string;
  source?: string;
  page?: number;
}

export function fetchOrdersList(filters: OrdersFilters = {}): Promise<Paginated<OrderListRow>> {
  return api
    .get<{ success: boolean; message: { orders: Paginated<OrderListRow> } }>('/api/v1/ordersList', {
      query: filters as Record<string, string | number | undefined>,
    })
    .then((b) => b.message?.orders ?? { data: [], current_page: 1, last_page: 1, per_page: 10, total: 0 });
}

/** Filter metadata (statuses, projects, sources) used to populate the toolbar. */
export interface OrdersMetadata {
  allOrderStatus: Array<{ id: number; name: string; title: string; type: number; color?: string }>;
  confirmationStatus: Array<{ id: number; name: string; title: string }>;
  deliveryStatus: Array<{ id: number; name: string; title: string }>;
  activeProjects: Array<{ id: number; name: string }>;
  companyStatus: string[];
  sourceOrders: Array<{ id: number; name?: string }>;
}

export function fetchOrdersMetadata(): Promise<OrdersMetadata> {
  return api.get<OrdersMetadata>('/api/v1/orders');
}

/**
 * One order by id (GET /api/v1/showOrder/{id}); the backend adds a `summary`
 * in the same shape as a list row, so the same mapper applies.
 */
export type OrderDetail = Order & { statusName: string; statusLabel: string; companyId: number | null; companyName: string; noAnswerCount: number; source: string; itemsEditable: boolean };
export function fetchOrder(id: string | number): Promise<OrderDetail> {
  return api
    .get<{ order: Record<string, unknown>; summary: OrderListRow & { order_status_label?: string | null; company_id?: number | null; company_name?: string | null; no_answer_count?: number; source?: string | null; items_editable?: boolean } }>(`/api/v1/showOrder/${id}`)
    .then((b) => ({
      ...toDomainOrder(b.summary),
      statusName: String(b.summary.order_status ?? ''),
      statusLabel: String(b.summary.order_status_label ?? b.summary.order_status ?? ''),
      companyId: b.summary.company_id ?? null,
      companyName: String(b.summary.company_name ?? ''),
      noAnswerCount: Number(b.summary.no_answer_count ?? 0),
      source: String(b.summary.source ?? ''),
      itemsEditable: Boolean(b.summary.items_editable),
    }));
}

export function updateOrder(id: string | number, payload: Record<string, unknown>): Promise<unknown> {
  return api.put(`/api/v1/updateOrder/${id}`, payload);
}

export function deleteOrder(id: string | number): Promise<unknown> {
  return api.delete(`/api/v1/deleteOrder/${id}`);
}

/* --------------------------------------------------- order status change */

/** Backend confirmation-status names (order_status.type = 0) the desk can set. */
export type ConfirmationStatusName =
  | 'NEW ORDER' | 'CONFIRMED' | 'PROGRAMED_CONFIRMED' | 'NO ANSWER' | 'BUSY' | 'CALL LATER'
  | 'CANCELLED' | 'CANCELLEDPRICE' | 'OUTOFSTOCK' | 'DOUBLE COMMANDE' | 'FAKE ORDER' | 'WRONG NUMBER';

/** UI status → backend status name (PUT /api/v1/orders/{id}/status). */
export const STATUS_TO_BACKEND: Record<OrderStatus, ConfirmationStatusName> = {
  new: 'NEW ORDER', confirmed: 'CONFIRMED', no_answer: 'NO ANSWER', busy: 'BUSY',
  call_later: 'CALL LATER', cancelled: 'CANCELLED', fake: 'FAKE ORDER',
};

export interface OrderStatusResult {
  message: string;
  order: {
    id: string; status_id: number; status: string | null; status_label: string | null;
    assigned_to: string | null; no_answer_count: number; redispatched: boolean;
  };
}

/**
 * Runs the real operator workflow on the server (history, carrier hand-off,
 * dispatch after three unanswered calls…). Confirmation needs a carrier
 * connected to the store; pass `companyId` when several are connected.
 */
export function changeOrderStatus(
  id: string | number,
  status: ConfirmationStatusName,
  options: { companyId?: number | null; notes?: string; statusNote?: string; reportedDate?: string } = {},
): Promise<OrderStatusResult> {
  return api.put<OrderStatusResult>(`/api/v1/orders/${id}/status`, {
    status,
    company_id: options.companyId ?? undefined,
    notes: options.notes || undefined,
    status_note: options.statusNote || undefined,
    reported_date: options.reportedDate || undefined,
  });
}

export interface OrderHistoryEntry {
  id: number;
  status_id?: number | null;
  comment?: string | null;
  created_at?: string | null;
  user?: { id: number; first_name?: string; last_name?: string } | null;
  statu?: { id: number; name: string; title?: string; color?: string } | null;
  [key: string]: unknown;
}

export function fetchOrderHistory(id: string | number): Promise<OrderHistoryEntry[]> {
  return api.post<{ histories: OrderHistoryEntry[] }>('/api/v1/historyOrder', { id }).then((b) => b.histories ?? []);
}

/* ---------------------------------------------------- order row → domain */

/** Confirmation status names (order_status.type = 0) → the UI's union type. */
const STATUS_MAP: Record<string, OrderStatus> = {
  'NEW ORDER': 'new',
  CONFIRMED: 'confirmed',
  PROGRAMED_CONFIRMED: 'confirmed',
  'NO ANSWER': 'no_answer',
  BUSY: 'busy',
  'CALL LATER': 'call_later',
  CANCELLED: 'cancelled',
  CANCELLEDPRICE: 'cancelled',
  OUTOFSTOCK: 'cancelled',
  'DOUBLE COMMANDE': 'cancelled',
  'FAKE ORDER': 'fake',
  'WRONG NUMBER': 'fake',
};

const DELIVERY_MAP: Record<string, DeliveryStatus> = {
  LIVRED: 'delivered',
  SENTED: 'pending',
  PROGRAMED: 'scheduled',
  POSTPONED: 'scheduled',
  RETURNED: 'returned',
  RETURNED_CLIENT: 'returned',
  REFUSED: 'refused',
};

function normalise(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

/**
 * Maps a backend row onto the `Order` shape the existing table already renders,
 * so the integration does not require rewriting the Orders UI.
 */
export function toDomainOrder(row: OrderListRow): Order {
  const statusName = normalise(row.order_status ?? row.current_statut);
  const total = Number(row.ca_value ?? 0);

  // Manual items come back with `variant: null`; the order form schema wants a string or nothing.
  const items: OrderItem[] = Array.isArray(row.items)
    ? (row.items as Array<OrderItem & { variant?: string | null }>).map((item) => ({ ...item, variant: item.variant ?? undefined }))
    : [];

  return {
    id: String(row.order_id),
    number: String(row.code_value ?? row.order_id),
    date: row.created_at ? String(row.created_at) : '',
    storeId: row.project_id !== null && row.project_id !== undefined ? String(row.project_id) : '',
    operatorId: row.assigned_to !== null && row.assigned_to !== undefined ? String(row.assigned_to) : '',
    customer: String(row.customer_value ?? ''),
    phone: String(row.phone_value ?? ''),
    city: String(row.city_value ?? ''),
    address: String(row.address_value ?? ''),
    items,
    total: Number.isFinite(total) ? total : 0,
    status: STATUS_MAP[statusName] ?? 'new',
    delivery: DELIVERY_MAP[normalise(row.current_statut)] ?? 'pending',
    carrier: String(row.current_statut ?? ''),
    tracking: '',
    note: String(row.note_value ?? ''),
  };
}

/* --------------------------------------------------------------- returns */

export interface ReturnProject {
  id: number;
  name: string;
  return_option?: number;
}

export function fetchReturnProjects(): Promise<ReturnProject[]> {
  return api
    .get<{ success?: boolean; data?: ReturnProject[] }>('/api/v1/returns/check-option')
    .then((b) => b.data ?? []);
}

export function fetchReturns(projectId: string | number): Promise<unknown[]> {
  return api
    .get<{ success?: boolean; data?: unknown[] }>(`/api/v1/returns/project/${projectId}`)
    .then((b) => b.data ?? []);
}

/* -------------------------------------------------------------- products */

export interface SellerProduct {
  id: number;
  project_id: number | null;
  project_name?: string | null;
  code: string | null;
  name: string;
  image: string | null;
  buying_price: number | null;
  selling_price: number | null;
  quantity: number | null;
}

export function fetchProducts(params: { projectId?: string | null; search?: string; page?: number } = {}): Promise<
  Paginated<SellerProduct>
> {
  return api
    .get<{ success: boolean; data: Paginated<SellerProduct> }>('/api/v1/products', {
      query: {
        project_id: params.projectId && params.projectId !== 'all' ? params.projectId : undefined,
        search: params.search || undefined,
        page: params.page,
        per_page: 100,
      },
    })
    .then((body) => body.data);
}

export function createOrder(payload: Record<string, unknown>) {
  return api.post<{ id: string }>('/api/v1/orders', payload);
}

/** Rewrites the line items of a seller-created open order (PUT /api/v1/orders/{id}/items). */
export function updateOrderItems(id: string | number, items: Array<{ productId?: string; name: string; variant?: string; quantity: number; unitPrice: number }>) {
  return api.put<{ id: string; items: unknown[]; total: number }>(`/api/v1/orders/${id}/items`, { items });
}

/* ---------------------------------------------------------------- import */

export interface ImportResult {
  dry_run?: boolean; importable?: number; imported?: number; skipped: number;
  errors: Array<{ line: number; message: string }>; order_ids?: number[]; message?: string;
}
export function importOrders(projectId: string, file: File, dryRun: boolean): Promise<ImportResult> {
  const form = new FormData();
  form.set('file', file);
  if (dryRun) form.set('dry_run', '1');
  return api.post<ImportResult>(`/api/v1/workspace/projects/${encodeURIComponent(projectId)}/orders/import`, form);
}
export const ORDER_IMPORT_TEMPLATE_PATH = '/api/v1/orders/import/template';
