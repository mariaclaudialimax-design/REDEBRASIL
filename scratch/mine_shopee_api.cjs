
const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

function generateSlug(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80) + '-' + Math.random().toString(36).slice(2, 7);
}

async function fetchShopee(keyword, limit = 5) {
    const timestamp = Math.floor(Date.now() / 1000);
    const query = `
        query($keyword: String, $limit: Int, $sortType: Int, $listType: Int) {
            productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType, listType: $listType) {
                nodes { productName imageUrl productLink priceMin commissionRate }
            }
        }
    `;
    const variables = { keyword, limit, sortType: 2, listType: 1 }; // sortType 2 = Best sellers
    const body = JSON.stringify({ query, variables });
    const signaturePayload = appId + timestamp + body + secret;
    const signature = crypto.createHash('sha256').update(signaturePayload).digest('hex');

    const response = await fetch(apiBase, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`
        },
        body
    });
    const data = await response.json();
    return data?.data?.productOfferV2?.nodes || [];
}

async function run() {
    const brands = ['Xiaomi Oficial', 'Samsung Smartphone', 'Monitor AOC'];
    const allProducts = [];

    for (const brand of brands) {
        console.log(`Mining Shopee for ${brand}...`);
        const nodes = await fetchShopee(brand, 4);
        for (const node of nodes) {
            const price = parseFloat(node.priceMin);
            allProducts.push({
                id: crypto.randomUUID(),
                name: node.productName.slice(0, 180),
                slug: generateSlug(node.productName),
                image_url: node.imageUrl,
                price: Math.round(price * 100) / 100,
                old_price: Math.round(price * 1.2 * 100) / 100,
                affiliate_url: node.productLink,
                product_link: node.productLink,
                platform: 'shopee',
                category: 'Ofertas',
                description: `Oferta ${brand} oficial importada via API Shopee.`
            });
        }
    }

    console.log(JSON.stringify(allProducts.slice(0, 10), null, 2));
}

run();
