/** Help centre — real support tickets (backend `tickets` + `chats` tables). */
import { api } from './apiClient';

export interface SupportDepartment { id: number; name: string; description: string | null }
export interface SupportTicket {
  id: number; subject: string; status: string; department_id: number; store_id: number; store: string | null; created_at: string | null;
}

export const supportApi = {
  departments: () => api.get<{ data: SupportDepartment[] }>('/api/v1/support/departments').then((b) => b.data),
  createTicket: (input: { department_id: number; store_id: number; subject: string }) =>
    api.post<{ message: string; data: SupportTicket; already_open?: boolean }>('/api/v1/support/tickets', input),
};
