const crypto = require('crypto');
const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function test(label, variables) {
    const timestamp = Math.floor(Date.now() / 1000);
    const query = `
        query($keyword: String, $limit: Int, $sortType: Int, $listType: Int) {
            productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType, listType: $listType) {
                nodes { productName imageUrl productLink priceMin commissionRate }
            }
        }
    `;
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
    const nodes = data.data?.productOfferV2?.nodes || [];
    nodes.slice(0,3).forEach(p => console.log(`  "${p.productName?.slice(0,35)}" | comm: ${p.commissionRate} (= ${(parseFloat(p.commissionRate)*100).toFixed(1)}%) | R$${p.priceMin}`));
    console.log(`  total: ${nodes.length}`);
}

(async () => {
    // Keyword com sortType 1 (relevancia) - versão simplificada
    await test('keyword fone + sortType 1 (relevancia)', { keyword: 'fone', limit: 3, sortType: 1 });
    
    // listType variations
    await test('listType 2 + limit 10', { limit: 10, listType: 2 });
    await test('listType 3', { limit: 5, listType: 3 });
    await test('listType 4', { limit: 5, listType: 4 });
    await test('listType 5', { limit: 5, listType: 5 });
    
    // SEM keyword, SEM listType - sortType 5 (maior comissão)
    await test('sortType 5 sem keyword nem listType', { limit: 5, sortType: 5 });
    await test('sortType 2 sem keyword nem listType', { limit: 5, sortType: 2 });
    
    // Keyword + listType 2
    await test('keyword + listType 2', { keyword: 'camisa', limit: 5, listType: 2 });
})();
