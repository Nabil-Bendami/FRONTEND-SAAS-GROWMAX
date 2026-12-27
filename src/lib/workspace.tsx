import { useEffect, useMemo, useState } from 'react';
import { useMatch, useNavigate, type NavigateOptions, type To } from 'react-router-dom';
import { ApiError } from './apiClient';
import { fetchProjects } from './sellerApi';
import { useAppStore } from './store';

/**
 * Stores always come from GET /api/v1/workspace/projects.
 *
 * There is deliberately no local fallback: an unauthenticated or empty account
 * renders an explicit state rather than placeholder shops.
 */
export function useStores() {
  const backendStores = useAppStore((s) => s.backendStores);
  return useMemo(() => backendStores ?? [], [backendStores]);
}

/** Loads the authenticated seller's projects once per session. */
export function useProjects() {
  const authenticated = useAppStore((s) => s.authenticated);
  const backendStores = useAppStore((s) => s.backendStores);
  const setBackendStores = useAppStore((s) => s.setBackendStores);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!authenticated) {
      setBackendStores(null);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const stores = await fetchProjects();
        if (active) setBackendStores(stores);
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof ApiError ? caught : new ApiError('Chargement impossible.', 0, 'unknown'));
        setBackendStores([]);
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();

    return () => {
      active = false;
    };
  }, [authenticated, setBackendStores, reloadToken]);

  return {
    stores: useStores(),
    loading,
    error,
    loaded: backendStores !== null,
    retry: () => setReloadToken((value) => value + 1),
  };
}

export function useWorkspace() {
  const match = useMatch('/app/store/:activeStoreId/*');
  const allStores = useStores();
  const storeId = match?.params.activeStoreId;
  return {
    storeId,
    store: allStores.find((store) => store.id === storeId),
    base: storeId ? `/app/store/${storeId}` : '/app',
  };
}

// Existing feature links remain inside the currently selected workspace.
export function scopeTo(to: To, base: string): To {
  const path = typeof to === 'string' ? to : to.pathname;
  if (!path || !/^\/app\/(orders|products|stock|channels|settings|delivery-companies|applications|extensions)(\/|$)/.test(path))
    return to;
  const pathname = path.replace(/^\/app/, base);
  return typeof to === 'string' ? pathname : { ...to, pathname };
}

export function useWorkspaceNavigate() {
  const navigate = useNavigate();
  const { base } = useWorkspace();
  return (to: To | number, options?: NavigateOptions) =>
    typeof to === 'number' ? navigate(to) : navigate(scopeTo(to, base), options);
}
