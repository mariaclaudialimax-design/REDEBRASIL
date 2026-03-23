-- Tabela de Perfis de Usuário (estendendo o Auth do Supabase)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  avatar_url TEXT,
  role TEXT DEFAULT 'user',
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- Tabela de Cupons
CREATE TABLE IF NOT EXISTS coupons (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  code TEXT NOT NULL,
  description TEXT,
  discount_value TEXT,
  platform TEXT NOT NULL,
  affiliate_url TEXT NOT NULL,
  expiry_date TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- Tabela de Comentários
CREATE TABLE IF NOT EXISTS comments (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW())
);

-- Habilitar RLS (Row Level Security)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE coupons ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments ENABLE ROW LEVEL SECURITY;

-- Tabela para rastreio de Visitas (Page Views)
CREATE TABLE IF NOT EXISTS public.page_views (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    visitor_id TEXT, -- ID anônimo (cookie/ip)
    path TEXT, -- Página acessada
    referrer TEXT,
    user_agent TEXT,
    ip_address TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Tabela para Conversões (Vendas Reais Shopee/Outros)
CREATE TABLE IF NOT EXISTS public.conversions (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    order_id TEXT UNIQUE,
    product_id TEXT,
    platform TEXT,
    amount DECIMAL,
    commission DECIMAL,
    status TEXT DEFAULT 'pending', -- pending, paid, cancelled
    external_id TEXT, -- ID que liga ao clique original para CAPI
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Atualizar View de Performance para o Funil Completo
DROP VIEW IF EXISTS public.funnel_stats;
CREATE OR REPLACE VIEW public.funnel_stats AS
SELECT 
    (SELECT COUNT(*) FROM page_views) as total_visits,
    (SELECT COUNT(*) FROM clicks_tracking) as total_clicks,
    (SELECT COUNT(*) FROM conversions WHERE status = 'paid') as total_sales,
    (SELECT SUM(amount) FROM conversions WHERE status = 'paid') as total_revenue,
    (SELECT SUM(commission) FROM conversions WHERE status = 'paid') as total_commission;

ALTER TABLE page_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversions ENABLE ROW LEVEL SECURITY;

-- Políticas para Admin ver tudo
CREATE POLICY "Admins podem ver visitas" ON page_views FOR SELECT USING (true);
CREATE POLICY "Admins podem ver conversões" ON conversions FOR SELECT USING (true);

-- Políticas básicas (Resetando para garantir aplicação)
DROP POLICY IF EXISTS "Perfis são públicos" ON profiles;
CREATE POLICY "Perfis são públicos" ON profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Usuários podem atualizar seus próprios perfis" ON profiles;
CREATE POLICY "Usuários podem atualizar seus próprios perfis" ON profiles FOR UPDATE USING (auth.uid() = id);

DROP POLICY IF EXISTS "Cupons são públicos" ON coupons;
CREATE POLICY "Cupons são públicos" ON coupons FOR SELECT USING (true);

DROP POLICY IF EXISTS "Comentários são públicos" ON comments;
CREATE POLICY "Comentários são públicos" ON comments FOR SELECT USING (true);

DROP POLICY IF EXISTS "Usuários logados podem comentar" ON comments;
CREATE POLICY "Usuários logados podem comentar" ON comments FOR INSERT WITH CHECK (auth.role() = 'authenticated');

