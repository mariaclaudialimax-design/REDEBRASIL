const URL = 'https://api-evo.redebrasilofertas.com.br';
const KEY = 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = 'Grupo 1';
const NUMBER = '120363425524725766@g.us';

async function doubleShot() {
  const encInstance = encodeURIComponent(INSTANCE);
  console.log(`📡 Testando 'Disparo Duplo' (Imagem + Texto Separado)...`);
  
  try {
    // 1. Enviar a Imagem primeiro (com legenda curta)
    const resImage = await fetch(`${URL}/message/sendMedia/${encInstance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': KEY },
      body: JSON.stringify({
        number: NUMBER,
        mediatype: "image",
        caption: "🔥 PRODUTO EM OFERTA!", // Legenda curta só para o título
        media: "https://redebrasilofertas.com.br/logo.png"
      })
    });

    // 2. Enviar o Link como texto puro logo em seguida
    const resText = await fetch(`${URL}/message/sendText/${encInstance}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': KEY },
      body: JSON.stringify({
        number: NUMBER,
        text: "✅ Compre Agora Aqui:\nhttps://redebrasilofertas.com.br/r/duplo",
        linkPreview: true
      })
    });

    console.log(`✅ Disparado Duo! Verifique se o segundo link ficou verde.`);
  } catch (e) {
    console.error(`❌ Erro:`, e.message);
  }
}

doubleShot();
