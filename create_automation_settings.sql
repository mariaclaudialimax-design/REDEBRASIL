-- Tabela de Configuração do Robô de Ofertas (Auto-Miner)
CREATE TABLE IF NOT EXISTS automation_settings (
  id TEXT PRIMARY KEY DEFAULT 'shopee_bot',
  is_active BOOLEAN DEFAULT FALSE,
  interval_min INT DEFAULT 10,
  min_commission INT DEFAULT 10,
  categories JSONB DEFAULT '[]', -- Categorias específicas para automatizar (opcional)
  post_whatsapp BOOLEAN DEFAULT FALSE,
  post_telegram BOOLEAN DEFAULT FALSE,
  last_run TIMESTAMPTZ,
  current_page INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Inserir config inicial
INSERT INTO automation_settings (id, is_active, interval_min, min_commission)
VALUES ('shopee_bot', FALSE, 10, 10)
ON CONFLICT (id) DO NOTHING;

-- Habilitar RLS
ALTER TABLE automation_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin full access" ON automation_settings FOR ALL USING (true) WITH CHECK (true);
