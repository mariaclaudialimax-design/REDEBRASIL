const crypto = require('crypto');
const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const affiliateId = '18386520108';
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
    console.log(JSON.stringify(data.data, null, 2));
}

const productUrl = 'https://shopee.com.br/product/933390061/23998856979';

(async () => {
    // Test 1: generateShortLink simples
    await test('generateShortLink simples', `
        mutation($originUrl: String!) {
            generateShortLink(originUrl: $originUrl) {
                shortLink
            }
        }
    `, { originUrl: productUrl });

    // Test 2: generateShortLink com subId1 (para rastreamento)
    await test('generateShortLink + subId1', `
        mutation($originUrl: String!, $subId1: String) {
            generateShortLink(originUrl: $originUrl, subId1: $subId1) {
                shortLink
            }
        }
    `, { originUrl: productUrl, subId1: 'teste_sub123' });

    // Test 3: generateShortLink com todos os subIds
    await test('generateShortLink + todos subIds', `
        mutation($originUrl: String!, $subId1: String, $subId2: String, $subId3: String) {
            generateShortLink(originUrl: $originUrl, subId1: $subId1, subId2: $subId2, subId3: $subId3) {
                shortLink
            }
        }
    `, { originUrl: productUrl, subId1: 'redebrasil', subId2: 'produto123', subId3: 'admin' });
    
    // Test 4: Tentar com URL já encurtada (productLink da API)
    const shopeeLink = 'https://s.shopee.com.br/5q3kMIUEhB';
    await test('generateShortLink com URL curta já existente', `
        mutation($originUrl: String!) {
            generateShortLink(originUrl: $originUrl) { shortLink }
        }
    `, { originUrl: shopeeLink });
})();
