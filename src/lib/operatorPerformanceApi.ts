import { API_BASE, ApiError, api, getToken } from './apiClient';

export type PerformancePeriod = 'day' | 'month' | 'year';

export interface PerformanceFilters {
  period: PerformancePeriod;
  date: string;
  memberId?: string;
  projectId?: string;
}

export interface OperatorPerformanceMember {
  id: number;
  name: string;
  email: string;
  status: string;
  actions: number;
  handled_orders: number;
  confirmed_orders: number;
  confirmation_rate: number;
  worked_days: number;
  worked_minutes: number;
  average_per_worked_day: number;
  last_action_at: string | null;
  outcomes: Record<string, number>;
}

export interface OperatorPerformanceReport {
  period: PerformancePeriod;
  range: { start: string; end: string };
  formula: string;
  operators: Array<{ id: number; name: string }>;
  projects: Array<{ id: number; name: string }>;
  totals: Omit<OperatorPerformanceMember, 'id' | 'name' | 'email' | 'status' | 'last_action_at' | 'outcomes'>;
  members: OperatorPerformanceMember[];
  series: Array<{ label: string; actions: number; handled_orders: number; confirmed_orders: number }>;
  timeline: Array<{
    id: number;
    operator_id: number;
    operator_name: string;
    order_id: number;
    reference: string;
    type: string;
    status: string;
    status_label: string;
    status_color?: string | null;
    comment?: string | null;
    project_id?: number | null;
    project_name?: string | null;
    created_at: string;
  }>;
  generated_at: string;
}

function query(filters: PerformanceFilters): Record<string, string> {
  return {
    period: filters.period,
    date: filters.date,
    ...(filters.memberId ? { member_id: filters.memberId } : {}),
    ...(filters.projectId ? { project_id: filters.projectId } : {}),
  };
}

export function fetchOperatorPerformance(filters: PerformanceFilters) {
  return api.get<OperatorPerformanceReport>('/api/v1/members/performance', { query: query(filters) });
}

export async function downloadOperatorPerformancePdf(filters: PerformanceFilters): Promise<void> {
  const url = new URL(`${API_BASE}/api/v1/members/performance/export/pdf`);
  Object.entries(query(filters)).forEach(([key, value]) => url.searchParams.set(key, value));
  const token = getToken();
  const locale = window.localStorage?.getItem('growmax-language') || 'fr';
  const response = await fetch(url, {
    headers: {
      Accept: 'application/pdf',
      'Accept-Language': locale,
      ...(token ? { Authorization: `Bearer ${token}`, 'X-Authorization': `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { message?: string } | null;
    throw new ApiError(body?.message || "L'export PDF a échoué.", response.status, response.status === 403 ? 'forbidden' : 'server');
  }
  const blobUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `performance-operateurs-${filters.date}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
