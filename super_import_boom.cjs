const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const readline = require('readline');
const { Readable } = require('stream');
const { load } = require('cheerio');
const { execSync } = require('child_process');

const SHOPEE_APP_ID = process.env.SHOPEE_APP_ID || process.env.VITE_SHOPEE_APP_ID || '18386520108';
const SHOPEE_SECRET = process.env.SHOPEE_SECRET || 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const AMAZON_TAG = process.env.AMAZON_TAG || 'redebrasilofe-20';
const DB_NAME = process.env.CF_D1_DB_NAME || 'redebrasil-db';
const BATCH_SIZE = Number(process.env.SUPER_IMPORT_BATCH_SIZE || 350);

const AWIN_FEEDS = {
  kabum: 'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/46967/format/csv/language/pt/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cean%2Cmpn%2Cproduct_name%2Cdescription%2Cmerchant_deep_link%2Cmerchant_image_url%2Csearch_price%2Ccustom_1%2Ccustom_2%2Ccustom_3/',
  cea: 'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/58627/format/csv/language/pt/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cmpn%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Crrp_price%2Ccolour%2CFashion%3Asize%2CFashion%3Amaterial%2Cbase_price%2Cstock_status/',
  aliexpress: 'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/47201/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Cstock_quantity%2Csaving%2Crating%2Calternate_image%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/',
};

const ALIEXPRESS_EXTRA_FEEDS = [
  'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/21687/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Cstock_quantity%2Crating%2Calternate_image%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Csavings_percent%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/',
  'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/21661/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Cstock_quantity%2Crating%2Calternate_image%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Csavings_percent%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/',
  'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/21665/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cmerchant_category%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Ccurrency%2Csearch_price%2Cstock_quantity%2Crating%2Calternate_image%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Csavings_percent%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/',
  'https://productdata.awin.com/datafeed/download/apikey/8c55eca6b9623ccc2e2ed9a811e1bcb2/fid/21667/format/csv/language/en/delimiter/%2C/compression/gzip/columns/data_feed_id%2Cmerchant_id%2Cmerchant_name%2Caw_product_id%2Caw_deep_link%2Caw_image_url%2Caw_thumb_url%2Ccategory_id%2Ccategory_name%2Cbrand_id%2Cbrand_name%2Cmerchant_product_id%2Cproduct_name%2Cmerchant_deep_link%2Cmerchant_image_url%2Cvalid_to%2Ccurrency%2Csearch_price%2Cstock_quantity%2Ccustom_1%2Crating%2Cmerchant_product_category_path%2Cmerchant_product_second_category%2Csavings_percent%2Cproduct_price_old%2Calternate_image_two%2Calternate_image_three%2Calternate_image_four/',
];

const AMAZON_QUERIES = [
  'smartphone',
  'notebook',
  'tablet',
  'smart tv',
  'fone bluetooth',
  'caixa de som bluetooth',
  'mouse gamer',
  'teclado mecanico',
  'monitor gamer',
  'ssd nvme',
  'memoria ram',
  'cadeira gamer',
  'aspirador robo',
  'fritadeira air fryer',
  'cafeteira',
  'liquidificador',
  'panela eletrica',
  'purificador de agua',
  'roupa masculina',
  'roupa feminina',
  'tenis corrida',
  'mochila notebook',
  'perfume importado',
  'skincare',
  'vitaminas',
  'suplemento whey',
  'fraldas',
  'brinquedo educativo',
  'ferramentas',
  'automotivo',
  'livro',
  'kindle',
];

const AMAZON_QUERY_EXTRA = [
  'camera de seguranca wifi',
  'microfone condensador',
  'placa de video',
  'processador amd',
  'processador intel',
  'smartwatch',
  'cadeira escritorio',
  'mesa gamer',
  'impressora',
  'webcam',
  'ring light',
  'tripé celular',
  'roteador wi-fi 6',
  'caixa organizadora',
  'edredom casal',
  'jogo de panelas',
  'chaleira eletrica',
  'forno eletrico',
  'escova secadora',
  'barbeador eletrico',
  'lavadora alta pressao',
  'ferramenta bosch',
  'furadeira parafusadeira',
  'disco ssd',
  'placa mae',
  'headset bluetooth',
  'controle xbox',
  'controle ps5',
  'cadeado digital',
  'fechadura eletrônica',
  'babá eletrônica',
  'cadeira para auto bebe',
  'berço portátil',
  'vestido feminino',
  'jaqueta masculina',
  'camiseta masculina',
  'tênis nike',
  'tênis adidas',
  'mala viagem',
  'airfryer oven',
  'cafeteira expresso',
  'monitor 27 polegadas',
  'mouse sem fio',
  'teclado sem fio',
  'hub usb-c',
  'carregador turbo',
  'power bank',
  'suporte notebook',
];

