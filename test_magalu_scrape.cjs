const STORE_ID = 'magazineredebrasiloferta';
const STORE_URL = 'https://www.magazinevoce.com.br/' + STORE_ID;

async function fetchCategoryPage(canonicalPath, page) {
  const url = page > 1 ? `${STORE_URL}${canonicalPath}?page=${page}` : `${STORE_URL}${canonicalPath}`;
  const headers = {
    'User-Agent': 'Mozilla/5.0',
  };

  console.log(`[Magalu Test] Fetching ${url} ...`);
  const response = await fetch(url, { headers, redirect: 'follow' });
  const text = await response.text();
  console.log(`[Magalu Test] Fetched ${text.length} bytes.`);
  return text;
}

function extractProductsFromLdJson(html) {
  const products = [];
  const pattern = /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    try {
      const data = JSON.parse(match[1]);
      let candidates = [];
      if (Array.isArray(data['@graph'])) candidates = data['@graph'];
      else if (data['@type'] === 'Product') candidates = [data];
      else if (data['@type'] === 'ItemList' && Array.isArray(data.itemListElement)) candidates = data.itemListElement.map(el => el.item).filter(Boolean);

      for (const item of candidates) {
        if (item['@type'] !== 'Product') continue;
        const offers = item.offers || (Array.isArray(item.offers) ? item.offers[0] : {});
        const price = Number.parseFloat(String(offers.price || offers.lowPrice || 0));
        let name = String(item.name || '').trim();
        if (name && price) products.push({ name, price, url: item.url });
      }
    } catch (err) {}
  }
  return products;
}

async function test() {
  const html1 = await fetchCategoryPage('/celulares-e-smartphones/l/te/', 1);
  const prod1 = extractProductsFromLdJson(html1);
  console.log(`Page 1: ${prod1.length} products. First: ${prod1[0]?.name}`);
  
  const html2 = await fetchCategoryPage('/celulares-e-smartphones/l/te/', 2);
  const prod2 = extractProductsFromLdJson(html2);
  console.log(`Page 2: ${prod2.length} products. First: ${prod2[0]?.name}`);
}

test();
