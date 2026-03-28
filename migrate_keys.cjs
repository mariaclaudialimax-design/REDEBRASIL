const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);
const GEMINI_KEYS = (process.env.GEMINI_API_KEY || '').split(',').map(k => k.trim()).filter(Boolean);

async function migrate() {
    console.log(`🚀 Migrando ${GEMINI_KEYS.length} chaves para o Banco...`);
    
    for (const key of GEMINI_KEYS) {
        const { error } = await supabase.from('ai_keys').upsert({
            key_value: key,
            provider: 'gemini',
            status: 'active',
            usage_count: 0
        }, { onConflict: 'key_value' });
        
        if (error) console.error(`❌ Erro ao migrar chave ${key.substring(0,8)}:`, error.message);
        else console.log(`✅ Chave ${key.substring(0,8)}... migrada com sucesso!`);
    }
    
    console.log('🏁 Migração concluída!');
}

migrate();
