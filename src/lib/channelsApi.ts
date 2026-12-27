import { api } from './apiClient';

// Contract of Admin\API\ChannelsController (GrowMax Connect channels).
export type ChannelKey = 'whatsapp' | 'instagram' | 'messenger';
export type ChannelDetails = {
  phone_number?: string | null; verified_name?: string | null; quality_rating?: string | null; phone_linked?: boolean;
  username?: string | null; page_name?: string | null; account_linked?: boolean; page_linked?: boolean;
  test_link?: string | null; templates_url?: string; template_create_url?: string;
};
export type ChannelStatus = {
  key: ChannelKey; status: string; connected: boolean; connected_at: string | null;
  webhook_subscribed: boolean; has_received_message: boolean; details: ChannelDetails; inbox_url: string;
};
export type ChannelsOverview = { project: { id: string; name: string }; can_manage: boolean; unassigned: number; inbox_url: string; channels: ChannelStatus[] };

const base = (store: string) => `/api/v1/workspace/projects/${encodeURIComponent(store)}/channels`;
export const channelsApi = {
  list: (store: string) => api.get<ChannelsOverview>(base(store)),
  connectUrl: (store: string, channel: ChannelKey) => api.get<{ url: string }>(`${base(store)}/${channel}/connect-url`),
  disconnect: (store: string, channel: ChannelKey) => api.post<ChannelsOverview>(`${base(store)}/${channel}/disconnect`, {}),
};

export type InboxConversation = {
  channel: 'whatsapp_cloud' | 'instagram' | 'messenger';
  channel_conversation_id: number;
  unified_id: string;
  display_name: string;
  display_subtitle: string | null;
  avatar_url: string | null;
  last_message: string | null;
  last_activity_at: string | null;
  unread_count: number;
  within_service_window: boolean;
};
export type InboxMessage = { id: number; direction: 'inbound' | 'outbound'; type: string; body: string | null; media_url?: string | null; created_at: string };
const inboxBase = (store: string) => `/api/v1/workspace/projects/${encodeURIComponent(store)}/inbox`;
export const inboxApi = {
  conversations: (store: string) => api.get<{ success: boolean; conversations: InboxConversation[] }>(`${inboxBase(store)}/conversations`),
  messages: (store: string, channel: string, conversation: number) => api.get<{ success: boolean; conversation: InboxConversation; messages: InboxMessage[] }>(`${inboxBase(store)}/${channel}/conversations/${conversation}/messages`),
  send: (store: string, channel: string, conversation: number, body: string) => api.post<{ success: boolean; message: InboxMessage }>(`${inboxBase(store)}/${channel}/conversations/${conversation}/messages`, { body }),
};

export type WhatsAppTemplate = {
  id: number; name: string; language: string; category: string; header_type: 'NONE' | 'TEXT' | null;
  header_text: string | null; body: string; footer_text: string | null; variables: Array<{ index: number; example: string }> | null;
  status: string; type: 'GENERAL' | 'NEW_CONVERSATION' | 'REOPEN'; updated_at: string;
};
export type WhatsAppTemplateInput = Pick<WhatsAppTemplate, 'name' | 'language' | 'header_type' | 'header_text' | 'body' | 'footer_text' | 'type'> & { variables?: Array<{ index: number; example: string }> };
const templatesBase = (store: string) => `/api/v1/workspace/projects/${encodeURIComponent(store)}/whatsapp-templates`;
export const whatsAppTemplatesApi = {
  list: (store: string) => api.get<{ project: { id: string; name: string }; can_manage: boolean; templates: WhatsAppTemplate[] }>(templatesBase(store)),
  save: (store: string, input: WhatsAppTemplateInput) => api.post<{ message: string; template: WhatsAppTemplate }>(templatesBase(store), input),
  submit: (store: string, input: WhatsAppTemplateInput) => api.post<{ message: string; template: WhatsAppTemplate }>(`${templatesBase(store)}/submit`, input),
  sync: (store: string) => api.post<{ message: string; templates: WhatsAppTemplate[] }>(`${templatesBase(store)}/sync`, {}),
  remove: (store: string, template: number) => api.delete<{ message: string }>(`${templatesBase(store)}/${template}`),
};

