export const CATEGORY_OPTIONS = [
  'Eletrônicos',
  'Casa e Decoração',
  'Moda e Acessórios',
  'Beleza e Saúde',
  'Brinquedos e Hobbies',
  'Esportes e Lazer',
  'Automotivo',
  'Bebês',
  'Alimentos e Bebidas',
];

export const CATEGORY_DEFAULT = 'Eletrônicos';
export const CATEGORY_PROMPT = CATEGORY_OPTIONS.join('|');

const CATEGORY_ALIASES = new Map([
  ['eletronicos', 'Eletrônicos'],
  ['eletrônicos', 'Eletrônicos'],
  ['electronicos', 'Eletrônicos'],
  ['casa', 'Casa e Decoração'],
  ['casa e decoração', 'Casa e Decoração'],
  ['casa e decoracao', 'Casa e Decoração'],
  ['decoração', 'Casa e Decoração'],
  ['decoracao', 'Casa e Decoração'],
  ['moda', 'Moda e Acessórios'],
  ['moda e acessórios', 'Moda e Acessórios'],
  ['moda e acessorios', 'Moda e Acessórios'],
  ['beleza', 'Beleza e Saúde'],
  ['beleza e saúde', 'Beleza e Saúde'],
  ['beleza e saude', 'Beleza e Saúde'],
  ['brinquedos', 'Brinquedos e Hobbies'],
  ['brinquedos e hobbies', 'Brinquedos e Hobbies'],
  ['esportes', 'Esportes e Lazer'],
  ['esportes e lazer', 'Esportes e Lazer'],
  ['automotivo', 'Automotivo'],
  ['bebes', 'Bebês'],
  ['bebês', 'Bebês'],
  ['alimentos', 'Alimentos e Bebidas'],
  ['alimentos e bebidas', 'Alimentos e Bebidas'],
]);

const CATEGORY_RULES = [
  {
    category: 'Eletrônicos',
    terms: [
      'celular', 'smartphone', 'iphone', 'android', 'tablet', 'notebook', 'laptop',
      'tv', 'televis', 'monitor', 'fone', 'headphone', 'earbud', 'bluetooth', 'cabo',
      'carregador', 'usb', 'roteador', 'mouse', 'teclado', 'camera', 'câmera',
      'camera', 'console', 'playstation', 'xbox', 'switch', 'gadgets', 'eletronic',
      'eletrônico', 'eletronico'
    ],
  },
  {
    category: 'Casa e Decoração',
    terms: [
      'casa', 'cozinha', 'decor', 'decoração', 'decoracao', 'quarto', 'banheiro',
      'organizador', 'utensil', 'mesa', 'cadeira', 'cortina', 'tapete', 'lumin',
      'ventilador', 'ar condicionado', 'air fryer', 'panela', 'jogo de cama',
      'seladora', 'embalagem', 'hermetico', 'marmita', 'suporte', 'porta',
      'prateleira', 'almofada', 'travesseiro', 'lenÃ§ol', 'lencol'
    ],
  },
  {
    category: 'Moda e Acessórios',
    terms: [
      'camiseta', 'camisa', 'vestido', 'calça', 'calca', 'short', 'saia', 'blusa',
      'mochila', 'bolsa', 'sapato', 'tênis', 'tenis', 'roupa', 'roupas', 'moda',
      'acessório', 'acessorio', 'óculos', 'oculos', 'relógio', 'relogio', 'joia'
    ],
  },
  {
    category: 'Beleza e Saúde',
    terms: [
      'beleza', 'saude', 'saúde', 'skincare', 'pele', 'cabelo', 'shampoo',
      'condicionador', 'perfume', 'maquiagem', 'creme', 'protetor solar', 'barba',
      'escova', 'hidrat', 'bem estar', 'bem-estar', 'suplemento', 'vitamina',
      'anti pulga', 'antipulga', 'carrapato', 'pet', 'petshop', 'veterin',
      'cachorro', 'gato'
    ],
  },
  {
    category: 'Brinquedos e Hobbies',
    terms: [
      'brinquedo', 'boneca', 'lego', 'pelúcia', 'pelucia', 'jogo', 'tabuleiro',
      'puzzle', 'quebra cabeça', 'quebra-cabeça', 'hobby', 'colecion', 'kidz'
    ],
  },
  {
    category: 'Esportes e Lazer',
    terms: [
      'esporte', 'academia', 'fitness', 'muscul', 'corrida', 'bike', 'bicicleta',
      'futebol', 'bolsa térmica', 'bola', 'camping', 'trilha', 'lazer', 'natação'
    ],
  },
  {
    category: 'Automotivo',
    terms: [
      'carro', 'moto', 'automot', 'veículo', 'veiculo', 'pneu', 'retrovisor',
      'volante', 'capa de banco', 'som automotivo', 'óleo', 'oleo'
    ],
  },
  {
    category: 'Bebês',
    terms: [
      'bebê', 'bebe', 'infantil', 'fralda', 'mamadeira', 'chupeta', 'berço',
      'berco', 'carrinho de bebê', 'carrinho de bebe'
    ],
  },
  {
    category: 'Alimentos e Bebidas',
    terms: [
      'café', 'cafe', 'chá', 'cha', 'bebida', 'vinho', 'cerveja', 'chocolate',
      'snack', 'snacks', 'aliment', 'comida', 'gourmet', 'doce', 'salgad',
      'sal', 'aÃ§ucar', 'acucar', 'arroz', 'feijao', 'feijÃ£o', 'macarrao', 'massa',
      'tempero', 'molho', 'azeite', 'oleo', 'Ã³leo', 'vinagre', 'suco', 'refrigerante',
      'integral', 'moi', 'moido', 'moÃ­do', 'grao', 'grÃ£o', 'cereal'
    ],
  },
];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function termMatches(text, term) {
  const normalizedText = ` ${normalizeText(text)} `;
  const normalizedTerm = normalizeText(term);
  if (!normalizedTerm) return false;

  // Frases compostas podem usar busca direta.
  if (normalizedTerm.includes(' ')) {
    return normalizedText.includes(` ${normalizedTerm} `) || normalizedText.includes(normalizedTerm);
  }

  // Termos curtos devem casar por palavra inteira para evitar falso positivo.
  if (normalizedTerm.length <= 4) {
    return normalizedText.includes(` ${normalizedTerm} `);
  }

  // Termos longos aceitam prefixo/pedaço para capturar variações.
  return normalizedText.includes(` ${normalizedTerm} `) || normalizedText.includes(normalizedTerm);
}

