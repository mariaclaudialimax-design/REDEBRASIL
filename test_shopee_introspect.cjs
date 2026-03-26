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
    console.log(JSON.stringify(data.data, null, 2));
}

const productUrl = 'https://shopee.com.br/product/933390061/23998856979';

(async () => {
    // Introspect the generateShortLink mutation to see actual args
    await test('Introspect generateShortLink', `
        query {
            __type(name: "Mutation") {
                fields {
                    name
                    args { name type { name kind ofType { name kind } } }
                }
            }
        }
    `, {});

    // Try input object style
    await test('generateShortLink input object', `
        mutation {
            generateShortLink(input: { originUrl: "${productUrl}", subId1: "redebrasil" }) {
                shortLink
            }
        }
    `, {});

    // Try without args (to see what fields are available)
    await test('generateShortLink no args', `
        mutation {
            generateShortLink {
                shortLink
            }
        }
    `, {});
})();