const AMAZON_MIN_PRICE = Number(process.env.SUPER_IMPORT_AMAZON_MIN_PRICE || 35);
const AMAZON_MAX_PRICE = Number(process.env.SUPER_IMPORT_AMAZON_MAX_PRICE || 3500);
const AMAZON_ALLOWED_BRANDS = [
  'apple', 'samsung', 'xiaomi', 'motorola', 'asus', 'acer', 'dell', 'lenovo', 'lg', 'sony', 'jbl', 'anker',
  'philips', 'mondial', 'arno', 'electrolux', 'brastemp', 'consul', 'tramontina', 'oster', 'fischer', 'multilaser',
  'wella', 'loreal', 'boticario', 'eudora', 'natura', 'cerave', 'vichy', 'isdin', 'nike', 'adidas', 'puma',
];

function parseArgs() {
  const defaults = {
    total: 25000,
    shopee: 14000,
    amazon: 8000,
    kabum: 1000,
    cea: 1000,
    aliexpress: 1000,
    awinboost: 0,
    apply: false,
  };

  for (const raw of process.argv.slice(2)) {
    const [k, v] = String(raw).split('=');
    if (!k.startsWith('--')) continue;
    const key = k.slice(2);
    if (key === 'apply') defaults.apply = v === '1' || v === 'true';
    else if (Object.prototype.hasOwnProperty.call(defaults, key)) defaults[key] = Number(v);
  }

  const fromRest = Math.max(0, defaults.total - defaults.shopee - defaults.amazon - defaults.awinboost);
  const selectedRest = defaults.kabum + defaults.cea + defaults.aliexpress;
  if (selectedRest !== fromRest) {
    const each = Math.floor(fromRest / 3);
    defaults.kabum = each;
    defaults.cea = each;
    defaults.aliexpress = fromRest - each - each;
  }
  return defaults;
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function hasNoisyAmazonTitle(title) {
  const text = normalizeText(title);
  if (!text) return true;
  if (text.length < 12) return true;
  if (text.includes('patrocinado')) return true;
  if (text.includes('frete gratis amazon prime') || text.includes('prime video')) return true;
  if (/^\d+$/.test(text)) return true;
  return false;
}

function hasAllowedBrand(title) {
  const text = normalizeText(title);
  if (!text) return false;
  return AMAZON_ALLOWED_BRANDS.some((brand) => text.includes(brand));
}

function slugify(text) {
  const base = normalizeText(text).replace(/\s+/g, '-').slice(0, 75).replace(/(^-|-$)/g, '');
  return `${base || 'produto'}-${Math.random().toString(36).slice(2, 7)}`;
}

function safeSql(value) {
  return String(value || '').replace(/'/g, "''");
}

function canonicalLink(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return String(url || '').trim();
  }
}

function productKey(p) {
  return `${p.platform}|${canonicalLink(p.product_link || p.affiliate_url)}|${normalizeText(p.name)}`;
}

function addUnique(target, sourceList) {
  const seen = new Set(target.map(productKey));
  for (const item of sourceList) {
    const key = productKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    target.push(item);
  }
}

async function shopeeGraphql(payload) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const sigInput = SHOPEE_APP_ID + timestamp + body + SHOPEE_SECRET;
  const signature = crypto.createHash('sha256').update(sigInput).digest('hex');
  const res = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `SHA256 Credential=${SHOPEE_APP_ID}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body,
  });
  if (!res.ok) return {};
  return res.json();
}

async function collectShopee(target) {
  const query = `
    query($limit: Int, $page: Int, $listType: Int, $isAMSOffer: Boolean) {
      productOfferV2(limit: $limit, page: $page, listType: $listType, isAMSOffer: $isAMSOffer) {
        nodes {
          productName
          productLink
          offerLink
          imageUrl
          priceMin
          priceDiscountRate
        }
      }
    }
  `;

  const out = [];
  const variants = [
    { listType: 2, isAMSOffer: true },
    { listType: 1, isAMSOffer: true },
    { listType: 2, isAMSOffer: false },
    { listType: 1, isAMSOffer: false },
  ];
  const maxPages = Math.max(180, Math.ceil(target / 55) + 30);
  for (const variant of variants) {
    if (out.length >= target) break;
    for (let page = 1; page <= maxPages && out.length < target; page += 1) {
      const data = await shopeeGraphql({
        query,
        variables: { limit: 50, page, listType: variant.listType, isAMSOffer: variant.isAMSOffer },
      });
      const nodes = data?.data?.productOfferV2?.nodes || [];
      if (!nodes.length && page > 8) break;
      for (const node of nodes) {
        const name = String(node.productName || '').trim();
        const link = String(node.offerLink || node.productLink || '').trim();
        const productLink = String(node.productLink || node.offerLink || '').trim();
        const price = Number.parseFloat(node.priceMin || 0);
        if (!name || !link || !(price > 0)) continue;
        const disc = Number(node.priceDiscountRate || 0);
        const oldPrice = disc > 0 ? price / (1 - disc / 100) : price * 1.12;
        out.push({
          id: crypto.randomUUID(),
          name: name.slice(0, 180),
          slug: slugify(name),
          image_url: String(node.imageUrl || ''),
          price: Number(price.toFixed(2)),
          old_price: Number(oldPrice.toFixed(2)),
          description: 'Oferta Shopee minerada em lote.',
          bullet_points: '[]',
          affiliate_url: canonicalLink(link),
          product_link: canonicalLink(productLink),
          platform: 'shopee',
          category: 'Ofertas',
        });
        if (out.length >= target) break;
      }
      if (page % 20 === 0) {
        console.log(`[Shopee] lt=${variant.listType} ams=${variant.isAMSOffer ? 1 : 0} pagina ${page}, coletados ${out.length}/${target}`);
      }
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  return out.slice(0, target);
}

async function fetchAmazonPage(url) {
  const res = await fetch(url, {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      'accept-language': 'pt-BR,pt;q=0.9',
    },
  });
  if (!res.ok) return '';
  return res.text();
}

function canonicalAmazonUrl(href) {
  try {
    const url = new URL(href, 'https://www.amazon.com.br');
    const path = url.pathname;
    const match = path.match(/\/dp\/([A-Z0-9]{10})/i) || path.match(/\/gp\/product\/([A-Z0-9]{10})/i);
    if (match?.[1]) return `https://www.amazon.com.br/dp/${match[1]}`;
    return `https://www.amazon.com.br${path}`.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function parseBrPrice(value) {
  const clean = String(value || '').replace(/[^\d,\.]/g, '').replace(/\./g, '').replace(',', '.');
  const n = Number.parseFloat(clean);
  return Number.isFinite(n) ? n : 0;
}

async function collectAmazon(target) {
  const queryPool = [...AMAZON_QUERIES, ...AMAZON_QUERY_EXTRA];
  const out = [];
  for (const query of queryPool) {
    for (let page = 1; page <= 12; page += 1) {
      if (out.length >= target) break;
      const url = `https://www.amazon.com.br/s?k=${encodeURIComponent(query)}&page=${page}&s=price-desc-rank`;
      const html = await fetchAmazonPage(url);
      if (!html || html.toLowerCase().includes('captcha')) continue;
      const $ = load(html);
      $('.s-result-item[data-component-type="s-search-result"]').each((_, el) => {
        if (out.length >= target) return false;
        const title =
          $(el).find('h2 a span').first().text().trim() ||
          $(el).find('h2').first().text().trim();
        const href =
          $(el).find('h2 a').first().attr('href') ||
          $(el).find('a:has(h2)').first().attr('href') ||
          $(el).find('a[href*="/dp/"]').first().attr('href');
        const image = $(el).find('img.s-image').attr('src');
        const off = $(el).find('.a-price .a-offscreen').first().text().trim();
        const price = parseBrPrice(off);
        if (!title || !href || !image || !(price > 0)) return;
        if (hasNoisyAmazonTitle(title)) return;
        if (price < AMAZON_MIN_PRICE || price > AMAZON_MAX_PRICE) return;
        if (!hasAllowedBrand(title) && price > 1200) return;
        const cleanUrl = canonicalAmazonUrl(href);
        if (!cleanUrl) return;
        out.push({
          id: crypto.randomUUID(),
          name: title.slice(0, 180),
          slug: slugify(title),
          image_url: image,
          price: Number(price.toFixed(2)),
          old_price: Number((price * 1.12).toFixed(2)),
          description: 'Oferta Amazon minerada em lote.',
          bullet_points: '[]',
          affiliate_url: `${cleanUrl}?linkCode=ll2&tag=${AMAZON_TAG}&ref_=as_li_ss_tl`,
          product_link: cleanUrl,
          platform: 'amazon',
          category: 'Ofertas',
        });
      });
      await new Promise((r) => setTimeout(r, 220));
    }
    if (out.length >= target) break;
    console.log(`[Amazon] query "${query}", coletados ${out.length}/${target}`);
  }
  return out.slice(0, target);
}

function parseCsvLine(line) {
  const fields = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function mapHeaders(headerCols) {
  const map = {};
  headerCols.forEach((h, i) => {
    map[String(h || '').trim().toLowerCase()] = i;
  });
  return map;
}

function readAwinFeedCandidates(limit = 20) {
  const file = path.join(process.cwd(), 'workers', 'awin_feedlist.csv');
  if (!fs.existsSync(file)) return [];
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) return [];

  const header = parseCsvLine(lines[0]);
  const h = mapHeaders(header);
  const raw = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCsvLine(lines[i]);
    const format = String(cols[h['datafeed format']] || '').trim().toLowerCase();
    const url = String(cols[h.url] || '').trim();
    if (format !== 'awin') continue;
    if (!url.includes('productdata.awin.com')) continue;

    raw.push({
      advertiser: String(cols[h['advertiser name']] || '').trim(),
      region: String(cols[h['primary region']] || '').trim().toUpperCase(),
      language: String(cols[h.language] || '').trim().toLowerCase(),
      vertical: String(cols[h.vertical] || '').trim(),
      products: Number(cols[h['no of products']] || 0),
      url,
    });
  }

  const score = (row) => {
    let s = Number(row.products || 0);
    if (row.region === 'BR') s += 250000;
    if (row.language.includes('portuguese')) s += 160000;
    if (row.region === 'PT') s += 50000;
    if (row.language.includes('english')) s += 20000;
    return s;
  };

  const used = new Set([AWIN_FEEDS.kabum, AWIN_FEEDS.cea, AWIN_FEEDS.aliexpress, ...ALIEXPRESS_EXTRA_FEEDS]);
  const dedupUrl = new Set();
  const selected = [];
  for (const row of raw.sort((a, b) => score(b) - score(a))) {
    if (used.has(row.url)) continue;
    if (dedupUrl.has(row.url)) continue;
    dedupUrl.add(row.url);
    selected.push(row);
    if (selected.length >= limit) break;
  }
  return selected;
}

