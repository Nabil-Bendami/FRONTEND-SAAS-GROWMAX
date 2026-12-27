import { API_BASE, getToken } from './apiClient';
import i18n from '../i18n';

export function orderContactLinks(phone: string, country = '') {
  const clean = phone.replace(/[^\d+]/g, '');
  const digits = clean.replace(/\D/g, '');
  const dialCodes: Record<string, string> = { maroc: '212', morocco: '212', ma: '212', المغرب: '212', france: '33', fr: '33', algérie: '213', algeria: '213', dz: '213', tunisie: '216', tunisia: '216', tn: '216' };
  const dialCode = dialCodes[country.trim().toLowerCase()];
  let international = clean.startsWith('+') ? digits : digits.startsWith('00') ? digits.slice(2) : !digits.startsWith('0') && digits.length >= 11 ? digits : '';
  if (!international && dialCode && digits.startsWith('0')) international = dialCode + digits.slice(1);
  return {
    call: digits.length >= 8 ? `tel:${clean.startsWith('+') ? '+' : ''}${digits}` : null,
    whatsapp: international.length >= 8 && international.length <= 15 ? `https://wa.me/${international}` : null,
  };
}

export async function downloadOrder(id: string, format: 'csv' | 'xlsx') {
  const token = getToken();
  const response = await fetch(`${API_BASE}/api/v1/orders/${encodeURIComponent(id)}/export/${format}`, {
    headers: { Accept: 'application/octet-stream', Authorization: `Bearer ${token}`, 'X-Authorization': `Bearer ${token}`, 'Accept-Language': i18n.language },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || i18n.t('seller.orderActions.exportFailed', { defaultValue: 'Export impossible. Réessayez.' }));
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = `order-${id}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
