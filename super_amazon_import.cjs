const fs = require('fs');
const crypto = require('crypto');
const { load } = require('cheerio');

const AMAZON_TAG = 'redebrasilofe-20';
const SEARCH_QUERIES = [
  'eletronicos ofertas', 'celular smartphone', 'notebook gamer', 'fone de ouvido bluetooth', 
  'casa inteligente', 'cozinha ofertas', 'esportes academia', 'relogio inteligente',
  'monitor gamer', 'teclado mecanico', 'mouse gamer', 'alexa echo'
];

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

async function scrapeAmazon(query) {
  console.log(`Scraping Amazon for: ${query}...`);
  const url = `https://www.amazon.com.br/s?k=${encodeURIComponent(query)}&s=review-rank`;
  const headers = { 
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
    'Accept-Language': 'pt-BR,pt;q=0.9'
  };

  const products = [];
  try {
    const res = await fetch(url, { headers });
    const html = await res.text();
    const $ = load(html);

    $('.s-result-item[data-component-type="s-search-result"]').each((i, el) => {
      const title = $(el).find('h2 a span').text().trim();
      let href = $(el).find('h2 a').attr('href');
      const img = $(el).find('img.s-image').attr('src');
      const whole = $(el).find('.a-price-whole').first().text().replace(/[^0-9]/g, '');
      const fraction = $(el).find('.a-price-fraction').first().text().replace(/[^0-9]/g, '');
      const price = parseFloat(`${whole}.${fraction || '00'}`);

      if (title && href && price > 0) {
        if (href.startsWith('/')) href = 'https://www.amazon.com.br' + href;
        const cleanUrl = href.split('?')[0].split('/ref=')[0];
        const affiliateUrl = `${cleanUrl}?tag=${AMAZON_TAG}`;

        products.push({
          id: crypto.randomUUID(),
          name: title.slice(0, 180),
          slug: generateSlug(title),
          image_url: img,
          price: Math.round(price * 100) / 100,
          old_price: Math.round(price * 1.15 * 100) / 100,
          affiliate_url: affiliateUrl,
          product_link: affiliateUrl,
          platform: 'amazon',
          category: 'Eletrônicos',
          description: 'Oferta Amazon importada pelo Robô Rede Brasil.'
        });
      }
    });
  } catch(e) { console.log('Error', e.message); }
  return products;
}

async function run() {
  let all = [];
  for (const q of SEARCH_QUERIES) {
    const p = await scrapeAmazon(q);
    all = all.concat(p);
    console.log(` -> Found ${p.length}. Total: ${all.length}`);
    await new Promise(r => setTimeout(r, 1000));
  }

  let sql = '/* AMAZON SUPER IMPORT */\n';
  for (const p of all) {
     const nameStr = p.name.replace(/'/g, "''");
     const slugStr = p.slug.replace(/'/g, "''");
     sql += `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category) VALUES ('${p.id}', '${nameStr}', '${slugStr}', '${p.image_url}', ${p.price}, ${p.old_price}, '${p.description}', '[]', '${p.affiliate_url}', '${p.affiliate_url}', 'amazon', 'Ofertas');\n`;
  }
  fs.writeFileSync('amazon_super_import.sql', sql);
  console.log(`Generated amazon_super_import.sql with ${all.length} items.`);
}

run();
