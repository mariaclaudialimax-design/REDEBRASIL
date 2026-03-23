-- Tabela para promoções salvas (favoritos)
CREATE TABLE IF NOT EXISTS saved_promotions (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
  UNIQUE(user_id, product_id)
);

-- Habilitar RLS
ALTER TABLE saved_promotions ENABLE ROW LEVEL SECURITY;

-- Políticas de Segurança
CREATE POLICY "Usuários podem ver suas próprias promoções salvas" 
ON saved_promotions FOR SELECT 
USING (auth.uid() = user_id);

CREATE POLICY "Usuários podem salvar promoções" 
ON saved_promotions FOR INSERT 
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Usuários podem remover promoções salvas" 
ON saved_promotions FOR DELETE 
USING (auth.uid() = user_id);
