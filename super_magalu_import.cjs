const fs = require('fs');
const crypto = require('crypto');

const STORE_ID = 'magazineredebrasiloferta';
const STORE_URL = 'https://www.magazinevoce.com.br/' + STORE_ID;

const CATEGORY_MAP = {
  'Eletronicos': [
    '/celulares-e-smartphones/l/te/',
    '/audio/l/ea/',
    '/cameras-e-drones/l/cf/',
    '/casa-inteligente/l/ci/',
    '/games/l/ga/',
    '/informatica/l/in/',
    '/tablets-ipads-e-e-reader/l/tb/',
    '/telefonia-fixa/l/tf/',
    '/tv-e-video/l/et/',
    '/instrumentos-musicais/l/im/',
  ],
  'Casa e Decoracao': [
    '/cama-mesa-e-banho/l/cm/',
    '/decoracao/l/de/',
    '/casa-e-construcao/l/cj/',
    '/colchoes/l/co/',
    '/eletrodomesticos/l/ed/',
    '/eletroportateis/l/ep/',
    '/flores-e-jardim/l/fj/',
    '/utilidades-domesticas/l/ud/',
    '/moveis/l/mo/',
    '/ar-e-ventilacao/l/ar/',
  ],
  'Esportes e Lazer': [
    '/esporte-e-lazer/l/es/',
    '/suplementos-alimentares/l/sa/',
    '/pet-shop/l/pe/',
  ],
  'Moda e Acessorios': [
    '/beleza-e-perfumaria/l/pf/',
    '/moda/l/md/',
    '/relogios/l/re/',
  ],
  'Automotivo': ['/automotivo/l/au/'],
  'Bebes': ['/bebe/l/bb/', '/brinquedos/l/br/'],
  'Beleza e Saude': ['/bem-estar-sexual/l/bs/', '/saude-e-cuidados-pessoais/l/cp/'],
  'Mercado e Papelaria': ['/mercado/l/me/', '/papelaria/l/pa/'],
  'Servicos e Cultura': ['/servicos/l/se/', '/livros/l/li/', '/musica-e-shows/l/ms/', '/filmes-e-series/l/fm/'],
  'Temporadas e Festa': ['/natal/l/na/', '/artigos-para-festa/l/af/'],
  'Outros': ['/artesanato/l/am/', '/comercio-e-industria/l/pi/', '/religiao-e-espiritualidade/l/rg/']
};

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

async function fetchPage(canonicalPath, page) {
  const url = page > 1 ? `${STORE_URL}${canonicalPath}?page=${page}` : `${STORE_URL}${canonicalPath}`;
  const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' };
  try {
    const res = await fetch(url, { headers });
    if (!res.ok) return null;
    return await res.text();
  } catch(e) { return null; }
}

function extractProducts(html, categoryGroup) {
  const products = [];
  const pattern = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      let cands = [];
      if (Array.isArray(data['@graph'])) cands = data['@graph'];
      else if (data['@type'] === 'Product') cands = [data];
      else if (data['@type'] === 'ItemList' && Array.isArray(data.itemListElement)) cands = data.itemListElement.map(el => el.item).filter(Boolean);

      for (const item of cands) {
        if (item['@type'] !== 'Product') continue;
        const offers = item.offers || (Array.isArray(item.offers) ? item.offers[0] : {});
        const price = Number.parseFloat(String(offers.price || offers.lowPrice || 0));
        if (!price || price <= 0) continue;
        const name = String(item.name || '').trim();
        if (!name) continue;

        let deepLink = String(offers.url || item.url || '').trim();
        if (!deepLink) continue;
        if (!deepLink.startsWith('http')) deepLink = `https://www.magazinevoce.com.br/${STORE_ID}${deepLink.startsWith('/') ? '' : '/'}${deepLink}`;

        const images = Array.isArray(item.image) ? item.image : (item.image ? [item.image] : []);
        let imageUrl = '';
        for (const img of images) {
          const src = typeof img === 'string' ? img : img.url;
          if (src && src.includes('mlcdn') && !src.includes('/100x100/')) { imageUrl = src; break; }
        }
        if (!imageUrl && images.length) imageUrl = typeof images[0] === 'string' ? images[0] : images[0].url;
        if (imageUrl) imageUrl = imageUrl.replace(/\/\d+x\d+\//, '/350x260/');

        products.push({
          id: crypto.randomUUID(),
          name: name.slice(0, 180),
          slug: generateSlug(name),
          image_url: imageUrl,
          price: Math.round(price * 100) / 100,
          old_price: Math.round(price * 1.15 * 100) / 100,
          affiliate_url: deepLink,
          product_link: deepLink,
          platform: 'magalu',
          category: categoryGroup,
          description: 'Produto em oferta no Magazine Luiza.',
          bullet_points: '[]'
        });
      }
    } catch(e) {}
  }
  return products;
}

async function run() {
  const argMap = Object.fromEntries(
    process.argv
      .slice(2)
      .map((raw) => String(raw || '').trim())
      .filter((raw) => raw.startsWith('--') && raw.includes('='))
      .map((raw) => {
        const [key, value] = raw.slice(2).split('=');
        return [key, value];
      }),
  );
  const startPage = Math.max(1, Number(argMap.start || 1));
  const endPage = Math.max(startPage, Number(argMap.end || 15));
  const allProducts = [];
  const seenLinks = new Set();
  
  console.log('Starting super import via local network (Bypass WAF without burning ScraperAPI credits)...');
  
  for (const [group, paths] of Object.entries(CATEGORY_MAP)) {
    for (const path of paths) {
      for (let p = startPage; p <= endPage; p++) {
        console.log(`Fetching ${group} - ${path} (Page ${p})...`);
        const html = await fetchPage(path, p);
        if (!html) {
           console.log(` -> Failed to fetch`);
           continue;
        }
        const extracted = extractProducts(html, group);
        let added = 0;
        for (const prod of extracted) {
           const key = String(prod.product_link || prod.affiliate_url || prod.name || '').trim();
           if (!key) continue;
           if (!seenLinks.has(key)) {
               seenLinks.add(key);
               allProducts.push(prod);
               added++;
           }
        }
        console.log(` -> Added ${added} new products. Total so far: ${allProducts.length}`);
        await new Promise(r => setTimeout(r, 500));
      }
    }
  }

  let sql = '/* MAGALU SUPER IMPORT */\n';
  for (const p of allProducts) {
     const nameStr = p.name.replace(/'/g, "''");
     const slugStr = p.slug.replace(/'/g, "''");
     const imgStr = p.image_url.replace(/'/g, "''");
     const descStr = p.description.replace(/'/g, "''");
     const affStr = p.affiliate_url.replace(/'/g, "''");
     const plStr = p.product_link.replace(/'/g, "''");
     
     sql += `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category) VALUES ('${p.id}', '${nameStr}', '${slugStr}', '${imgStr}', ${p.price}, ${p.old_price}, '${descStr}', '[]', '${affStr}', '${plStr}', 'magalu', '${p.category}');\n`;
  }

  fs.writeFileSync('magalu_super_import.sql', sql);
  console.log(`\nGenerated magalu_super_import.sql with ${allProducts.length} unique products.`);
}

run();
