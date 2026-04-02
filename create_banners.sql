-- Run this in your Supabase SQL Editor
CREATE TABLE IF NOT EXISTS banners (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  image_mobile_url TEXT,
  target_url TEXT,
  position TEXT NOT NULL CHECK (position IN ('home_top', 'hero_feature', 'feed_inline', 'sidebar', 'mobile_bottom')),
  active BOOLEAN DEFAULT true,
  order_index INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Habilitar RLS (Row Level Security)
ALTER TABLE banners ENABLE ROW LEVEL SECURITY;

-- Políticas de Segurança
-- 1. Qualquer um pode ler os banners ativos (necessário para o Frontend)
CREATE POLICY "Banners visíveis para todos" 
  ON banners FOR SELECT 
  USING (active = true);

-- 2. Apenas admin pode inserir/atualizar/deletar
CREATE POLICY "Admins podem inserir banners"
  ON banners FOR INSERT
  WITH CHECK (
    auth.uid() IN (
      SELECT id FROM profiles WHERE role = 'admin'
    )
  );

CREATE POLICY "Admins podem atualizar banners"
  ON banners FOR UPDATE
  USING (
    auth.uid() IN (
      SELECT id FROM profiles WHERE role = 'admin'
    )
  );

CREATE POLICY "Admins podem deletar banners"
  ON banners FOR DELETE
  USING (
    auth.uid() IN (
      SELECT id FROM profiles WHERE role = 'admin'
    )
  );
  
-- Triggers de updated_at
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
   NEW.updated_at = NOW();
   RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_banners_modtime
BEFORE UPDATE ON banners
FOR EACH ROW
EXECUTE FUNCTION update_modified_column();
