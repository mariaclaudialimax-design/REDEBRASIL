const token = '8514209520:AAHX7gn2iWSE0IVVtVvMXLkB0E1ampp_jZU';

async function getUpdates() {
  const url = `https://api.telegram.org/bot${token}/getUpdates`;
  console.log(`Buscando as conversas em que o bot está...`);
  
  try {
    const res = await fetch(url);
    const data = await res.json();
    console.log(JSON.stringify(data, null, 2));
  } catch(e) {
    console.error('Erro:', e);
  }
}

getUpdates();
