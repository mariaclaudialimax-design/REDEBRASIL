const fs = require('fs');
const readline = require('readline');
const crypto = require('crypto');
const zlib = require('zlib');
const { Readable } = require('stream');

const URLS = {
  'Kabum': "https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/46967/format/csv/language/pt/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cean%2Cmpn%2Cproduct_name%2Cdescription%2Cmerchant_deep_link%2Cmerchant_image_url%2Csearch_price%2Ccustom_1%2Ccustom_2%2Ccustom_3/",
  'Aliexpress': "https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/47201/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Cstock_quantity%2Csaving%2Crating%2Calternate_image%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/",
  'C&A': "https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/58627/format/csv/language/pt/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cmpn%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Crrp_price%2Ccolour%2CFashion%3Asize%2CFashion%3Amaterial%2Cbase_price%2Cstock_status/"
};

const ALI_BLOCKED = ['sexy', 'erotico', 'capa para', 'pelicula', 'usado', 'quebrado', 'adesivo', 'calcinha', 'cueca', 'sutiã', 'vibrador', 'adulto'];
const ALI_BRANDS = ['samsung', 'apple', 'xiaomi', 'realme', 'baseus', 'ugreen', 'anker', 'lenovo', 'huawei', 'dji'];

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    let char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = false;
      } else current += char;
    } else {
      if (char === '"') inQuotes = true;
      else if (char === ',') { result.push(current); current = ''; }
      else current += char;
    }
  }
  result.push(current);
  return result;
}

async function scrapeFeed(name, url) {
  console.log(`\n--- Starting import for ${name} ---`);
  const res = await fetch(url);
  if (!res.ok) { console.log(`Fetch failed: ${res.status}`); return []; }
  
  const products = [];
  const gunzip = zlib.createGunzip();
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body).pipe(gunzip), crlfDelay: Infinity });
  
  let isHeader = true, headerMap = {}, count = 0;
  let limit = name === 'C&A' ? 300 : (name === 'Aliexpress' ? 4000 : 5000);

  for await (const line of rl) {
    const cols = parseCSVLine(line);
    if (isHeader) {
       cols.forEach((h, i) => headerMap[h.trim()] = i);
       isHeader = false;
       continue;
    }
    
    const pName = cols[headerMap['product_name']] || '';
    const link = cols[headerMap['aw_deep_link']] || '';
    const img = cols[headerMap['merchant_image_url']] || cols[headerMap['aw_image_url']] || '';
    const priceRaw = parseFloat(cols[headerMap['search_price']]) || 0;
    const desc = cols[headerMap['description']] || '';
    const oldPriceRaw = parseFloat(cols[headerMap['product_price_old']] || cols[headerMap['rrp_price']]) || priceRaw * 1.15;

    if (!pName || priceRaw < 20) continue;

    if (name === 'Aliexpress') {
       const lowName = pName.toLowerCase();
       if (priceRaw < 50) continue;
       if (ALI_BLOCKED.some(t => lowName.includes(t))) continue;
       if (!ALI_BRANDS.some(b => lowName.includes(b)) && priceRaw < 250) continue;
    }

    products.push({
      id: crypto.randomUUID(),
      name: pName.slice(0, 180),
      slug: generateSlug(pName),
      image_url: img,
      price: Math.round(priceRaw * 100) / 100,
      old_price: Math.round(oldPriceRaw * 100) / 100,
      affiliate_url: link,
      platform: name,
      category: name === 'C&A' ? 'Moda e Acessórios' : 'Eletrônicos',
      description: desc.slice(0, 160).replace(/'/g, "")
    });

    if (products.length % 500 === 0) process.stdout.write('.');
    if (products.length >= limit) { rl.close(); break; }
  }
  console.log(`\nImported ${products.length} from ${name}`);
  return products;
}

async function run() {
  let all = [];
  for (const [name, url] of Object.entries(URLS)) {
    all = all.concat(await scrapeFeed(name, url));
  }

  let sql = '';
  for (const p of all) {
     const nameStr = p.name.replace(/'/g, "''");
     const slugStr = p.slug.replace(/'/g, "''");
     const imgStr = String(p.image_url || '').replace(/'/g, "''");
     const descStr = String(p.description || '').replace(/'/g, "''");
     const affStr = String(p.affiliate_url || '').replace(/'/g, "''");
     sql += `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category) VALUES ('${p.id}', '${nameStr}', '${slugStr}', '${imgStr}', ${p.price}, ${p.old_price}, '${descStr}', '[]', '${affStr}', '${affStr}', '${p.platform}', '${p.category}');\n`;
  }
  fs.writeFileSync('awin_super_import.sql', sql);
  console.log(`\nGenerated awin_super_import.sql with ${all.length} products.`);
}

run();
