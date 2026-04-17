const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function testShopee() {
    const timestamp = Math.floor(Date.now() / 1000);
    const query = `
        query($limit: Int, $page: Int, $listType: Int, $isAMSOffer: Boolean) {
            productOfferV2(limit: $limit, page: $page, listType: $listType, isAMSOffer: $isAMSOffer) {
                nodes {
                    productName
                    productLink
                    imageUrl
                    priceMin
                    commissionRate
                }
            }
        }
    `;
    const variables = { limit: 5, page: 1, listType: 2, isAMSOffer: true };
    const body = JSON.stringify({ query, variables });
    
    // Shopee Signature: SHA256(AppId + Timestamp + Body + AppSecret)
    const signaturePayload = appId + timestamp + body + secret;
    const signature = crypto.createHash('sha256').update(signaturePayload).digest('hex');

    console.log(`Payload: ${signaturePayload}`);
    console.log(`Signature: ${signature}`);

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
