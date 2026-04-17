import { PRODUCT_CATEGORIES, getCategorySlug } from './categories';

export interface CategoryFaqItem {
  question: string;
  answer: string;
}

export interface CategoryGuideIntent {
  label: string;
  search: string;
}

const CATEGORY_FAQ_BY_KEY: Record<string, CategoryFaqItem[]> = {
  eletronicos: [
    {
      question: 'Como escolher eletronicos com melhor custo-beneficio?',
      answer: 'Compare faixa de preco, reputacao da loja e historico de desconto antes de fechar a compra.',
    },
    {
      question: 'Vale esperar por novas promocoes em eletronicos?',
      answer: 'Sim. Eletronicos tendem a variar bastante de preco, entao monitorar ofertas pode gerar boa economia.',
    },
  ],
  'casa e decoracao': [
    {
      question: 'Quais itens de casa mais entram em promocao?',
      answer: 'Organizacao, cozinha e decoracao costumam ter alta rotacao de ofertas durante o mes.',
    },
    {
      question: 'Como evitar compra por impulso para casa?',
      answer: 'Defina prioridade por necessidade e compare itens similares por material, tamanho e avaliacao.',
    },
  ],
  'moda e acessorios': [
    {
      question: 'Como achar moda barata sem perder qualidade?',
      answer: 'Filtre por modelos recorrentes, veja fotos reais e compare composicao do tecido.',
    },
    {
      question: 'Cupom funciona bem para moda?',
      answer: 'Sim. Moda costuma combinar desconto de vitrine com cupom, aumentando a economia total.',
    },
  ],
  'beleza e saude': [
    {
      question: 'Quais produtos de beleza tem maior recorrencia de desconto?',
      answer: 'Skincare, cabelo e perfumaria aparecem com frequencia em campanhas e datas sazonais.',
    },
    {
      question: 'Como comprar beleza online com seguranca?',
      answer: 'Priorize lojas confiaveis, confira validade e desconfie de preco muito abaixo da media.',
    },
  ],
  'brinquedos e hobbies': [
    {
      question: 'Quando aparecem melhores ofertas de brinquedos?',
      answer: 'Perto de datas comemorativas e em trocas de estacao costuma haver mais promocao.',
    },
    {
      question: 'Como escolher brinquedo por faixa etaria?',
      answer: 'Sempre confira faixa recomendada, material e objetivo pedagogico do produto.',
    },
  ],
  'esportes e lazer': [
    {
      question: 'Vale comprar equipamento esportivo em oferta?',
      answer: 'Sim, desde que voce valide tamanho, material e nivel de uso para nao errar na compra.',
    },
    {
      question: 'Como montar kit basico de esporte economizando?',
      answer: 'Comece por itens essenciais e compare marcas por durabilidade e avaliacao real.',
    },
  ],
  automotivo: [
    {
      question: 'Como escolher acessorios automotivos com bom preco?',
      answer: 'Verifique compatibilidade com o veiculo e priorize marcas com boas avaliacoes.',
    },
    {
      question: 'Automotivo tem sazonalidade de oferta?',
      answer: 'Sim, principalmente em campanhas mensais e datas comerciais de alto volume.',
    },
  ],
  bebes: [
    {
      question: 'Como economizar em produtos para bebes?',
      answer: 'Foque em itens de uso recorrente e acompanhe kits promocionais com frete vantajoso.',
    },
    {
      question: 'O que priorizar ao comparar produtos infantis?',
      answer: 'Seguranca, certificacoes e qualidade do material devem vir antes do preco.',
    },
  ],
  'alimentos e bebidas': [
    {
      question: 'Quais alimentos entram mais em oferta?',
      answer: 'Itens de recompra frequente e kits promocionais costumam ter maior recorrencia de desconto.',
    },
    {
      question: 'Como aproveitar ofertas sem desperdicio?',
      answer: 'Compre volume apenas do que tem alto giro no consumo da casa.',
    },
  ],
};