async function collectAwinFeed({ url, target, platform, category, minPrice = 20, extraFilter }) {
  if (!(Number(target) > 0)) return [];
  const out = [];
  const res = await fetch(url);
  if (!res.ok || !res.body) return out;

  const gunzip = zlib.createGunzip();
  const rl = readline.createInterface({ input: Readable.fromWeb(res.body).pipe(gunzip), crlfDelay: Infinity });
  let headerDone = false;
  let idx = {};

  for await (const line of rl) {
    const cols = parseCsvLine(line);
    if (!headerDone) {
      idx = mapHeaders(cols);
      headerDone = true;
      continue;
    }

    const name = String(
      cols[idx.product_name] ||
      cols[idx['product_short_description']] ||
      cols[idx.keywords] ||
      '',
    ).trim();
    const link = String(
      cols[idx.aw_deep_link] ||
      cols[idx.merchant_deep_link] ||
      cols[idx.basket_link] ||
      '',
    ).trim();
    const img = String(
      cols[idx.merchant_image_url] ||
      cols[idx.aw_image_url] ||
      cols[idx.large_image] ||
      cols[idx.alternate_image] ||
      '',
    ).trim();
    const priceRaw =
      cols[idx.search_price] ||
      cols[idx.store_price] ||
      cols[idx.base_price_amount] ||
      cols[idx.base_price] ||
      cols[idx.rrp_price] ||
      0;
    const oldPriceRaw =
      cols[idx.product_price_old] ||
      cols[idx.rrp_price] ||
      cols[idx.store_price] ||
      0;
    const price = Number.parseFloat(String(priceRaw).replace(',', '.')) || 0;
    const oldPrice = Number.parseFloat(String(oldPriceRaw).replace(',', '.')) || 0;
    const currency = String(cols[idx.currency] || '').trim().toUpperCase();
    if (!name || !link || !(price >= minPrice)) continue;
    if (extraFilter && !extraFilter({ name, link, price, currency, cols, idx })) continue;

    out.push({
      id: crypto.randomUUID(),
      name: name.slice(0, 180),
      slug: slugify(name),
      image_url: img,
      price: Number(price.toFixed(2)),
      old_price: Number(((oldPrice > price ? oldPrice : price * 1.1)).toFixed(2)),
      description: `Oferta ${platform} minerada em lote.`,
      bullet_points: '[]',
      affiliate_url: canonicalLink(link),
      product_link: canonicalLink(link),
      platform,
      category,
    });
    if (out.length >= target) {
      rl.close();
      break;
    }
  }

  return out;
}

