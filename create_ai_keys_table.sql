-- Tabela para gerenciar chaves de IA (Gemini, etc.) com rotação e monitoramento de cota
CREATE TABLE IF NOT EXISTS ai_keys (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    provider TEXT NOT NULL DEFAULT 'gemini', -- 'gemini', 'openai', etc.
    key_value TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'quota_hit', 'invalid', 'inactive'
    usage_count INTEGER DEFAULT 0,
    quota_limit INTEGER DEFAULT 1500, -- Limite diário médio
    last_used_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_error_at TIMESTAMP WITH TIME ZONE,
    last_error_msg TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Ativar RLS (Row Level Security)
ALTER TABLE ai_keys ENABLE ROW LEVEL SECURITY;

-- Permitir que admins façam tudo (leitura e escrita)
CREATE POLICY "Admins can do everything in ai_keys"
ON ai_keys FOR ALL
TO authenticated
USING (auth.jwt() ->> 'email' = 'hrique14@gmail.com'); -- Seu email de admin
