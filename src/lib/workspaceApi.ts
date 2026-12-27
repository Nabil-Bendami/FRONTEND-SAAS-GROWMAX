import type { Store } from '../types/domain';
import { api } from './apiClient';

export type WorkspaceCatalogItem = {
  id?: number;
  key?: string;
  name: string;
  description?: string;
  category?: string;
  code?: string | null;
  logo_url: string | null;
  active?: boolean;
  connected?: boolean;
  manage_url: string;
  state?: 'disabled' | 'setup' | 'installed' | 'attention';
  can_manage?: boolean;
  blocked_reason?: string | null;
  price?: number;
  currency?: string;
  billing_url?: string;
};

export type GeneralResources = {
  chats: {
    count: number;
    open_count: number;
    manage_url: string;
    items: Array<{
      id: number;
      subject: string;
      status: string;
      department: string | null;
      store: string | null;
      created_at: string | null;
      url: string;
    }>;
  };
  community: {
    count: number;
    manage_url: string;
    items: Array<{
      id: number;
      content: string;
      author: string;
      author_image: string | null;
      likes_count: number;
      comments_count: number;
      created_at: string | null;
    }>;
  };
  formations: {
    count: number;
    manage_url: string;
    image_url: string;
    items: Array<{
      id: number;
      title: string;
      category: string | null;
      minutes: number | null;
      videos_count: number;
      url: string;
    }>;
  };
};

type CatalogResponse = {
  data: WorkspaceCatalogItem[];
  project: { id: string; name: string };
  manage_url: string;
};

export type ProductSource = { id: number; name: string; color: string; icon: string | null };

export type ExtensionRecord = { id: number; [key: string]: unknown };
export type ExtensionWorkspace = {
  extension: WorkspaceCatalogItem;
  settings: Record<string, unknown>;
  records: ExtensionRecord[];
  records_pagination?: { current_page: number; last_page: number; total: number } | null;
  choices: {
    categories?: { id: number; name: string }[];
    products?: { id: number; name: string }[];
    operators?: { user_id: number; name: string; percent: number; statuses: number[] }[];
    statuses?: { id: number; title: string }[];
  };
};
const extensionPath = (id: string, key: string) => `/api/v1/workspace/projects/${encodeURIComponent(id)}/extensions/${encodeURIComponent(key)}`;
export type StoreProfile = {
  id: string; name: string; active: boolean; logo: string | null; email: string | null; phone: string | null;
  country: string | null; country_id: number | null; currency: string | null; created_at: string | null;
};
export type ProjectOptions = { countries: { id: number; name: string; code_num: string }[]; categories: { id: number; name: string }[]; category_required: boolean; is_first_store?: boolean };
export const workspaceApi = {
  addCategory: (name: string) => api.post<{ id: number; name: string }>('/api/v1/workspace/categories', { name }),
  assignCategory: (id: string, categoryId: number | null) => api.put(`/api/v1/workspace/projects/${encodeURIComponent(id)}/category`, { category_id: categoryId }),
  assignSource: (id: string, sourceId: number, orderIds: string[]) => api.post(`/api/v1/workspace/projects/${encodeURIComponent(id)}/sources/assign`, { source_id: sourceId, order_ids: orderIds }),
  importBlacklist: (id: string, body: FormData) => api.post<{ added: number; skipped: number }>(`/api/v1/workspace/projects/${encodeURIComponent(id)}/blacklist/import`, body),
  deleteExtensionRecord: (id: string, key: string, recordId: number) => api.delete(`${extensionPath(id, key)}/records/${recordId}`),
  projectOptions: () => api.get<ProjectOptions>('/api/v1/workspace/project-options'),
  extension: (id: string, key: string, page = 1) => api.get<ExtensionWorkspace>(extensionPath(id, key), { query: { page } }),
  toggleExtension: (id: string, key: string, active: boolean) => api.put<WorkspaceCatalogItem>(extensionPath(id, key), { active }),
  saveExtension: (id: string, key: string, body: unknown) => api.put<ExtensionWorkspace>(`${extensionPath(id, key)}/configuration`, body),
  addExtensionRecord: (id: string, key: string, body: unknown) => api.post<ExtensionWorkspace>(`${extensionPath(id, key)}/records`, body),
  createProject: (body: FormData) => api.post<{ data: { id: string } }>('/api/v1/workspace/projects', body),
  sources: (id: string) => api.get<{ data: ProductSource[] }>(`/api/v1/workspace/projects/${encodeURIComponent(id)}/sources`),
  addSource: (id: string, source: Omit<ProductSource, 'id'>) => api.post<{ data: ProductSource }>(`/api/v1/workspace/projects/${encodeURIComponent(id)}/sources`, source),
  toggleSources: (id: string, active: boolean) => api.put(`/api/v1/workspace/projects/${encodeURIComponent(id)}/extensions/source_ads`, { active }),
  projects: () => api.get<{ data: Store[] }>('/api/v1/workspace/projects'),
  /** Store identity (name, contact, country, logo). Multipart because of the logo. */
  updateProject: (id: string, body: FormData) => api.post<{ data: StoreProfile }>(`/api/v1/workspace/projects/${encodeURIComponent(id)}/profile`, body),
  setProjectActive: (id: string, active: boolean) => api.put<{ data: StoreProfile }>(`/api/v1/workspace/projects/${encodeURIComponent(id)}/activation`, { active }),
  generalResources: () => api.get<{ data: GeneralResources }>('/api/v1/workspace/general-resources'),
  catalog: (projectId: string, type: 'delivery-companies' | 'applications' | 'extensions') =>
    api.get<CatalogResponse>(`/api/v1/workspace/projects/${encodeURIComponent(projectId)}/${type}`),
};