async function collectAwinBoost(target) {
  if (target <= 0) return [];
  const candidates = readAwinFeedCandidates(120);
  if (!candidates.length) return [];

  const out = [];
  const perFeedBase = Math.max(250, Math.ceil(target / Math.max(1, candidates.length)));
  for (const feed of candidates) {
    if (out.length >= target) break;
    const remaining = target - out.length;
    const perFeed = Math.min(1200, Math.max(200, perFeedBase), remaining);
    const platformSlug = `awin-${normalizeText(feed.advertiser).replace(/\s+/g, '-').slice(0, 24) || 'global'}`;
    const rows = await collectAwinFeed({
      url: feed.url,
      target: perFeed,
      platform: platformSlug,
      category: feed.region === 'BR' ? 'Ofertas Brasil' : 'Ofertas Internacionais',
      minPrice: 10,
      extraFilter: ({ link }) => /awin1\.com\/pclick\.php/i.test(link || ''),
    });
    addUnique(out, rows);
    console.log(`[AWIN Boost] ${feed.advertiser} (${feed.region}) => ${rows.length} | acumulado ${out.length}/${target}`);
  }
  return out.slice(0, target);
}

async function collectAliExpressAcrossFeeds(target) {
  const merged = [];
  for (const url of [AWIN_FEEDS.aliexpress, ...ALIEXPRESS_EXTRA_FEEDS]) {
    if (merged.length >= target) break;
    const part = await collectAwinFeed({
      url,
      target: target - merged.length,
      platform: 'aliexpress',
      category: 'Ofertas',
      minPrice: 20,
      extraFilter: ({ link }) => /awin1\.com\/pclick\.php/i.test(link || '') || /aliexpress/i.test(link || ''),
    });
    addUnique(merged, part);
    console.log(`[AliExpress feed] ${merged.length}/${target}`);
  }
  return merged.slice(0, target);
}

