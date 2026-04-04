export const CATEGORY_OPTIONS = [
  'Eletrônicos',
  'Casa e Decoração',
  'Moda e Acessórios',
  'Beleza e Saúde',
  'Brinquedos e Hobbies',
  'Esportes e Lazer',
  'Automotivo',
  'Bebês',
  'Pet',
  'Pesca',
  'Alimentos e Bebidas',
];

export const CATEGORY_DEFAULT = 'Eletrônicos';
export const CATEGORY_PROMPT = CATEGORY_OPTIONS.join('|');

const CATEGORY_ALIASES = new Map([
  ['eletronicos', 'Eletrônicos'],
  ['electronicos', 'Eletrônicos'],
  ['casa', 'Casa e Decoração'],
  ['casa e decoracao', 'Casa e Decoração'],
  ['decoracao', 'Casa e Decoração'],
  ['moda', 'Moda e Acessórios'],
  ['moda e acessorios', 'Moda e Acessórios'],
  ['beleza', 'Beleza e Saúde'],
  ['beleza e saude', 'Beleza e Saúde'],
  ['brinquedos', 'Brinquedos e Hobbies'],
  ['brinquedos e hobbies', 'Brinquedos e Hobbies'],
  ['esportes', 'Esportes e Lazer'],
  ['esportes e lazer', 'Esportes e Lazer'],
  ['automotivo', 'Automotivo'],
  ['bebes', 'Bebês'],
  ['pet', 'Pet'],
  ['pesca', 'Pesca'],
  ['alimentos', 'Alimentos e Bebidas'],
  ['alimentos e bebidas', 'Alimentos e Bebidas'],
]);

const CATEGORY_RULES = [
  {
    category: 'Eletrônicos',
    terms: [
      'celular', 'smartphone', 'iphone', 'android', 'tablet', 'notebook', 'laptop',
      'tv', 'televis', 'monitor', 'fone', 'headphone', 'earbud', 'bluetooth', 'cabo',
      'carregador', 'usb', 'roteador', 'mouse', 'teclado', 'camera',
      'console', 'playstation', 'xbox', 'switch', 'gadget', 'eletronico',
      'pendrive', 'ssd', 'hd', 'micro sd', 'cartao de memoria', 'smartwatch',
    ],
  },
  {
    category: 'Casa e Decoração',
    terms: [
      'casa', 'cozinha', 'decor', 'decoracao', 'quarto', 'banheiro',
      'organizador', 'utensil', 'utensilio', 'utensilios', 'mesa', 'cadeira', 'cortina',
      'tapete', 'lumin', 'ventilador', 'ar condicionado', 'air fryer', 'panela',
      'jogo de cama', 'seladora', 'embalagem', 'hermetico', 'marmita', 'suporte',
      'porta', 'prateleira', 'almofada', 'travesseiro', 'lencol',
      'faca', 'facas', 'tabua', 'colher', 'garfo', 'espatula',
      'concha', 'escorredor', 'cozedor', 'ovos', 'kit de facas', 'silicone',
      'talher', 'talheres',
    ],
  },
  {
    category: 'Moda e Acessórios',
    terms: [
      'camiseta', 'camisa', 'vestido', 'calca', 'short', 'saia', 'blusa',
      'mochila', 'bolsa', 'sapato', 'tenis', 'roupa', 'roupas', 'moda',
      'acessorio', 'oculos', 'joia', 'cropped', 'top feminino', 'blusa feminina',
    ],
  },
  {
    category: 'Beleza e Saúde',
    terms: [
      'beleza', 'saude', 'skincare', 'pele', 'cabelo', 'shampoo',
      'condicionador', 'perfume', 'maquiagem', 'creme', 'protetor solar', 'barba',
      'escova', 'hidrat', 'bem estar', 'vitamina',
      'rosa mosqueta', 'oleo essencial', 'oleo de banho', 'olheiras', 'rugas',
      'sabonete liquido', 'body splash', 'desodorante corporal', 'colonia',
      'esmalte', 'unha', 'unhas', 'pedicure', 'lixa pe', 'calos',
      'pressao arterial', 'termometro', 'oximetro', 'glicemia', 'base matte',
    ],
  },
  {
    category: 'Brinquedos e Hobbies',
    terms: [
      'brinquedo', 'boneca', 'lego', 'pelucia', 'jogo', 'tabuleiro',
      'puzzle', 'quebra cabeca', 'hobby', 'colecion', 'kidz',
      'biscuit', 'artesanato', 'massa de biscuit', 'miniatura',
    ],
  },
  {
    category: 'Esportes e Lazer',
    terms: [
      'esporte', 'academia', 'fitness', 'muscul', 'corrida', 'bike', 'bicicleta',
      'futebol', 'bolsa termica', 'bola', 'camping', 'trilha', 'lazer', 'natacao',
      'dry fit', 'esportiva', 'treino', 'crossfit', 'regata academia',
      'short fitness', 'bermuda academia', 'meia academia', 'legging academia',
      'top academia', 'whey', 'whey protein', 'creatina', 'pre treino',
      'pre-treino', 'bcaa', 'hipercalorico', 'hipercalórico', 'coqueteleira',
      'suplemento',
    ],
  },
  {
    category: 'Automotivo',
    terms: [
      'carro', 'moto', 'automot', 'veiculo', 'pneu', 'retrovisor',
      'volante', 'capa de banco', 'som automotivo', 'capacete',
      'intercomunicador para moto', 'intercomunicador moto', 'moto bluetooth',
      'fiat', 'uno', 'palio', 'siena', 'doblo', 'fiorino', 'calota',
      'radiador', 'arrefecimento', 'parabrisa', 'para brisa',
    ],
  },
  {
    category: 'Bebês',
    terms: [
      'bebe', 'infantil', 'fralda', 'mamadeira', 'chupeta', 'berco',
      'carrinho de bebe', 'recem nascido',
    ],
  },
  {
    category: 'Pet',
    terms: [
      'pet', 'caes', 'cachorro', 'gato', 'gatos', 'racao', 'ração', 'coleira',
      'areia higienica', 'areia higiênica', 'petisco', 'brinquedo pet', 'comedouro',
      'bebedouro pet', 'anti pulga', 'antipulga',
    ],
  },
  {
    category: 'Pesca',
    terms: [
      'pesca', 'vara de pesca', 'molinete', 'carretilha', 'anzol', 'isca',
      'linha de pesca', 'boia de pesca', 'caixa de pesca', 'acessorios de pesca',
      'acessórios de pesca',
    ],
  },
  {
    category: 'Alimentos e Bebidas',
    terms: [
      'cafe', 'cha', 'bebida', 'vinho', 'cerveja', 'chocolate',
      'snack', 'aliment', 'comida', 'gourmet', 'doce', 'salgad',
      'sal', 'acucar', 'arroz', 'feijao', 'macarrao', 'massa',
      'tempero', 'molho', 'azeite', 'oleo de coco', 'extra virgem',
      'vinagre', 'suco', 'refrigerante', 'integral', 'moido', 'grao',
      'cereal', 'xilitol', 'xylitol', 'chia', 'proteina de soja',
    ],
  },
];

