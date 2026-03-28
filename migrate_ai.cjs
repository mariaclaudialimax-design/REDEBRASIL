const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);

async function migrate() {
    console.log('--- Criando Tabela AI Keys ---');
    const { error } = await supabase.rpc('exec_sql', { 
        sql_string: `
            CREATE TABLE IF NOT EXISTS ai_keys (
                id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
                provider TEXT NOT NULL DEFAULT 'gemini',
                key_value TEXT NOT NULL UNIQUE,
                status TEXT NOT NULL DEFAULT 'active',
                usage_count INTEGER DEFAULT 0,
                quota_limit INTEGER DEFAULT 1500,
                last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                last_error_at TIMESTAMP WITH TIME ZONE,
                last_error_msg TEXT,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );

            -- Habilitar RLS
            ALTER TABLE ai_keys ENABLE ROW LEVEL SECURITY;
        `
    }).catch(e => ({ error: e }));

    if (error) {
        console.error('Erro ao criar tabela (RPC exec_sql pode não existir):', error);
        console.log('Tente rodar o SQL manualmente no editor de SQL do Supabase!');
    } else {
        console.log('Tabela criada com sucesso!');
    }
}

migrate();
