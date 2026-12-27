export type Role = 'owner' | 'admin' | 'confirmation' | 'tracking' | 'finance' | 'driver';
export type OrderStatus = 'new' | 'no_answer' | 'busy' | 'call_later' | 'confirmed' | 'cancelled' | 'fake';
export type DeliveryStatus = 'pending' | 'scheduled' | 'delivered' | 'refused' | 'returned';

export interface Store {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  members: number;
  orders: number;
  color: string;
  logo?: string;
  email?: string;
  phone?: string;
  category?: string;
  country?: string;
  country_id?: number | null;
  currency?: string;
  created_at?: string | null;
  allowOpening?: boolean;
  fragileOrders?: boolean;
  allowProductTrial?: boolean;
  ticketThankYouText?: string;
  ticketLogo?: string;
  memberIds?: string[];
  credentialConfigured?: boolean;
}
export interface User { id: string; name: string; email: string; role: Role; online: boolean; paused: boolean; storeIds: string[] }
export interface OrderItem { id: string; name: string; variant?: string; quantity: number; unitPrice: number }
export interface Order { id: string; number: string; date: string; storeId: string; operatorId: string; customer: string; phone: string; city: string; address: string; items: OrderItem[]; total: number; status: OrderStatus; delivery: DeliveryStatus; carrier: string; tracking: string; note: string }
export interface Ticket { id: string; subject: string; storeId: string; department: string; priority: 'low' | 'medium' | 'high'; status: 'open' | 'waiting' | 'progress' | 'closed'; updatedAt: string }
export interface Course { id: string; title: string; category: string; videos: number; progress: number; duration: string }
