import { useQuery } from '@tanstack/react-query';
import { useAppStore } from './store';
import { workspaceApi } from './workspaceApi';

export function useStoreExtensions(storeId?: string) {
  const authenticated = useAppStore((s) => s.authenticated);
  const ownerEmail = useAppStore((s) => s.ownerEmail);
  const scope = JSON.stringify([ownerEmail, storeId]);
  const available = Boolean(authenticated && storeId && /^\d+$/.test(storeId));
  const query = useQuery({
    queryKey: ['store-extensions', ownerEmail, storeId],
    queryFn: () => workspaceApi.catalog(storeId!, 'extensions'),
    enabled: available,
    staleTime: 15_000,
    refetchOnWindowFocus: 'always',
  });
  return { scope, available, items: available ? query.data?.data ?? [] : [], loading: query.isLoading, error: query.error, retry: query.refetch };
}
