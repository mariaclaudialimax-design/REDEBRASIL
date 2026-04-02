const { createClient } = require('@supabase/supabase-js');
const cheerio = require('cheerio');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const STORE_URL = process.env.MAGALU_STORE_URL || 'https://www.magazinevoce.com.br/magazineredebrasiloferta';

const CATEGORY_MAP = {
  'Eletronicos': `${STORE_URL}/selecao/ofertasdodia/?filters=category---IN--TE--GA--EA--TB--CI`,
  'Casa e Decoracao': `${STORE_URL}/selecao/ofertasdodia/?filters=category---UD--CM--CJ--FS--MO`,
  'Esportes e Lazer': `${STORE_URL}/esporte-e-lazer/l/es/`,
  'Moda e Acessorios': `${STORE_URL}/moda/l/md/`,
  'Automotivo': `${STORE_URL}/automotivo/l/au/`,
  'Bebes': `${STORE_URL}/bebe/l/bb/`,
  'Beleza e Saude': `${STORE_URL}/selecao/ofertasdodia/?filters=category---PF--CP`
};

async function fetchPage(url) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36'
      }
    });
    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    return await res.text();
  } catch (err) {
    console.error(`[Fetch] Erro ao carregar URL: ${url}`, err.message);
    return null;
  }
}

function slugify(text) {
  return text
    .toString()
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/[^\w-]+/g, '')
    .replace(/--+/g, '-')
    .substring(0, 80) + '-' + Math.random().toString(36).substring(2, 7);
}

async function processCategory(catName, url) {
  console.log(`[Magalu] Minerando categoria: ${catName}...`);
  const html = await fetchPage(url);
  if (!html) return 0;

  const $ = cheerio.load(html);
  const products = [];

  $('a.sc-cYxjnA').each((i, el) => {
    const href = $(el).attr('href');
    const title = $(el).find('h2').text().trim();
    const imageUrl = $(el).find('img').attr('src');
    
    const priceTexts = $(el).find('p').map((i, p) => $(p).text()).get();
    
    let currentPrice = 0;
    let oldPrice = 0;

    priceTexts.forEach(txt => {
      const cleanTxt = txt.replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
      const val = parseFloat(cleanTxt);
      if (!isNaN(val) && val > 0) {
        if (currentPrice === 0 || val < currentPrice) {
          if (currentPrice > 0) oldPrice = currentPrice;
          currentPrice = val;
        } else if (val > currentPrice) {
          oldPrice = val;
        }
      }
    });

    if (currentPrice > 0 && oldPrice === 0) {
      oldPrice = parseFloat((currentPrice * 1.18).toFixed(2));
    }

    if (title && currentPrice > 0 && href) {
      const fullLink = href.startsWith('http') ? href : `https://www.magazinevoce.com.br${href}`;
      products.push({
        name: title.substring(0, 150),
        slug: slugify(title),
        price: currentPrice,
        old_price: oldPrice,
        product_link: fullLink,
        affiliate_url: fullLink,
        image_url: imageUrl,
        platform: 'Magalu',
        category: catName,
        description: `Oferta de ${catName} minerada automaticamente da vitrine Parceiro Magalu.`
      });
    }
  });

  let inserted = 0;
  for (const prod of products) {
    const { data: existing } = await supabase.from('products').select('id').eq('product_link', prod.product_link).single();
    if (!existing) {
      const { error } = await supabase.from('products').insert(prod);
      if (!error) inserted++;
    }
  }
  return inserted;
}

async function mineMagalu() {
  console.log(`\n[Magalu Bot] Iniciando mineração segmentada em: ${STORE_URL}`);
  
  // Buscar configurações do banco
  const { data: settings } = await supabase
    .from('automation_settings')
    .select('categories, is_active')
    .eq('id', 'magalu_bot')
    .single();

  const selectedCategories = settings?.categories || [];
  
  if (settings && !settings.is_active && process.argv.includes('--cron')) {
    console.log('[Magalu Bot] Bot desativado no painel. Abortando execução cron.');
    return;
  }

  let categoriesToProcess = selectedCategories.length > 0 
    ? selectedCategories.filter(cat => CATEGORY_MAP[cat])
    : Object.keys(CATEGORY_MAP); // Processa tudo se nada estiver selecionado (fallback)

  const MAX_PRODUCTS_PER_RUN = 5;
  console.log(`[Magalu Bot] Categorias selecionadas: ${categoriesToProcess.join(', ')}`);

  let totalInserted = 0;
  for (const catName of categoriesToProcess) {
    if (totalInserted >= MAX_PRODUCTS_PER_RUN) break;
    
    const count = await processCategory(catName, CATEGORY_MAP[catName]);
    totalInserted += count;
    console.log(`[Magalu] ${catName}: ${count} novos produtos.`);
    
    if (totalInserted < MAX_PRODUCTS_PER_RUN) {
      await new Promise(r => setTimeout(r, 3000));
    }
  }

  console.log(`\n[Magalu Bot] Finalizado! Total de ${totalInserted} novas ofertas.`);
}

mineMagalu().then(() => {
  console.log('[Magalu Bot] Finalizado.\n');
  process.exit(0);
});