const CATEGORY_GUIDES_BY_KEY: Record<string, CategoryGuideIntent[]> = {
  eletronicos: [
    { label: 'Celular custo-beneficio', search: 'celular custo beneficio' },
    { label: 'Fone bluetooth barato', search: 'fone bluetooth barato' },
    { label: 'Smartwatch promocao', search: 'smartwatch promocao' },
  ],
  'casa e decoracao': [
    { label: 'Organizacao de cozinha', search: 'organizacao cozinha' },
    { label: 'Decoracao barata', search: 'decoracao barata' },
    { label: 'Utensilios essenciais', search: 'utensilios cozinha' },
  ],
  'moda e acessorios': [
    { label: 'Tenis em oferta', search: 'tenis promocao' },
    { label: 'Bolsa feminina', search: 'bolsa feminina' },
    { label: 'Relogio masculino', search: 'relogio masculino' },
  ],
  'beleza e saude': [
    { label: 'Skincare barato', search: 'skincare barato' },
    { label: 'Perfume promocao', search: 'perfume promocao' },
    { label: 'Cabelo tratamento', search: 'tratamento cabelo' },
  ],
  'brinquedos e hobbies': [
    { label: 'Brinquedo educativo', search: 'brinquedo educativo' },
    { label: 'Lego promocao', search: 'lego promocao' },
    { label: 'Presente infantil', search: 'presente infantil' },
  ],
  'esportes e lazer': [
    { label: 'Kit academia', search: 'kit academia' },
    { label: 'Corrida iniciantes', search: 'corrida iniciantes' },
    { label: 'Bike acessorios', search: 'bike acessorios' },
  ],
  automotivo: [
    { label: 'Acessorios carro', search: 'acessorios carro' },
    { label: 'Som automotivo', search: 'som automotivo' },
    { label: 'Limpeza automotiva', search: 'limpeza automotiva' },
  ],
  bebes: [
    { label: 'Kit recem-nascido', search: 'kit recem nascido' },
    { label: 'Higiene bebe', search: 'higiene bebe' },
    { label: 'Carrinho promocao', search: 'carrinho bebe promocao' },
  ],
  'alimentos e bebidas': [
    { label: 'Cafe em oferta', search: 'cafe oferta' },
    { label: 'Snacks promocao', search: 'snacks promocao' },
    { label: 'Kit gourmet', search: 'kit gourmet' },
  ],
};

function normalize(input: string | null | undefined) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function categoryKey(input: string | null | undefined) {
  const normalized = normalize(input);
  if (normalized.includes('eletr')) return 'eletronicos';
  if (normalized.includes('casa') || normalized.includes('decor')) return 'casa e decoracao';
  if (normalized.includes('moda') || normalized.includes('acessor')) return 'moda e acessorios';
  if (normalized.includes('beleza') || normalized.includes('saude')) return 'beleza e saude';
  if (normalized.includes('brinquedos') || normalized.includes('hobbies')) return 'brinquedos e hobbies';
  if (normalized.includes('esportes') || normalized.includes('lazer')) return 'esportes e lazer';
  if (normalized.includes('auto')) return 'automotivo';
  if (normalized.includes('beb')) return 'bebes';
  if (normalized.includes('alimentos') || normalized.includes('bebidas')) return 'alimentos e bebidas';
  return '';
}

export function getCategoryFaq(category: string | null | undefined): CategoryFaqItem[] {
  const key = categoryKey(category);
  return key ? CATEGORY_FAQ_BY_KEY[key] || [] : [];
}

export function getCategoryGuides(category: string | null | undefined): CategoryGuideIntent[] {
  const key = categoryKey(category);
  return key ? CATEGORY_GUIDES_BY_KEY[key] || [] : [];
}

export function getRelatedCategoryLinks(category: string | null | undefined, limit = 4) {
  const current = categoryKey(category);
  return PRODUCT_CATEGORIES
    .filter((item) => categoryKey(item) !== current)
    .slice(0, Math.max(1, limit))
    .map((item) => ({
      label: item,
      href: `/categoria/${getCategorySlug(item)}`,
    }));
}
