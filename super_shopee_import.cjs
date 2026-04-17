const crypto = require('crypto');
const fs = require('fs');

const appId = "18386520108";
const secret = "GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH";

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

async function callShopeeGraphQL(payload) {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const sigInput = appId + timestamp + body + secret;
  const signature = crypto.createHash('sha256').update(sigInput).digest('hex');

  const res = await fetch('https://open-api.affiliate.shopee.com.br/graphql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`,
    },
    body,
  });
  return res.json();
}

async function run() {
  const allProducts = [];
  const seenNames = new Set();
  const pages = 100;

  console.log(`Starting Shopee Mass Import (${pages} pages)...`);

  const query = `
    query($limit: Int, $page: Int, $listType: Int, $isAMSOffer: Boolean) {
      productOfferV2(limit: $limit, page: $page, listType: $listType, isAMSOffer: $isAMSOffer) {
        nodes {
          productName
          productLink
          imageUrl
          priceMin
          priceDiscountRate
        }
      }
    }
  `;

  for (let p = 1; p <= pages; p++) {
    console.log(`Fetching Shopee Page ${p}...`);
    try {
      const data = await callShopeeGraphQL({
        query,
        variables: { limit: 50, page: p, listType: 2, isAMSOffer: true }
      });
      const nodes = data?.data?.productOfferV2?.nodes || [];
      if (!nodes.length) break;

      for (const node of nodes) {
        if (!seenNames.has(node.productName)) {
          seenNames.add(node.productName);
          const price = parseFloat(node.priceMin);
          const disc = parseFloat(node.priceDiscountRate || 0);
          const oldPrice = disc > 0 ? price / (1 - disc/100) : price * 1.15;

          allProducts.push({
            id: crypto.randomUUID(),
            name: node.productName.slice(0, 180),
            slug: generateSlug(node.productName),
            image_url: node.imageUrl,
            price: Math.round(price * 100) / 100,
            old_price: Math.round(oldPrice * 100) / 100,
            affiliate_url: node.productLink,
            product_link: node.productLink,
            platform: 'shopee',
            category: 'Ofertas',
            description: 'Oferta Shopee importada via Robô Rede Brasil.'
          });
        }
      }
      console.log(` -> Total: ${allProducts.length}`);
      await new Promise(r => setTimeout(r, 200));
    } catch(e) {
      console.log('Error at page', p, e.message);
    }
  }

  let sql = '';
  for (const p of allProducts) {
    const nameStr = p.name.replace(/'/g, "''");
    const slugStr = p.slug.replace(/'/g, "''");
    const imgStr = p.image_url.replace(/'/g, "''");
    const descStr = p.description.replace(/'/g, "''");
    const plStr = p.product_link.replace(/'/g, "''");
    sql += `INSERT OR IGNORE INTO products (id, name, slug, image_url, price, old_price, description, bullet_points, affiliate_url, product_link, platform, category) VALUES ('${p.id}', '${nameStr}', '${slugStr}', '${imgStr}', ${p.price}, ${p.old_price}, '${descStr}', '[]', '${plStr}', '${plStr}', 'shopee', 'Ofertas');\n`;
  }
  fs.writeFileSync('shopee_super_import.sql', sql);
  console.log(`Generated shopee_super_import.sql with ${allProducts.length} items.`);
}

run();
