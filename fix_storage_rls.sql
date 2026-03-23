-- ATENÇÃO: Execute este script no SQL Editor do seu painel do Supabase.
-- Ele resolve o erro "new row violates row-level security policy" no upload de imagens.

-- 1. Garante que o bucket 'images' exista e seja público
INSERT INTO storage.buckets (id, name, public) 
VALUES ('images', 'images', true) 
ON CONFLICT (id) DO UPDATE SET public = true;

-- 2. Concede acesso público para LER as imagens (SELECT)
CREATE POLICY "Public Access" 
ON storage.objects FOR SELECT 
USING ( bucket_id = 'images' );

-- 3. Permite que QUALQUER USUÁRIO LOGADO faça upload (INSERT)
CREATE POLICY "Authenticated Users can Insert" 
ON storage.objects FOR INSERT 
WITH CHECK ( bucket_id = 'images' AND auth.role() = 'authenticated' );

-- 4. Permite UPDATE para reescrever arquivos, se necessário
CREATE POLICY "Authenticated Users can Update" 
ON storage.objects FOR UPDATE 
WITH CHECK ( bucket_id = 'images' AND auth.role() = 'authenticated' );

-- 5. Permite DELETE para limpar lixo
CREATE POLICY "Authenticated Users can Delete" 
ON storage.objects FOR DELETE 
USING ( bucket_id = 'images' AND auth.role() = 'authenticated' );
