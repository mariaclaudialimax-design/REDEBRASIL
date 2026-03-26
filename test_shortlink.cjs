const crypto = require('crypto');

const appId = '18386520108';
const secret = 'GGHJYXNCHNE3PF22V63VA4VPCPEG2TOH';
const apiBase = 'https://open-api.affiliate.shopee.com.br/graphql';

async function testGenerateShortLink() {
  // Testar com link CRU do produto
  const originUrl = 'https://shopee.com.br/product/1103946075/22597120770';
  const subIds = ['redebrasil', 'redirect', 'testprod'];

  const query = `
    mutation($input: ShortLinkInput!) {
      generateShortLink(input: $input) { shortLink }
    }
  `;
  const variables = { input: { originUrl, subIds } };
  const body = JSON.stringify({ query, variables });
  const timestamp = Math.floor(Date.now() / 1000);
  
  const sig = crypto.createHash('sha256')
    .update(appId + timestamp + body + secret)
    .digest('hex');

  console.log('=== Testando generateShortLink com link CRU ===');
  console.log('originUrl:', originUrl);
  console.log('subIds:', subIds);

  const res = await fetch(apiBase, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `SHA256 Credential=${appId}, Timestamp=${timestamp}, Signature=${sig}`
    },
    body
  });

  const data = await res.json();
  console.log('Response:', JSON.stringify(data, null, 2));
  
  if (data.data?.generateShortLink?.shortLink) {
    console.log('\n✅ ShortLink gerado:', data.data.generateShortLink.shortLink);
  } else {
    console.log('\n❌ Falhou:', data.errors || 'sem shortLink');
  }
}

testGenerateShortLink().catch(console.error);
