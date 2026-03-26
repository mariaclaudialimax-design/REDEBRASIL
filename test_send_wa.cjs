const dot = require('dotenv').config();

const URL = process.env.EVOLUTION_API_URL || 'https://api-evo.redebrasilofertas.com.br';
const KEY = process.env.EVOLUTION_API_KEY || 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = process.env.EVOLUTION_INSTANCE_NAME || 'Grupo 1';
const NUMBER = process.env.EVOLUTION_WA_GROUP_ID || '120363425524725766@g.us';

async function testSend() {
  const encInstance = encodeURIComponent(INSTANCE);
  console.log(`Testando DISPARO no Evolution no endpoint: ${URL}/message/sendMedia/${encInstance}`);
  console.log(`Para o grupo: ${NUMBER}`);
  
  try {
    const res = await fetch(`${URL}/message/sendMedia/${encInstance}`, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'apikey': KEY 
      },
      body: JSON.stringify({
        number: NUMBER,
        mediatype: "image",
        mimetype: "image/jpeg",
        caption: "🚨 Teste de disparo de Imagem direto da VPS!",
        media: "https://github.com/edent/SuperTinyIcons/raw/master/images/svg/whatsapp.svg",
        fileName: "test.jpg"
      })
    });

    const data = await res.json();
    if (!res.ok) {
        console.log(`ERRO DE REDE/API: HTTP ${res.status}`);
    }
    console.log("Resposta final do Disparo:", JSON.stringify(data, null, 2));
    
  } catch(e) {
    console.error("ERRO FATAL:", e.message);
  }
}

testSend();