const PRIORITY_CATEGORY_PATTERNS = [
  {
    category: 'Automotivo',
    patterns: [/\bfiat\b/i, /\buno\b/i, /\bpalio\b/i, /\bsiena\b/i, /\bdoblo\b/i, /\bfiorino\b/i, /\bcalota\b/i, /\bradiador\b/i, /\barrefecimento\b/i, /\bpara[\s-]?brisa\b/i],
  },
  {
    category: 'Pet',
    patterns: [/\bantipulga[s]?\b/i, /\bcarrapato[s]?\b/i, /\bsimparic\b/i, /\brevolution\b/i, /\bnexgard\b/i, /\bvermifug/i],
  },
  {
    category: 'Beleza e SaÃºde',
    patterns: [/\bbody splash\b/i, /\bbase matte\b/i, /\besmalte\b/i, /\bunha[s]?\b/i, /\bdesodorante corporal\b/i, /\bpedicure\b/i, /\bcalo[s]?\b/i, /\bpressao arterial\b/i],
  },
  {
    category: 'Moda e AcessÃ³rios',
    patterns: [/\bhavaianas?\b/i, /\bchinelo\b/i, /\bsandalia\b/i],
  },
  {
    category: 'Casa e DecoraÃ§Ã£o',
    patterns: [/\bmop\b/i, /\bbalde\b/i, /\bcentrifuga\b/i, /\bmaquina de lavar\b/i, /\blavar roupa\b/i, /\bkit de limpeza\b/i, /\bcanfora\b/i],
  },
  {
    category: 'Alimentos e Bebidas',
    patterns: [/\bchia\b/i, /\bproteina de soja\b/i, /\bsemente de chia\b/i],
  },
  {
    category: 'Brinquedos e Hobbies',
    patterns: [/\bbiscuit\b/i, /\bartesanato\b/i],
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

  if (normalizedTerm.includes(' ')) {
    return normalizedText.includes(` ${normalizedTerm} `) || normalizedText.includes(normalizedTerm);
  }

  if (normalizedTerm.length <= 4) {
    return normalizedText.includes(` ${normalizedTerm} `);
  }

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

export function inferCategoryWithScore(value) {
  const text = value;
  if (!text) {
    return { category: null, score: 0, hits: 0 };
  }

  for (const rule of PRIORITY_CATEGORY_PATTERNS) {
    const hits = rule.patterns.reduce((count, pattern) => (pattern.test(String(text || '')) ? count + 1 : count), 0);
    if (hits > 0) {
      return {
        category: rule.category,
        hits: Math.max(2, hits + 1),
        score: 1,
      };
    }
  }

  let winner = null;

  for (const rule of CATEGORY_RULES) {
    const hits = rule.terms.reduce((count, term) => (termMatches(text, term) ? count + 1 : count), 0);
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

export function inferCategoryFromText(value) {
  return inferCategoryWithScore(value).category;
}

export function inferCategoryFromProduct(product = {}) {
  return inferCategoryFromText(`${product.name || ''} ${product.description || ''} ${product.platform || ''}`);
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