function buildInsertSql(products) {
  return products.map((p) => {
    const id = safeSql(p.id);
    const name = safeSql(p.name);
    const slug = safeSql(p.slug);
    const imageUrl = safeSql(p.image_url);
    const description = safeSql(p.description);
    const aff = safeSql(p.affiliate_url);
    const pl = safeSql(p.product_link);
    const platform = safeSql(p.platform);
    const category = safeSql(p.category);
    const bulletPoints = '[]';
    return `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category, is_public, is_archived) SELECT '${id}','${name}','${slug}','${imageUrl}',${Number(p.price || 0)},${Number(p.old_price || 0)},'${description}','${bulletPoints}','${aff}','${pl}','${platform}','${category}',1,0 WHERE NOT EXISTS (SELECT 1 FROM products WHERE (product_link IS NOT NULL AND product_link='${pl}') OR (affiliate_url IS NOT NULL AND affiliate_url='${aff}'));`;
  });
}

function getNpxPath() {
  const win = 'C:\\Program Files\\nodejs\\npx.cmd';
  if (process.platform === 'win32' && fs.existsSync(win)) return `"${win}"`;
  return 'npx';
}

function applySqlBatches(sqlLines, outDir) {
  const npxPath = getNpxPath();
  let applied = 0;
  for (let i = 0; i < sqlLines.length; i += BATCH_SIZE) {
    const chunk = sqlLines.slice(i, i + BATCH_SIZE).join('\n');
    const file = path.join(outDir, `boom_batch_${String(i / BATCH_SIZE).padStart(4, '0')}.sql`);
    fs.writeFileSync(file, chunk, 'utf8');
    const cmd = `${npxPath} wrangler d1 execute ${DB_NAME} --remote --file="${file}" --yes`;
    execSync(cmd, { stdio: 'inherit', maxBuffer: 30 * 1024 * 1024 });
    applied += Math.min(BATCH_SIZE, sqlLines.length - i);
    console.log(`[D1] aplicado ${applied}/${sqlLines.length}`);
  }
}

