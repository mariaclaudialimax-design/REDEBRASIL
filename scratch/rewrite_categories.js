import fs from 'node:fs';

const content = `export const CATEGORY_OPTIONS = [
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

const SOURCE_REQUIRES_INFERENCE = new Set(['Pet', 'Bebês', 'Pesca']);

const CATEGORY_ALIASES = new Map([
  ['eletronicos', 'Eletrônicos'],
  ['casa', 'Casa e Decoração'],
  ['decoracao', 'Casa e Decoração'],
  ['casa e decoracao', 'Casa e Decoração'],
  ['moda', 'Moda e Acessórios'],
  ['acessorios', 'Moda e Acessórios'],
  ['moda e acessorios', 'Moda e Acessórios'],
  ['beleza', 'Beleza e Saúde'],
  ['saude', 'Beleza e Saúde'],
  ['beleza e saude', 'Beleza e Saúde'],
  ['brinquedos', 'Brinquedos e Hobbies'],
  ['hobbies', 'Brinquedos e Hobbies'],
  ['brinquedos e hobbies', 'Brinquedos e Hobbies'],
  ['esportes', 'Esportes e Lazer'],
  ['lazer', 'Esportes e Lazer'],
  ['esportes e lazer', 'Esportes e Lazer'],
  ['automotivo', 'Automotivo'],
  ['bebes', 'Bebês'],
  ['pet', 'Pet'],
  ['pesca', 'Pesca'],
  ['alimentos', 'Alimentos e Bebidas'],
  ['bebidas', 'Alimentos e Bebidas'],
  ['alimentos e bebidas', 'Alimentos e Bebidas'],
]);

const CATEGORY_RULES = [
  {
    category: 'Eletrônicos',
    terms: [
      'celular', 'smartphone', 'iphone', 'samsung', 'xiaomi', 'motorola', 'fone',
      'headset', 'caixa de som', 'bluetooth', 'smartwatch', 'relogio inteligente',
      'tablet', 'ipad', 'notebook', 'laptop', 'computador', 'monitor', 'teclado',
      'mouse', 'gamer', 'console', 'playstation', 'xbox', 'nintendo', 'tv',
      'televisao', 'carregador', 'cabo usb', 'power bank', 'drone', 'camera',
    ],
  },
  {
    category: 'Casa e Decoração',
    terms: [
      'panela', 'frigideira', 'jogo de jantar', 'prato', 'copo', 'talher', 'faca',
      'organizad', 'caixa', 'cesto', 'cabide', 'prateleira', 'estante', 'mesa',
      'cadeira', 'sofa', 'poltrona', 'cama', 'colchao', 'travesseiro', 'jogo de cama',
      'toalha', 'cortina', 'tapete', 'quadro', 'espelho', 'luminaria', 'abajur',
      'ventilador', 'ar condicionado', 'aspirador', 'ferro de passar', 'batedeira',
      'liquidificador', 'air fryer', 'cafeteira', 'microondas', 'geladeira',
    ],
  },
  {
    category: 'Moda e Acessórios',
    terms: [
      'camiseta', 'camisa', 'blusa', 'regata', 'top', 'calca', 'jeans', 'short',
      'bermuda', 'saia', 'vestido', 'macacao', 'jaqueta', 'casaco', 'moletom',
      'tenis', 'sapato', 'sandalia', 'chinelo', 'bota', 'scarpin', 'bolsa',
      'mochila', 'carteira', 'cinto', 'oculos', 'relogio', 'joia', 'semijoia',
      'brinco', 'colar', 'pulseira', 'anel', 'lingerie', 'pijama', 'cueca',
    ],
  },
  {
    category: 'Beleza e Saúde',
    terms: [
      'perfume', 'colonia', 'body splash', 'maquiagem', 'batom', 'rimel', 'base',
      'shampoo', 'condicionador', 'mascara capilar', 'oleo', 'sabonete', 'hidratante',
      'protetor solar', 'skincare', 'serum', 'creme', 'escova de dente', 'barbeador',
      'suplemento', 'vitamina', 'whey', 'creatina', 'termogenico', 'colageno',
    ],
  },
  {
    category: 'Pet',
    terms: [
      'racao', 'petisco', 'coleira', 'guia', 'peitoral', 'caminha', 'casinha',
      'brinquedo pet', 'caixa de areia', 'tapete higienico', 'antipulga', 'vermifugo',
      'shampoo pet', 'escova pet', 'aquario', 'gaiola',
    ],
  },
  {
    category: 'Alimentos e Bebidas',
    terms: [
      'cafe', 'cha', 'bebida', 'vinho', 'cerveja', 'chocolate', 'snack', 'aliment',
      'comida', 'gourmet', 'doce', 'salgad', 'sal', 'acucar', 'arroz', 'feijao',
      'macarrao', 'massa', 'tempero', 'molho', 'azeite', 'vinagre', 'suco',
      'refrigerante', 'integral', 'cereal', 'xilitol', 'chia', 'proteina de soja',
    ],
  },
];

const PRIORITY_CATEGORY_PATTERNS = [
  {
    category: 'Moda e Acessórios',
    patterns: [
      /\\\\bmochila\\\\b/i,
      /\\\\bmochila escolar\\\\b/i,
      /\\\\bmochila feminina\\\\b/i,
      /\\\\bmochila masculina\\\\b/i,
      /\\\\bbolsa tiracolo\\\\b/i,
      /\\\\bbagagem de mao\\\\b/i,
      /\\\\bmocassim\\\\b/i,
    ],
  },
  {
    category: 'Automotivo',
    patterns: [
      /\\\\bporta[\\\\s-]?malas\\\\b/i,
      /\\\\borganizador de carro\\\\b/i,
      /\\\\borganizador para carro\\\\b/i,
      /\\\\bradio automotivo\\\\b/i,
      /\\\\bestereo automotivo\\\\b/i,
      /\\\\bmultimidia\\\\b/i,
      /\\\\bsom automotivo\\\\b/i,
      /\\\\bpainel do carro\\\\b/i,
      /\\\\bacessorios? de carro\\\\b/i,
      /\\\\bveiculo\\\\b/i,
      /\\\\bsuv\\\\b/i,
      /\\\\bcaminhao\\\\b/i,
      /\\\\bjeep\\\\b/i,
    ],
  },
  {
    category: 'Casa e Decoração',
    patterns: [
      /\\\\bpote[s]?\\\\s+hermetic/i,
      /\\\\bporta[\\\\s-]?tempero[s]?\\\\b/i,
      /\\\\bdispenser\\\\b/i,
      /\\\\bespelheira\\\\b/i,
      /\\\\bmesa dobravel\\\\b/i,
      /\\\\bmop\\\\b/i,
      /\\\\bluminaria\\\\b/i,
      /\\\\bporta detergente\\\\b/i,
      /\\\\btapete\\\\b/i,
      /\\\\bcortina\\\\b/i,
      /\\\\bprateleira\\\\b/i,
      /\\\\butensilios? de cozinha\\\\b/i,
      /\\\\bcozinha\\\\b/i,
      /\\\\bbanheiro\\\\b/i,
      /\\\\blavabo\\\\b/i,
    ],
  },
  {
    category: 'Beleza e Saúde',
    patterns: [
      /\\\\bperfume\\\\b/i,
      /\\\\bbody splash\\\\b/i,
      /\\\\besmalte\\\\b/i,
      /\\\\bunha[s]?\\\\b/i,
      /\\\\bdesodorante\\\\b/i,
      /\\\\bpedicure\\\\b/i,
      /\\\\bbase matte\\\\b/i,
      /\\\\bprancha de cabelo\\\\b/i,
      /\\\\boleo finalizador\\\\b/i,
      /\\\\bskincare\\\\b/i,
    ],
  },
  {
    category: 'Pet',
    patterns: [
      /\\\\bantipulga[s]?\\\\b/i,
      /\\\\bcarrapato[s]?\\\\b/i,
      /\\\\bsimparic\\\\b/i,
      /\\\\brevolution\\\\b/i,
      /\\\\bnexgard\\\\b/i,
      /\\\\bvermifug/i,
      /\\\\bcaes?\\\\b/i,
      /\\\\bgatos?\\\\b/i,
      /\\\\bpet shop\\\\b/i,
    ],
  },
  {
    category: 'Bebês',
    patterns: [
      /\\\\bbeb[eã] conforto\\\\b/i,
      /\\\\bcarrinho de beb[eã]\\\\b/i,
      /\\\\bcadeira de alimenta[cç][aã]o\\\\b/i,
      /\\\\bcadeirinha para auto\\\\b/i,
      /\\\\bbanheira de beb[eã]\\\\b/i,
      /\\\\brec[eã]m nascido\\\\b/i,
    ],
  },
];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\\\\u0300-\\\\u036f]/g, '')
    .replace(/[^\\\\w\\\\s]/g, ' ')
    .replace(/\\\\s+/g, ' ')
    .trim();
}

function termMatches(text, term) {
  const normalizedText = \\" \\" + normalizeText(text) + \\" \\";
  const normalizedTerm = normalizeText(term);
  if (!normalizedTerm) return false;

  if (normalizedTerm.includes(' ')) {
    return normalizedText.includes(\\" \\" + normalizedTerm + \\" \\") || normalizedText.includes(normalizedTerm);
  }

  if (normalizedTerm.length <= 4) {
    return normalizedText.includes(\\" \\" + normalizedTerm + \\" \\");
  }

  return normalizedText.includes(\\" \\" + normalizedTerm + \\" \\") || normalizedText.includes(normalizedTerm);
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
  const text = String(value || '').trim();
  if (!text) {
    return { category: null, score: 0, hits: 0 };
  }

  for (const rule of PRIORITY_CATEGORY_PATTERNS) {
    const hits = rule.patterns.reduce((count, pattern) => (pattern.test(text) ? count + 1 : count), 0);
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
  return inferCategoryFromText((product.name || '') + ' ' + (product.description || '') + ' ' + (product.platform || ''));
}

function hasStrongSignals(match = {}) {
  return Boolean(match?.category) && Number(match?.hits || 0) >= 2;
}

const SEGMENT_STRICT_HIT_RULES = new Map([
  ['pet', 2],
  ['bebes', 2],
  ['pesca', 2],
]);

export function getCategoryRoutingDecision({
  nativeCategory = null,
  aiCategory = null,
  inferredCategory = null,
  fallbackCategory = CATEGORY_DEFAULT,
} = {}) {
  const normalizedNative = normalizeCategory(nativeCategory);
  const normalizedAi = normalizeCategory(aiCategory);
  const normalizedInferred = normalizeCategory(inferredCategory?.category);

  const trustedNative =
    normalizedNative && SOURCE_REQUIRES_INFERENCE.has(normalizedNative)
      ? (normalizedInferred === normalizedNative && hasStrongSignals(inferredCategory) ? normalizedNative : null)
      : normalizedNative;

  const trustedAi =
    normalizedAi && SOURCE_REQUIRES_INFERENCE.has(normalizedAi)
      ? (normalizedInferred === normalizedAi && hasStrongSignals(inferredCategory) ? normalizedAi : null)
      : normalizedAi;

  const inferredHits = Number(inferredCategory?.hits || 0);
  const nativeIsSports = normalizeText(normalizedNative) === normalizeText('Esportes e Lazer');
  const inferredDisagrees = normalizedInferred && normalizedInferred !== normalizedNative;
  const inferredWins =
    inferredDisagrees && (hasStrongSignals(inferredCategory) || (nativeIsSports && inferredHits >= 1));

  const finalCategory =
    (inferredWins ? normalizedInferred : null) ||
    trustedNative ||
    trustedAi ||
    normalizedInferred ||
    normalizeCategory(fallbackCategory) ||
    CATEGORY_DEFAULT;

  const strictMinHits = SEGMENT_STRICT_HIT_RULES.get(normalizeText(finalCategory)) || 1;
  const strongAgreement =
    normalizedInferred &&
    normalizedInferred === finalCategory &&
    Number(inferredCategory?.hits || 0) >= strictMinHits;
  const supportedBySource =
    (trustedNative && trustedNative === finalCategory) ||
    (trustedAi && trustedAi === finalCategory);

  return {
    finalCategory,
    segmentCategory:
      strongAgreement || (supportedBySource && Number(inferredCategory?.hits || 0) >= 2)
        ? finalCategory
        : null,
    confidence: strongAgreement ? 'strong' : supportedBySource ? 'medium' : 'weak',
    inferredCategory: normalizedInferred,
    inferredHits: Number(inferredCategory?.hits || 0),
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

  const text = (product.name || '') + ' ' + (product.description || '') + ' ' + (product.platform || '');
  const inferred = inferCategoryWithScore(text);
  if (!inferred.category) return false;

  return inferred.hits >= minHits && inferred.category !== current;
}
\`;

fs.writeFileSync('functions/api/category-utils.js', content, 'utf8');
console.log('Successfully rewrote category-utils.js with correct encoding.');
