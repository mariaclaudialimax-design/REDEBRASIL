const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function testPriceFields() {
  const query = `
    query($limit: Int) {
        productOfferV2(limit: $limit, listType: 2) {
            nodes {
                productName
                priceMin
                priceMax
                priceDiscountRate
                # Testando campos de preço original prováveis
                priceBeforeDiscount
                originalPrice
            }
        }
    }
  `;
  const variables = { limit: 5 };
  const body = JSON.stringify({ query, variables });
  const timestamp = Math.floor(Date.now() / 1000);
  const sig = crypto.createHash('sha256').update(appId + timestamp + body + secret).digest('hex');

  const res = await fetch(apiBase, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
    },
    body
  });

  const data = await res.json();
  console.log('--- Teste de Campos de Preço ---');
  if (data.errors) {
    console.log('Erro de campos:', data.errors.map(e => e.message).join(', '));
  } else {
    console.log(JSON.stringify(data.data?.productOfferV2?.nodes[0], null, 2));
  }
}

testPriceFields();
