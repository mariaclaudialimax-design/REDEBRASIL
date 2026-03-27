const URL = 'https://api-evo.redebrasilofertas.com.br';
const KEY = 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = 'Grupo 1';
const NUMBER = '120363425524725766@g.us';

async function testGoogle() {
  const encInstance = encodeURIComponent(INSTANCE);
  console.log(`📡 Testando Link do GOOGLE para prova de reputação...`);
  
  try {
    const res = await fetch(`${URL}/message/sendMedia/${encInstance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': KEY },
      body: JSON.stringify({
        number: NUMBER,
        mediatype: "image",
        caption: "Teste de Reputação:\nhttps://google.com",
        media: "https://redebrasilofertas.com.br/logo.png",
        linkPreview: true
      })
    });
    const data = await res.json();
    console.log(`✅ Resposta:`, data.status || 'OK');
  } catch (e) {
    console.error(`❌ Erro:`, e.message);
  }
}

testGoogle();
