export const PRODUCT_CATEGORIES = [
  'Eletrônicos',
  'Casa e Decoração',
  'Moda e Acessórios',
  'Beleza e Saúde',
  'Brinquedos e Hobbies',
  'Esportes e Lazer',
  'Automotivo',
  'Bebês',
  'Alimentos e Bebidas',
] as const;

export type ProductCategory = typeof PRODUCT_CATEGORIES[number];

const CATEGORY_SLUGS: Record<string, ProductCategory> = {
  eletronicos: 'Eletrônicos',
  eletronico: 'Eletrônicos',
  eletronicoos: 'Eletrônicos',
  eletrnicos: 'Eletrônicos',
  casa: 'Casa e Decoração',
  decoracao: 'Casa e Decoração',
  'casa-e-decoracao': 'Casa e Decoração',
  'casa-e-decoraao': 'Casa e Decoração',
  'casa-e-decorao': 'Casa e Decoração',
  moda: 'Moda e Acessórios',
  acessorios: 'Moda e Acessórios',
  'moda-e-acessorios': 'Moda e Acessórios',
  'moda-e-acessrios': 'Moda e Acessórios',
  beleza: 'Beleza e Saúde',
  saude: 'Beleza e Saúde',
  'beleza-e-saude': 'Beleza e Saúde',
  'beleza-e-sa-de': 'Beleza e Saúde',
  'beleza-e-sade': 'Beleza e Saúde',
  brinquedos: 'Brinquedos e Hobbies',
  'brinquedos-e-hobbies': 'Brinquedos e Hobbies',
  esportes: 'Esportes e Lazer',
  'esportes-e-lazer': 'Esportes e Lazer',
  automotivo: 'Automotivo',
  bebes: 'Bebês',
  bebs: 'Bebês',
  'alimentos-e-bebidas': 'Alimentos e Bebidas',
};

function normalizeLegacyText(value: string): string {
  return String(value || '')
    .replace(/Ã¡/g, 'á')
    .replace(/Ãà/g, 'à')
    .replace(/Ã¢/g, 'â')
    .replace(/Ã£/g, 'ã')
    .replace(/Ã©/g, 'é')
    .replace(/Ãê/g, 'ê')
    .replace(/Ãí/g, 'í')
    .replace(/Ã³/g, 'ó')
    .replace(/Ã´/g, 'ô')
    .replace(/Ãµ/g, 'õ')
    .replace(/Ãº/g, 'ú')
    .replace(/Ã§/g, 'ç')
    .replace(/Ã‰/g, 'É')
    .replace(/Ã“/g, 'Ó')
    .replace(/Ã‡/g, 'Ç');
}

export function slugifyCategory(category: string): string {
  return String(category || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' e ')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function getCanonicalCategory(input?: string | null): ProductCategory | null {
  if (!input) return null;

  const repaired = normalizeLegacyText(String(input).trim());
  const normalized = repaired.toLowerCase();
  if (CATEGORY_SLUGS[normalized]) return CATEGORY_SLUGS[normalized];

  const slug = slugifyCategory(repaired);
  if (CATEGORY_SLUGS[slug]) return CATEGORY_SLUGS[slug];

  const direct = PRODUCT_CATEGORIES.find(
    (category) => slugifyCategory(category) === slug || category.toLowerCase() === normalized,
  );

  return direct || null;
}

export function getCategorySlug(category: string): string {
  const canonical = getCanonicalCategory(category) || category;
  return slugifyCategory(canonical);
}

export function getDisplayCategory(input?: string | null): string | null {
  if (!input) return null;
  const canonical = getCanonicalCategory(input);
  if (canonical) return canonical;
  return normalizeLegacyText(String(input).trim()) || null;
}

export function getCategoryDisplayDescription(category: ProductCategory): string {
  const descriptions: Record<ProductCategory, string> = {
    'Eletrônicos': 'Celulares, acessórios, gadgets e tecnologia com alto potencial de interesse e busca.',
    'Casa e Decoração': 'Produtos para casa, organização, cozinha e itens de decoração que puxam compra recorrente.',
    'Moda e Acessórios': 'Roupas, bolsas, calçados e acessórios com apelo visual forte e compra por impulso.',
    'Beleza e Saúde': 'Skincare, cabelo, perfumes e autocuidado com boa recorrência e CTR visual.',
    'Brinquedos e Hobbies': 'Opções para presentes, lazer e hobby, ideais para datas sazonais e vitrines.',
    'Esportes e Lazer': 'Itens fitness, esporte e aventura com busca sazonal e ticket variado.',
    Automotivo: 'Acessórios e utilidades para carro e moto com intenção de compra prática.',
    'Bebês': 'Produtos infantis e de cuidados com grande apelo de necessidade e confiança.',
    'Alimentos e Bebidas': 'Gourmet, snacks e bebidas com forte apelo promocional e recompra.',
  };

  return descriptions[category];
}
