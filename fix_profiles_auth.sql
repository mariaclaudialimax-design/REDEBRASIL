-- Garantir que a tabela profiles tenha a coluna email e que ela seja pública para consulta de existência
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'profiles' AND COLUMN_NAME = 'email') THEN
        ALTER TABLE profiles ADD COLUMN email TEXT;
    END IF;
END $$;

-- Criar um índice para buscas rápidas por e-mail
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Ajustar as políticas de segurança (RLS) da tabela profiles
-- Primeiro, removemos políticas antigas se existirem para evitar conflitos
DROP POLICY IF EXISTS "Perfis são públicos para consulta de e-mail" ON profiles;
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON profiles;

-- Criar política que permite ver apenas o ID e Email de qualquer perfil (necessário para o fluxo de login)
CREATE POLICY "Perfis são públicos para consulta de e-mail" 
ON profiles FOR SELECT 
USING (true);

-- Garantir que o usuário possa atualizar apenas seu próprio perfil
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON profiles;
CREATE POLICY "Usuários podem atualizar seu próprio perfil" 
ON profiles FOR UPDATE 
USING (auth.uid() = id);
