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
    if (data.errors) { console.log('ERRORS:', JSON.stringify(data.errors)); return; }
    const nodes = data.data?.productOfferV2?.nodes || [];
    nodes.slice(0, 3).forEach(p => {
        console.log(`  ${p.productName?.slice(0,40)} | commissionRate: ${p.commissionRate} | priceMin: ${p.priceMin}`);
    });
    console.log(`  Total results: ${nodes.length}`);
}

const baseQuery = `
    query($keyword: String, $limit: Int, $sortType: Int, $listType: Int) {
        productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType, listType: $listType) {
            nodes { productName imageUrl productLink priceMin commissionRate }
        }
    }
`;

(async () => {
    // Test 1: Keyword search
    await test('Keyword search - fone', baseQuery, { keyword: 'fone', limit: 3, sortType: 1 });
    
    // Test 2: sortType 5 (maior comissão)
    await test('sortType: 5 (maior comissão %)', baseQuery, { keyword: 'fone', limit: 3, sortType: 5 });
    
    // Test 3: listType 2 (top performing) - no keyword
    await test('listType: 2 (top performing, no keyword)', baseQuery, { limit: 3, sortType: 1, listType: 2 });
    
    // Test 4: listType 1
    await test('listType: 1 (highest commission, no keyword)', baseQuery, { limit: 3, sortType: 1, listType: 1 });
    
    // Test 5: sortType 2 mais vendidos com keyword
    await test('keyword+sortType:2 (mais vendidos)', baseQuery, { keyword: 'fone', limit: 3, sortType: 2 });
})();
