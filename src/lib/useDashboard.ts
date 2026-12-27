import { useQuery } from '@tanstack/react-query';
import { ApiError } from './apiClient';
import { fetchDashboard, type DashboardPayload } from './sellerApi';
import { useAppStore } from './store';

export interface DashboardScope {
  projectId?: string | null;
  operatorId?: string | null;
  from?: string | null;
  to?: string | null;
}

/**
 * KPI aggregates from GET /api/v1/dashboard (SQL aggregates over the whole
 * scope — never computed from a paginated page of orders).
 */
export function useDashboard(scope: DashboardScope, enabled = true) {
  const authenticated = useAppStore((s) => s.authenticated);
  const query = useQuery<DashboardPayload, ApiError>({
    queryKey: ['dashboard', scope.projectId ?? 'all', scope.operatorId ?? 'all', scope.from ?? '', scope.to ?? ''],
    queryFn: () => fetchDashboard(scope),
    enabled: authenticated && enabled,
    staleTime: 30_000,
  });
  return query;
}

/** Confirmation-stage status names in the order the legacy statistics screen lists them. */
export const CONFIRMATION_STATUS_ROWS: Array<{ names: string[]; label: string }> = [
  { names: ['NEW ORDER'], label: 'Nouvelles commandes' },
  { names: ['NO ANSWER'], label: 'Commandes pas de réponse' },
  { names: ['BUSY'], label: 'Commandes occupées' },
  { names: ['CANCELLED'], label: 'Commandes annulées' },
  { names: ['CALL LATER'], label: 'Commandes appeler plus tard' },
  { names: ['DOUBLE COMMANDE'], label: 'Double commande' },
  { names: ['OUTOFSTOCK'], label: 'Commandes rupture de stock' },
  { names: ['CANCELLEDPRICE'], label: 'Commandes annulées à cause du prix' },
  { names: ['WRONG NUMBER'], label: 'Commandes faux numéro' },
  { names: ['FAKE ORDER'], label: 'Commandes frauduleuses' },
  { names: ['CONFIRMED', 'PROGRAMED_CONFIRMED'], label: 'Commandes confirmées' },
];

export const DELIVERY_STATUS_ROWS: Array<{ names: string[]; label: string }> = [
  { names: ['LIVRED'], label: 'Commandes livrées' },
  { names: ['REFUSED'], label: 'Commandes refusées' },
  { names: ['POSTPONED'], label: 'Commandes reportées' },
  { names: ['UNREACHABLE'], label: 'Commandes injoignables' },
  { names: ['PROGRAMED'], label: 'Commandes programmées' },
  { names: ['VOICEMAIL'], label: 'Commandes boîte vocale' },
  { names: ['SENTED'], label: 'Commandes expédiées' },
  { names: ['RETURNED', 'RETURNED_CLIENT'], label: 'Commandes retournées' },
];

export const DELIVERY_STATUS_NAMES = new Set(DELIVERY_STATUS_ROWS.flatMap((row) => row.names));

/** Sum of the breakdown rows whose backend name matches. */
export function countByNames(payload: DashboardPayload | undefined, names: string[]): number {
  if (!payload) return 0;
  const wanted = new Set(names.map((name) => name.toUpperCase()));
  return payload.status_breakdown.filter((row) => wanted.has(row.name.toUpperCase())).reduce((sum, row) => sum + row.count, 0);
}