export function normalizeCategory(value) {
  const normalized = normalizeText(value);
  if (!normalized) return null;

  if (CATEGORY_ALIASES.has(normalized)) {
    return CATEGORY_ALIASES.get(normalized);
  }

  for (const category of CATEGORY_OPTIONS) {
    const canonical = normalizeText(category);
    if (normalized === canonical || normalized.includes(canonical)) {
      return category;
    }
  }

  return null;
}

export function inferCategoryFromText(value) {
  const text = value;
  if (!text) return null;

  for (const rule of CATEGORY_RULES) {
    if (rule.terms.some((term) => termMatches(text, term))) {
      return rule.category;
    }
  }

  return null;
}

export function inferCategoryFromProduct(product = {}) {
  return inferCategoryFromText(
    `${product.name || ''} ${product.description || ''} ${product.platform || ''}`
  );
}

export function inferCategoryWithScore(value) {
  const text = value;
  if (!text) {
    return { category: null, score: 0, hits: 0 };
  }

  let winner = null;

  for (const rule of CATEGORY_RULES) {
    const hits = rule.terms.reduce((count, term) => {
      return termMatches(text, term) ? count + 1 : count;
    }, 0);

    if (!winner || hits > winner.hits) {
      winner = { category: rule.category, hits };
    }
  }

  if (!winner || winner.hits <= 0) {
    return { category: null, score: 0, hits: 0 };
  }

  return {
    category: winner.category,
    hits: winner.hits,
    score: Math.min(1, winner.hits / 4),
  };
}

export function resolveCategory(product = {}) {
  const normalized = normalizeCategory(product.category);
  if (normalized) return normalized;

  const inferred = inferCategoryFromProduct(product);

  return inferred || CATEGORY_DEFAULT;
}

export function isCategoryValid(value) {
  return !!normalizeCategory(value);
}

export function needsCategoryBackfill(value) {
  const normalized = normalizeText(value);
  const canonical = normalizeCategory(value);
  if (!normalized || normalized === 'geral') return true;
  if (!canonical) return true;
  return normalizeText(canonical) !== normalized;
}

export function isLikelyMisclassified(product = {}, minHits = 2) {
  const current = normalizeCategory(product.category);
  if (!current) return true;

  const text = `${product.name || ''} ${product.description || ''} ${product.platform || ''}`;
  const inferred = inferCategoryWithScore(text);
  if (!inferred.category) return false;

  return inferred.hits >= minHits && inferred.category !== current;
}