/** Copy shared with the legacy screens (resources/lang/fr). */
export const channelCopy: Record<ChannelKey, { name: string; title: string; connect: string; pitch: string; success: string; chat: string; alert: string; linked: string; waiting: string; disconnectTitle: string; connectedToast: string; failedToast: string }> = {
  whatsapp: {
    name: 'WhatsApp Business', title: 'WhatsApp Business', connect: 'Connecter un compte WhatsApp Business',
    pitch: 'Connectez directement votre propre compte WhatsApp Business depuis Meta — aucune configuration manuelle dans le tableau de bord Meta n’est nécessaire.',
    success: 'Votre compte WhatsApp Business Platform (API) a été connecté avec succès !',
    chat: 'Vous pouvez désormais envoyer et recevoir des messages sur ce numéro depuis votre boîte de réception.',
    alert: 'Vous pouvez répondre librement aux clients pendant 24 heures après leur premier message. Pour démarrer une nouvelle conversation ou répondre après ce délai, vous devrez utiliser un modèle de message approuvé.',
    linked: 'Numéro de téléphone connecté', waiting: 'En attente d’un numéro de téléphone.',
    disconnectTitle: 'Déconnecter ce numéro WhatsApp ?',
    connectedToast: 'Le compte WhatsApp Business a été connecté avec succès.', failedToast: 'Échec de la connexion du compte WhatsApp Business. Veuillez réessayer.',
  },
  instagram: {
    name: 'Instagram', title: 'Instagram', connect: 'Connecter un compte Instagram',
    pitch: 'Connectez directement votre propre compte Instagram professionnel depuis Meta — aucune configuration dans le tableau de bord Meta n’est nécessaire.',
    success: 'Votre compte Instagram a été connecté avec succès !',
    chat: 'Vous pouvez désormais envoyer et recevoir des messages sur ce compte depuis votre boîte de réception.',
    alert: 'Vous pouvez répondre librement aux clients pendant 24 heures après qu’ils vous ont envoyé un message. Pour démarrer une nouvelle conversation ou répondre une fois ce délai expiré, vous aurez besoin des balises de message (message tags).',
    linked: 'Compte Instagram lié', waiting: 'En attente d’un compte Instagram.',
    disconnectTitle: 'Déconnecter ce compte Instagram ?',
    connectedToast: 'Compte Instagram connecté avec succès.', failedToast: 'Échec de la connexion du compte Instagram. La Page Facebook choisie doit être liée à un compte Instagram professionnel.',
  },
  messenger: {
    name: 'Messenger', title: 'Messenger', connect: 'Connecter un compte Messenger',
    pitch: 'Connectez directement votre propre compte Messenger depuis Meta — aucune configuration manuelle dans le tableau de bord Meta n’est nécessaire.',
    success: 'Votre compte Messenger a été connecté avec succès !',
    chat: 'Vous pouvez désormais envoyer et recevoir des messages sur cette page depuis votre boîte de réception.',
    alert: 'Vous pouvez répondre librement aux clients pendant 24 heures après leur premier message.',
    linked: 'Page Facebook liée', waiting: 'En attente d’une page Facebook.',
    disconnectTitle: 'Déconnecter cette page Messenger ?',
    connectedToast: 'Le compte Messenger a été connecté avec succès.', failedToast: 'Échec de la connexion du compte Messenger. Veuillez réessayer.',
  },
};

/** What the channel card shows next to « Connecté — … » */
export const channelIdentity = (channel: ChannelStatus) => channel.details.phone_number || (channel.details.username ? `@${channel.details.username}` : null) || channel.details.page_name || null;
