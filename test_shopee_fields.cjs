const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function testShopee() {
    const timestamp = Math.floor(Date.now() / 1000);
    // Introspection or at least query to get list of fields
    const query = `
        query {
            shopeeOfferV2(limit: 1) {
                nodes {
                    offerName
                    offerLink
                }
            }
        }
    `;
    const body = JSON.stringify({ query });
    
    // Shopee Signature: SHA256(AppId + Timestamp + Body + AppSecret)
    const signaturePayload = appId + timestamp + body + secret;
    const signature = crypto.createHash('sha256').update(signaturePayload).digest('hex');

    try {
        const response = await fetch(apiBase, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${signature}`
            },
            body
        });

        const data = await response.json();
        console.log('API Response:', JSON.stringify(data, null, 2));
    } catch (err) {
        console.error('Fetch Error:', err);
    }
}

testShopee();
