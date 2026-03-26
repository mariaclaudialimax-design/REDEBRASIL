const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function testShopee() {
    const timestamp = Math.floor(Date.now() / 1000);
    // EXACT query from shopee.js
    const query = `
            query($keyword: String, $limit: Int, $page: Int) {
                productOfferV2(keyword: $keyword, limit: $limit, page: $page, sortType: 1) {
                    nodes {
                        productName
                        productLink
                        imageUrl
                        priceMin
                        commissionRate
                    }
                    pageInfo {
                        totalCount
                    }
                }
            }
        `;
    const variables = { keyword: 'fone', limit: 12, page: 1 };
    const body = JSON.stringify({ query, variables });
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
