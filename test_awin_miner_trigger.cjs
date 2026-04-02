require('dotenv').config();

async function triggerAwinMiner() {
  console.log('Disparando Awin Miner...');
  try {
    const res = await fetch('http://127.0.0.1:8788/api/awin-auto-miner', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Cron-Secret': process.env.CRON_SECRET || '',
      },
    });

    console.log('Status da resposta:', res.status);
    const text = await res.text();
    console.log('Resposta raw:', text);
  } catch (e) {
    console.error('Falha na conexao:', e.message);
  }
}

triggerAwinMiner();
