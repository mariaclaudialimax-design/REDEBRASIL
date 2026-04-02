require('dotenv').config();

const AWIN_API_TOKEN = process.env.AWIN_API_TOKEN;
const PUBLISHER_ID = process.env.AWIN_PUBLISHER_ID;

async function verifyPromotions() {
  console.log('Verificando API de promocoes...');

  try {
    if (!AWIN_API_TOKEN || !PUBLISHER_ID) {
      throw new Error('Defina AWIN_API_TOKEN e AWIN_PUBLISHER_ID no .env antes de rodar o teste.');
    }

    const res = await fetch(`https://api.awin.com/publishers/${PUBLISHER_ID}/promotions?status=active`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${AWIN_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
    });

    if (!res.ok) {
      console.log(`Erro GET: ${res.status} ${await res.text()}`);

      console.log('Tentando via POST...');
      const postRes = await fetch(`https://api.awin.com/publishers/${PUBLISHER_ID}/promotions`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${AWIN_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          limit: 10,
        }),
      });
      console.log(`POST status: ${postRes.status}`);
      console.log(await postRes.text());
    } else {
      console.log('GET retornou com sucesso.');
      const data = await res.json();
      console.log(JSON.stringify(data).substring(0, 500));
    }
  } catch (err) {
    console.error('Falha:', err.message || err);
  }
}

verifyPromotions();
