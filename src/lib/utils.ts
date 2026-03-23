/**
 * Limpa títulos poluídos da Shopee e Marketplace
 */
export function cleanProductTitle(title: string): string {
  if (!title) return '';

  return title
    .replace(/[^\w\sà-úÀ-Ú-]/gi, '') // Remove emojis e símbolos especiais
    .replace(/(promoção|oferta|queima de estoque|barato|original|novo|2023|2024|2025|estoque|enviado)/gi, '') // Remove palavras de marketing comum
    .replace(/\s+/g, ' ') // Remove espaços duplos
    .trim()
    .split(' ')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()) // Capitaliza corretamente
    .join(' ');
}
