export const SITE_INFO = {
  brandName: import.meta.env.VITE_SITE_BRAND_NAME || 'Rede Brasil Ofertas',
  legalName: import.meta.env.VITE_SITE_LEGAL_NAME || 'RedeBrasilOfertas',
  supportEmail: import.meta.env.VITE_SITE_SUPPORT_EMAIL || '',
  supportPhone: import.meta.env.VITE_SITE_SUPPORT_PHONE || '',
  whatsappUrl: import.meta.env.VITE_SITE_WHATSAPP_URL || 'https://chat.whatsapp.com/HHPnQno4O251QjqNKf3Zsq?mode=gi_t',
  telegramUrl: import.meta.env.VITE_SITE_TELEGRAM_URL || '',
  whatsappHubPath: '/grupos',
  addressLine1: import.meta.env.VITE_SITE_ADDRESS_LINE1 || '',
  addressLine2: import.meta.env.VITE_SITE_ADDRESS_LINE2 || '',
  addressCityState: import.meta.env.VITE_SITE_ADDRESS_CITY_STATE || '',
  cnpj: import.meta.env.VITE_SITE_CNPJ || '',
  businessHours: import.meta.env.VITE_SITE_BUSINESS_HOURS || 'Seg a Sex, 9h as 18h',
};

export function formatAddress() {
  return [SITE_INFO.addressLine1, SITE_INFO.addressLine2, SITE_INFO.addressCityState]
    .filter(Boolean)
    .join(', ');
}
