const URL = 'https://api-evo.redebrasilofertas.com.br';
const KEY = 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = 'Grupo 1';
const NUMBER = '120363425524725766@g.us';

async function runTests() {
  const encInstance = encodeURIComponent(INSTANCE);
  const mediaUrl = "https://redebrasilofertas.com.br/logo.png";
  
  const tests = [
    { 
      name: "Teste 1: linkPreview na raiz (CamelCase)",
      body: { number: NUMBER, mediatype: "image", mimetype: "image/png", caption: "Teste 1:\nhttps://redebrasilofertas.com.br/r/teste1", media: mediaUrl, linkPreview: true }
    },
    { 
      name: "Teste 2: link_preview na raiz (Underline)",
      body: { number: NUMBER, mediatype: "image", mimetype: "image/png", caption: "Teste 2:\nhttps://redebrasilofertas.com.br/r/teste2", media: mediaUrl, link_preview: true }
    },
    { 
      name: "Teste 3: linkPreview dentro de options",
      body: { number: NUMBER, mediatype: "image", mimetype: "image/png", caption: "Teste 3:\nhttps://redebrasilofertas.com.br/r/teste3", media: mediaUrl, options: { linkPreview: true } }
    }
  ];

  for (const t of tests) {
    console.log(`📡 Enviando ${t.name}...`);
    try {
      const res = await fetch(`${URL}/message/sendMedia/${encInstance}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': KEY },
        body: JSON.stringify(t.body)
      });
      const data = await res.json();
      console.log(`✅ Resposta ${t.name}:`, data.status || 'OK');
    } catch (e) {
      console.error(`❌ Erro no ${t.name}:`, e.message);
    }
  }
}

runTests();
