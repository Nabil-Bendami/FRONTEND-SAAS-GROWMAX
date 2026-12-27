export type ExtensionTarget = { page?: string; anchor?: string };

/** Destination of the primary CTA shown on every active extension detail page. */
export const extensionTargets: Record<string, ExtensionTarget> = {
  stock_intern: { page: 'stock' }, stock: { page: 'applications/shopify' }, loyalty: { page: 'orders' },
  credit: { anchor: 'extension-configuration' }, source_ads: { page: 'sources' }, is_invoice: { anchor: 'extension-configuration' },
  black_list: { anchor: 'extension-configuration' }, upsell: { anchor: 'extension-configuration' }, draft_shopify: { anchor: 'extension-configuration' },
  draft_orders_magikpage: { page: 'orders' }, alert: { anchor: 'extension-configuration' }, drafts: { page: 'orders' },
  whats_agent: { anchor: 'provider-connection' }, rating: { anchor: 'extension-configuration' }, return_option: { page: 'orders/returned' },
  expenses: { anchor: 'extension-configuration' }, whatsapp_cloud: { page: 'channels' }, pos: { page: 'orders/new' },
  meta_ads: { anchor: 'provider-connection' }, dispatch_percent: { anchor: 'extension-configuration' }, supplier: { page: 'stock' },
};
