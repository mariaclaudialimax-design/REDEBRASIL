const { createClient } = require('@supabase/supabase-js');
const cheerio = require('cheerio');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const AMAZON_TAG = process.env.AMAZON_AFFILIATE_TAG || 'redebrasilofe-20';

// Usando URLs de busca (search) que são mais amigáveis ao Cheerio/SSR
const CATEGORY_MAP = {
  'Eletronicos': 'https://www.amazon.com.br/s?k=eletronicos+ofertas&s=price-desc-rank',
  'Casa e Decoracao': 'https://www.amazon.com.br/s?k=casa+e+cozinha+ofertas',
  'Esportes e Lazer': 'https://www.amazon.com.br/s?k=esportes+ofertas',
  'Moda e Acessorios': 'https://www.amazon.com.br/s?k=moda+ofertas',
  'Automotivo': 'https://www.amazon.com.br/s?k=automotivo+ofertas',
  'Bebes': 'https://www.amazon.com.br/s?k=bebe+ofertas',
  'Beleza e Saude': 'https://www.amazon.com.br/s?k=beleza+e+saude+ofertas'
};

async function fetchPage(url) {
  try {
    // Headers reforçados para evitar bloqueio da Amazon
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        'Cookie': 'i18n-prefs=BRL; lc-acbbr=pt_BR;',
        'Device-Memory': '8',
        'Viewport-Width': '1920'
      }
    });
    
    if (res.status === 503) {
        console.error('[Amazon] Bloqueio (503 Service Unavailable). Tente novamente mais tarde.');
        return null;
    }

    if (!res.ok) throw new Error(`HTTP Error: ${res.status}`);
    return await res.text();
  } catch (err) {
    console.error(`[Fetch] Erro fatal: ${url}`, err.message);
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
  console.log(`[Amazon] Minerando: ${catName}...`);
  const html = await fetchPage(url);
  if (!html) return 0;
  
  if (html.includes('api-services-support@amazon.com') || html.includes('captcha')) {
      console.error('[Amazon] Captcha detectado ou bloqueio de acesso automatizado.');
      return 0;
  }

  const $ = cheerio.load(html);
  const products = [];

  // Seletores para busca padrão da Amazon (mais estáveis para Cheerio)
  $('.s-result-item[data-component-type="s-search-result"]').each((i, el) => {
    const title = $(el).find('h2 a span').text().trim();
    const linkEl = $(el).find('h2 a').first();
    const href = linkEl.attr('href');
    const imageUrl = $(el).find('.s-image').attr('src');
    
    // Extracao de preco
    const whole = $(el).find('.a-price-whole').first().text().replace(/[^0-9]/g, '');
    const fraction = $(el).find('.a-price-fraction').first().text().replace(/[^0-9]/g, '');
    let currentPrice = parseFloat(`${whole}.${fraction || '00'}`);
    
    // Antigo Preço (MSRP/Original)
    const oldPriceText = $(el).find('.a-price.a-text-price span.a-offscreen').first().text().replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
    let oldPrice = parseFloat(oldPriceText);

    if (title && currentPrice > 0 && href) {
      let cleanPath = href.split('?')[0];
      if (!cleanPath.startsWith('http')) cleanPath = `https://www.amazon.com.br${cleanPath}`;
      
      // Padrão de rastreamento solicitado pelo usuário
      const affiliateUrl = `${cleanPath}?&linkCode=ll2&tag=${AMAZON_TAG}&ref_=as_li_ss_tl`;

      products.push({
        name: title.substring(0, 150),
        slug: slugify(title),
        price: currentPrice,
        old_price: isNaN(oldPrice) ? parseFloat((currentPrice * 1.15).toFixed(2)) : oldPrice,
        product_link: cleanPath,
        affiliate_url: affiliateUrl,
        image_url: imageUrl,
        platform: 'Amazon',
        category: catName,
        description: `Oferta imperdível na Amazon Brasil - Categoria ${catName}.`
      });
    }
  });

  if (products.length === 0) {
      console.log(`[Amazon] Busca sem resultados. Tentando seletor alternativo...`);
      // Fallback para outros tipos de grid da Amazon
      $('.s-result-item, [data-testid="grid-product-card"], .a-section.a-spacing-base').each((i, el) => {
          const title = $(el).find('h2, .p13n-sc-truncate, [class*="ProductCard-module__cardContainingLink"] p').first().text().trim();
          const linkEl = $(el).find('a').first();
          const href = linkEl.attr('href');
          const imageUrl = $(el).find('img').attr('src');
          
          let priceText = $(el).find('.a-price .a-offscreen').first().text().replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
          if (!priceText) priceText = $(el).find('.a-color-price').text().replace('R$', '').replace(/\./g, '').replace(',', '.').trim();
          const currentPrice = parseFloat(priceText);

          if (title && currentPrice > 0 && href) {
            let cleanPath = href.split('?')[0];
            if (!cleanPath.startsWith('http')) cleanPath = `https://www.amazon.com.br${cleanPath}`;
            products.push({
                name: title.substring(0, 150),
                slug: slugify(title),
                price: currentPrice,
                old_price: parseFloat((currentPrice * 1.15).toFixed(2)),
                product_link: cleanPath,
                affiliate_url: `${cleanPath}?&linkCode=ll2&tag=${AMAZON_TAG}&ref_=as_li_ss_tl`,
                image_url: imageUrl,
                platform: 'Amazon',
                category: catName,
                description: `Oferta flash na Amazon Brasil.`
            });
          }
      });
  }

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

async function mineAmazon() {
  console.log(`\n[Amazon Bot] Iniciando mineração via Tag: ${AMAZON_TAG}`);
  
  const { data: settings } = await supabase.from('automation_settings').select('categories, is_active').eq('id', 'amazon_bot').single();
  const selectedCategories = settings?.categories || [];
  
  if (settings && !settings.is_active && process.argv.includes('--cron')) {
    console.log('[Amazon Bot] Bot pausado no admin.');
    return;
  }

  let categoriesToProcess = selectedCategories.length > 0 
    ? selectedCategories.filter(cat => CATEGORY_MAP[cat])
    : ['Eletronicos', 'Casa e Decoracao']; // Prioridades se nada selecionado

  const MAX_PRODUCTS_PER_RUN = 5;
  console.log(`[Amazon Bot] Processando: ${categoriesToProcess.join(', ')}`);

  let totalInserted = 0;
  for (const catName of categoriesToProcess) {
    if (totalInserted >= MAX_PRODUCTS_PER_RUN) break;
    
    const count = await processCategory(catName, CATEGORY_MAP[catName]);
    totalInserted += count;
    console.log(`[Amazon] +${count} produtos em ${catName}.`);
    
    if (totalInserted < MAX_PRODUCTS_PER_RUN) {
      await new Promise(r => setTimeout(r, 6000));
    }
  }

  console.log(`\n[Amazon Bot] Fim. Total: ${totalInserted} novas ofertas.`);
}

mineAmazon().then(() => process.exit(0));
