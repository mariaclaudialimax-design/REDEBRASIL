const crypto = require('crypto');
const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function test(label, variables) {
    const timestamp = Math.floor(Date.now() / 1000);
    const query = `
        query($keyword: String, $limit: Int, $sortType: Int, $listType: Int, $isAMSOffer: Boolean, $isKeySeller: Boolean) {
            productOfferV2(keyword: $keyword, limit: $limit, sortType: $sortType, listType: $listType, isAMSOffer: $isAMSOffer, isKeySeller: $isKeySeller) {
                nodes { productName productLink imageUrl priceMin commissionRate }
            }
        }
    `;
    const body = JSON.stringify({ query, variables });
    const timestamp2 = Math.floor(Date.now() / 1000);
    const sig = crypto.createHash('sha256').update(appId + timestamp2 + body + secret).digest('hex');
    const r = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp2}, Signature=${sig}` },
        body
    });
    const data = await r.json();
    console.log(`\n=== ${label} ===`);
    if (data.errors) { console.log('ERRORS:', data.errors[0].message); return; }
    const nodes = data.data?.productOfferV2?.nodes || [];
    const commRates = nodes.map(p => (parseFloat(p.commissionRate)*100).toFixed(0)+'%').join(', ');
    console.log(`  total: ${nodes.length} | comissões: ${commRates}`);
    nodes.slice(0,2).forEach(p => console.log(`    "${p.productName?.slice(0,40)}" R$${p.priceMin}`));
}

(async () => {
    await test('isAMSOffer=true, listType 2, limit 50', { limit: 50, listType: 2, isAMSOffer: true });
    await test('isAMSOffer=true, sem listType, limit 50', { limit: 50, isAMSOffer: true });
    await test('isAMSOffer=true + keyword, limit 20', { limit: 20, listType: 2, isAMSOffer: true, keyword: 'cama' });
    await test('isKeySeller=true, listType 2, limit 20', { limit: 20, listType: 2, isKeySeller: true });
    await test('isAMSOffer=true + isKeySeller=true, listType 2', { limit: 20, listType: 2, isAMSOffer: true, isKeySeller: true });
    
    // shopeeOfferV2 sem listType
    const shopQuery = `
        query($limit: Int, $sortType: Int) {
            shopeeOfferV2(limit: $limit, sortType: $sortType) {
                nodes { offerName offerLink imageUrl commissionRate }
            }
        }
    `;
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ query: shopQuery, variables: { limit: 5, sortType: 1 } });
    const sig = crypto.createHash('sha256').update(appId + timestamp + body + secret).digest('hex');
    const r = await fetch(apiBase, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}` }, body });
    const d = await r.json();
    console.log('\n=== shopeeOfferV2 sem listType ===');
    if (d.errors) { console.log('ERROR:', d.errors[0].message); return; }
    const ns = d.data?.shopeeOfferV2?.nodes || [];
    console.log('  total:', ns.length);
    ns.forEach(p => console.log(`  "${p.offerName?.slice(0,40)}" comm: ${(parseFloat(p.commissionRate)*100).toFixed(0)}%`));
})();
