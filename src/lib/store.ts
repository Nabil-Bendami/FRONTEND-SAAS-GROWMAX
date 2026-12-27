import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Role, Store } from '../types/domain';
import { clearToken, getToken, setToken } from './apiClient';

/**
 * UI/session state only.
 *
 * Business data (orders, stores, accounts, members) is never cached here — it is
 * fetched from Laravel by the feature hooks so the backend stays the single
 * source of truth. The bearer token lives in sessionStorage via apiClient and is
 * deliberately excluded from this persisted slice.
 */
interface AppState {
  ownerEmail: string;
  /** Stores as last returned by GET /api/v1/workspace/projects (null = not loaded yet). */
  backendStores: Store[] | null;
  authenticated: boolean;
  role: Role;
  activeStore: string;
  sidebarCollapsed: boolean;
  setAuthenticatedSession: (email: string, token: string, role?: Role) => void;
  setBackendStores: (stores: Store[] | null) => void;
  logout: () => void;
  setRole: (role: Role) => void;
  setActiveStore: (id: string) => void;
  toggleSidebar: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      ownerEmail: 'admin@growmax.test',
      backendStores: null,
      authenticated: true,
      role: 'owner',
      activeStore: 'all',
      sidebarCollapsed: true,
      setAuthenticatedSession: (email, token, role = 'owner') => {
        setToken(token || 'demo-token');
        set({
          authenticated: true,
          activeStore: 'all',
          role,
          ownerEmail: (email || 'admin@growmax.test').trim().toLowerCase(),
          backendStores: null,
        });
      },
      setBackendStores: (backendStores) => set({ backendStores }),
      logout: () => {
        clearToken();
        set({
          authenticated: false,
          activeStore: 'all',
          ownerEmail: '',
          backendStores: null,
        });
      },
      setRole: (role) => set({ role }),
      setActiveStore: (activeStore) => set({ activeStore }),
      toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
    }),
    {
      name: 'growmax-seller',
      // Only UI preferences survive a reload; nothing here is business data.
      partialize: (state) => ({
        role: state.role,
        activeStore: state.activeStore,
        sidebarCollapsed: state.sidebarCollapsed,
        ownerEmail: state.ownerEmail,
      }),
    },
  ),
);
