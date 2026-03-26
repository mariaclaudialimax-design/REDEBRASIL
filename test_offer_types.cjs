const crypto = require('crypto');
const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function test(label, query, variables) {
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ query, variables });
    const sig = crypto.createHash('sha256').update(appId + timestamp + body + secret).digest('hex');
    const r = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}` },
        body
    });
    const data = await r.json();
    console.log(`\n=== ${label} ===`);
    if (data.errors) { console.log('ERRORS:', data.errors[0].message); return; }
    const nodes = (data.data?.shopeeOfferV2?.nodes) || (data.data?.productOfferV2?.nodes) || [];
    nodes.slice(0, 3).forEach(p => {
        const name = p.offerName || p.productName || '?';
        const comm = p.commissionRate || p.ratioCommission || '?';
        const price = p.price || p.priceMin || '?';
        console.log(`  "${name?.slice(0,35)}" | comm: ${comm} = ${(parseFloat(comm)*100).toFixed(1)}% | R$${price}`);
    });
    console.log(`  total results: ${nodes.length}`);
}

// shopeeOfferV2 - Oferta da Shopee / Loja (usa offerName, offerLink)
const shopeeQuery = `
    query($limit: Int, $sortType: Int, $listType: Int) {
        shopeeOfferV2(limit: $limit, sortType: $sortType, listType: $listType) {
            nodes { offerName offerLink imageUrl commissionRate }
        }
    }
`;

// productOfferV2 - Oferta de produto (usa productName, productLink)
const productQuery = `
    query($keyword: String, $limit: Int, $sortType: Int, $listType: Int) {
        productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType, listType: $listType) {
            nodes { productName productLink imageUrl priceMin commissionRate }
        }
    }
`;

(async () => {
    // shopeeOfferV2 = Oferta Shopee / Oferta da Loja
    await test('shopeeOfferV2 - sortType 1', shopeeQuery, { limit: 5, sortType: 1 });
    await test('shopeeOfferV2 - listType 1', shopeeQuery, { limit: 5, listType: 1 });
    await test('shopeeOfferV2 - listType 2', shopeeQuery, { limit: 5, listType: 2 });
    await test('shopeeOfferV2 - listType 3', shopeeQuery, { limit: 5, listType: 3 });

    // productOfferV2 com limit maior
    await test('productOfferV2 - limit 50 listType 2', productQuery, { limit: 50, listType: 2 });
    await test('productOfferV2 - keyword vazio listType 2 limit 100', productQuery, { limit: 100, listType: 2 });
    
    // isAMSOffer test
    const amsQuery = `
        query($limit: Int, $isAMSOffer: Boolean) {
            productOfferV2(limit: $limit, isAMSOffer: $isAMSOffer, listType: 2) {
                nodes { productName productLink imageUrl priceMin commissionRate }
            }
        }
    `;
    await test('productOfferV2 - isAMSOffer true', amsQuery, { limit: 5, isAMSOffer: true });
})();