async function main() {
  const cfg = parseArgs();
  const outDir = path.join(process.cwd(), 'tmp');
  fs.mkdirSync(outDir, { recursive: true });

  console.log('[Boom] iniciando coleta...');
  const shopee = await collectShopee(cfg.shopee);
  console.log(`[Boom] Shopee: ${shopee.length}/${cfg.shopee}`);
  const amazon = await collectAmazon(cfg.amazon);
  console.log(`[Boom] Amazon: ${amazon.length}/${cfg.amazon}`);
  const kabum = await collectAwinFeed({
    url: AWIN_FEEDS.kabum,
    target: cfg.kabum,
    platform: 'kabum',
    category: 'Eletronicos',
    minPrice: 25,
  });
  console.log(`[Boom] KaBuM: ${kabum.length}/${cfg.kabum}`);
  const cea = await collectAwinFeed({
    url: AWIN_FEEDS.cea,
    target: cfg.cea,
    platform: 'cea',
    category: 'Moda e Acessorios',
    minPrice: 25,
  });
  console.log(`[Boom] C&A: ${cea.length}/${cfg.cea}`);
  const aliexpress = await collectAliExpressAcrossFeeds(cfg.aliexpress);
  console.log(`[Boom] AliExpress: ${aliexpress.length}/${cfg.aliexpress}`);
  const awinboost = await collectAwinBoost(cfg.awinboost);
  if (cfg.awinboost > 0) {
    console.log(`[Boom] AWIN Boost: ${awinboost.length}/${cfg.awinboost}`);
  }

  const merged = [];
  addUnique(merged, shopee);
  addUnique(merged, amazon);
  addUnique(merged, kabum);
  addUnique(merged, cea);
  addUnique(merged, aliexpress);
  addUnique(merged, awinboost);

  const sqlLines = buildInsertSql(merged);
  const sqlFile = path.join(outDir, 'super_import_boom.sql');
  fs.writeFileSync(sqlFile, sqlLines.join('\n'), 'utf8');

  const summary = {
    requested: cfg,
    collected: {
      shopee: shopee.length,
      amazon: amazon.length,
      kabum: kabum.length,
      cea: cea.length,
      aliexpress: aliexpress.length,
      awinboost: awinboost.length,
      totalUnique: merged.length,
    },
    generated_sql: sqlFile,
    generated_at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(outDir, 'super_import_boom_summary.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log('[Boom] SQL gerado em tmp/super_import_boom.sql');
  console.log(`[Boom] total unico pronto para inserir: ${merged.length}`);

  if (cfg.apply) {
    console.log('[Boom] aplicando no D1 remoto...');
    applySqlBatches(sqlLines, outDir);
    console.log('[Boom] aplicacao concluida.');
  }
}

main().catch((error) => {
  console.error('[Boom] erro fatal:', error);
  process.exit(1);
});
