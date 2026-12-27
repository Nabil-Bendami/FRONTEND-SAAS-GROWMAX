import { useCallback, useEffect, useState } from 'react';
import { ApiError } from './apiClient';
import {
  deleteOrder as deleteOrderRequest,
  fetchOrdersList,
  fetchOrdersMetadata,
  toDomainOrder,
  updateOrder as updateOrderRequest,
  type OrdersFilters,
  type OrdersMetadata,
} from './sellerApi';
import { useAppStore } from './store';
import { useWorkspace } from './workspace';
import type { Order } from '../types/domain';

export interface OrdersState {
  orders: Order[];
  loading: boolean;
  error: ApiError | null;
  page: number;
  lastPage: number;
  total: number;
  setPage: (page: number) => void;
  refresh: () => void;
  /** Persists to Laravel, then refetches so the table reflects stored state. */
  updateOrder: (id: string, payload: Record<string, unknown>) => Promise<void>;
  deleteOrder: (id: string) => Promise<void>;
}

/**
 * Orders for the active workspace, served by GET /api/v1/ordersList.
 *
 * Mutations always round-trip to the API and then refetch: local state is never
 * treated as authoritative, so a refresh cannot reveal a change that was never
 * persisted.
 */
export function useOrders(filters: OrdersFilters = {}): OrdersState {
  const authenticated = useAppStore((s) => s.authenticated);
  const { storeId } = useWorkspace();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [reloadToken, setReloadToken] = useState(0);

  // Serialised so the effect re-runs on value changes, not object identity.
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!authenticated) {
        setOrders([]);
        setTotal(0);
        return;
      }
      setLoading(true);
      setError(null);

      const parsed = JSON.parse(filterKey) as OrdersFilters;
      fetchOrdersList({
        ...parsed,
        page,
        ...(storeId ? { project_id: storeId } : {}),
      })
        .then((paginator) => {
          if (!active) return;
          setOrders((paginator.data ?? []).map(toDomainOrder));
          setLastPage(paginator.last_page ?? 1);
          setTotal(paginator.total ?? 0);
        })
        .catch((caught) => {
          if (!active) return;
          setError(caught instanceof ApiError ? caught : new ApiError('Chargement impossible.', 0, 'unknown'));
          setOrders([]);
          setTotal(0);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    void load();

    return () => {
      active = false;
    };
  }, [authenticated, storeId, page, filterKey, reloadToken]);

  const refresh = useCallback(() => setReloadToken((value) => value + 1), []);

  const updateOrder = useCallback(
    async (id: string, payload: Record<string, unknown>) => {
      await updateOrderRequest(id, payload);
      refresh();
    },
    [refresh],
  );

  const deleteOrder = useCallback(
    async (id: string) => {
      await deleteOrderRequest(id);
      refresh();
    },
    [refresh],
  );

  return { orders, loading, error, page, lastPage, total, setPage, refresh, updateOrder, deleteOrder };
}

/** Filter metadata (statuses, projects, sources) for the orders toolbar. */
export function useOrdersMetadata() {
  const authenticated = useAppStore((s) => s.authenticated);
  const [metadata, setMetadata] = useState<OrdersMetadata | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const load = () => {
      if (!authenticated) {
        setMetadata(null);
        return;
      }
      setLoading(true);
      fetchOrdersMetadata()
        .then((payload) => {
          if (active) setMetadata(payload);
        })
        .catch(() => {
          if (active) setMetadata(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    };
    void load();

    return () => {
      active = false;
    };
  }, [authenticated]);

  return { metadata, loading };
}
