-- Tabela para rastreamento avançado de cliques e enriquecimento de dados (CAPI)
CREATE TABLE IF NOT EXISTS clicks_tracking (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()),
    product_id UUID REFERENCES products(id),
    platform TEXT, -- ex: 'shopee', 'amazon'
    fbp TEXT, -- Facebook Browser ID
    fbc TEXT, -- Facebook Click ID
    ip_address TEXT,
    user_agent TEXT,
    user_email TEXT, -- Enriquecimento (se disponível)
    user_phone TEXT, -- Enriquecimento (se disponível)
    shopee_subid TEXT UNIQUE, -- ID que será enviado para a Shopee no subId1
    city TEXT,
    region TEXT,
    postal_code TEXT,
    country TEXT,
    converted BOOLEAN DEFAULT false,

    converted_at TIMESTAMP WITH TIME ZONE,
    shopee_order_id TEXT
);

-- Index para busca rápida durante a sincronização de pedidos
CREATE INDEX IF NOT EXISTS idx_shopee_subid ON clicks_tracking(shopee_subid);

-- Habilitar RLS (Segurança)
ALTER TABLE clicks_tracking ENABLE ROW LEVEL SECURITY;

-- Política de inserção (Permitir inserção anônima para fluxos de clique)
CREATE POLICY "Permitir inserção de rastreio de cliques" ON clicks_tracking
    FOR INSERT WITH CHECK (true);

-- Política de visualização (Apenas admin)
CREATE POLICY "Apenas administradores podem ver rastreio de cliques" ON clicks_tracking
    FOR SELECT TO authenticated USING (
        EXISTS (
            SELECT 1 FROM profiles
            WHERE profiles.id = auth.uid() AND profiles.role = 'admin'
        )
    );
