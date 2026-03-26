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
    console.log(JSON.stringify(data.data, null, 2));
}

const productUrl = 'https://shopee.com.br/product/933390061/23998856979';

(async () => {
    // Introspect ShortLinkInput to see its fields
    await test('Introspect ShortLinkInput', `
        query {
            __type(name: "ShortLinkInput") {
                name
                inputFields {
                    name
                    description
                    type { name kind ofType { name kind } }
                }
            }
        }
    `, {});

    // Test with input object (correct format)
    await test('generateShortLink with input object', `
        mutation($input: ShortLinkInput!) {
            generateShortLink(input: $input) {
                shortLink
            }
        }
    `, { input: { originUrl: productUrl } });

    // Test with subId1
    await test('generateShortLink with input + subId1', `
        mutation($input: ShortLinkInput!) {
            generateShortLink(input: $input) {
                shortLink
            }
        }
    `, { input: { originUrl: productUrl, subId1: 'redebrasil' } });
})();
