async function triggerMiner() {
  console.log('🚀 Disparando Minerador de Teste (Global Fetch)...');
  try {
    const res = await fetch('http://localhost:3000/api/shopee-auto-miner', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    
    console.log('📊 Status da Resposta:', res.status);
    const text = await res.text();
    console.log('📝 Resposta Raw:', text);
  } catch (e) {
    console.error('❌ Falha na conexão:', e.message);
  }
}

triggerMiner();
