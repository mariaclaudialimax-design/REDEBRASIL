const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

async function getActiveKeys() {
    const { data } = await supabase.from('ai_keys').select('*').eq('status', 'active').eq('provider', 'gemini');
    return data || [];
}

const categories = [
  'Eletrônicos', 'Casa e Decoração', 'Moda e Acessórios', 'Beleza e Saúde', 
  'Brinquedos e Hobbies', 'Esportes e Lazer', 'Automotivo', 'Bebês', 'Alimentos e Bebidas'
];

async function categorizeBatch(products, apiKey) {
  const productList = products.map(p => `[ID: ${p.id}] NOME: ${p.name} (R$ ${p.price})`).join('\n');
  
  const prompt = `Aja como especialista em e-commerce. Classifique os produtos abaixo nas categorias: ${categories.join(', ')}.
    Sal Rosa, Castanhas e Farinhas são 'Alimentos e Bebidas'. 
    Responda APENAS um JSON no formato: [{"id": "identificador_unico", "category": "Nome da Categoria"}]
    
    LISTA DE PRODUTOS:
    ${productList}`;
  
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { response_mime_type: "application/json" }
      })
    });
    
    if (!res.ok) return { error: res.status };
    const data = await res.json();
    return JSON.parse(data.candidates[0].content.parts[0].text);
  } catch (err) {
    return { error: err.message };
  }
}

async function start() {
  console.log('🚀 Iniciando Super Faxina de Categorias (Batch Mode)...');
  
  const { data: products, error } = await supabase
    .from('products')
    .select('id, name, price, category');

  if (error) {
    console.error('Erro ao buscar produtos:', error);
    process.exit(1);
  }

  // Filtrando produtos para corrigir (Geral, ou categorias suspeitas para itens de alimento)
  // Ou simplesmente todos os que o Sr considerar inconsistentes
  const toFix = products.filter(p => 
    !p.category || 
    p.category === 'Geral' || 
    p.category === 'Casa e Decoração' || 
    p.category === 'Beleza e Saúde'
  );

  console.log(`📦 Processando ${toFix.length} produtos em lotes de 20...`);

  const GEMINI_KEYS = await getActiveKeys();
  if (GEMINI_KEYS.length === 0) {
    console.error('❌ Nenhuma chave de IA ATIVA encontrada no banco!');
    process.exit(1);
  }

  const batchSize = 20;
  let keyIndex = 0;

  for (let i = 0; i < toFix.length; i += batchSize) {
    const batch = toFix.slice(i, i + batchSize);
    const keyObj = GEMINI_KEYS[keyIndex % GEMINI_KEYS.length];
    
    console.log(`📡 Processando Lote ${Math.floor(i/batchSize) + 1} com chave ${keyObj.key_value.substring(0,8)}...`);
    
    const results = await categorizeBatch(batch, keyObj.key_value);
    
    if (results && !results.error && Array.isArray(results)) {
      for (const res of results) {
        if (res.id && res.category) {
            await supabase.from('products').update({ category: res.category }).eq('id', res.id);
        }
      }
      // ✅ SUCESSO: Atualiza uso
      await supabase.from('ai_keys').update({ usage_count: (keyObj.usage_count || 0) + 1 }).eq('id', keyObj.id);
    } else {
      if (results?.error === 429) {
          console.warn(`🔋🚫 Cota Excedida para chave ${keyObj.key_value.substring(0,8)}. Marcando e tentando próxima...`);
          await supabase.from('ai_keys').update({ status: 'quota_hit' }).eq('id', keyObj.id);
      }
      keyIndex++;
      i -= batchSize; 
      await new Promise(r => setTimeout(r, 2000));
    }
    
    // Pequena pausa entre lotes
    await new Promise(r => setTimeout(r, 1000));
  }

  console.log('🏁 FAXINA COMPLETA! Todas as categorias sincronizadas.');
}

start();
