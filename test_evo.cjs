const dot = require('dotenv').config();

const URL = process.env.EVOLUTION_API_URL || 'https://api-evo.redebrasilofertas.com.br';
const KEY = process.env.EVOLUTION_API_KEY || 'd7747ce88dd8558fa5f2423fbfc336c4';
const INSTANCE = process.env.EVOLUTION_INSTANCE_NAME || 'Grupo 1';

async function checkEvo() {
  console.log(`Testando Evolution no endpoint: ${URL}/instance/fetchInstances`);
  
  try {
    const res = await fetch(`${URL}/instance/fetchInstances`, {
      method: 'GET',
      headers: { 
        'Content-Type': 'application/json',
        'apikey': KEY 
      }
    });

    if (!res.ok) {
        console.log(`ERRO DE REDE/API: HTTP ${res.status}`);
    }
    const data = await res.json();
    console.log("Instâncias retornadas pelo servidor:", JSON.stringify(data, null, 2));
    
  } catch(e) {
    console.error("ERRO FATAL:", e.message);
  }
}

checkEvo();
