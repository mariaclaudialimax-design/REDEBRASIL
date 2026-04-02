require('dotenv').config();

const AWIN_API_TOKEN = process.env.AWIN_API_TOKEN;
const PUBLISHER_ID = process.env.AWIN_PUBLISHER_ID;
const BASE_URL = 'https://api.awin.com';

async function testAwin() {
  try {
    if (!AWIN_API_TOKEN || !PUBLISHER_ID) {
      throw new Error('Defina AWIN_API_TOKEN e AWIN_PUBLISHER_ID no .env antes de rodar o teste.');
    }

    console.log('Testando conexao com Awin...');

    const progRes = await fetch(`${BASE_URL}/publishers/${PUBLISHER_ID}/programmes?relationship=joined`, {
      headers: {
        Authorization: `Bearer ${AWIN_API_TOKEN}`,
      },
    });

    if (!progRes.ok) {
      throw new Error(`ProgRes HTTP error: ${progRes.status} ${progRes.statusText}`);
    }

    const programmes = await progRes.json();
    console.log(`Programas afiliados (Total): ${programmes.length}`);

    if (programmes.length > 0) {
      console.log(
        'Exemplos de anunciantes:',
        programmes.slice(0, 3).map((p) => ({ id: p.id, name: p.name }))
      );

      const firstAdvertiserId = programmes[0].id;

      const linkRes = await fetch(`${BASE_URL}/publishers/${PUBLISHER_ID}/generatelink`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${AWIN_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          advertiserId: firstAdvertiserId,
          destinationUrl: programmes[0].displayUrl || 'https://www.google.com',
          shorten: true,
        }),
      });

      if (!linkRes.ok) {
        const errData = await linkRes.text();
        throw new Error(`LinkRes HTTP error: ${linkRes.status} ${errData}`);
      }

      const linkData = await linkRes.json();
      console.log('\nLink gerado com sucesso:');
      console.log(linkData);
    } else {
      console.log('Nenhum programa afiliado encontrado.');
    }
  } catch (err) {
    console.error('Erro na API da Awin:', err.message);
  }
}

testAwin();
