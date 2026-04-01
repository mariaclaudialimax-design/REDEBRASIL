# Rodando Local com Cloudflare Pages Functions

Para testar as rotas `/api/*` localmente, use o modo do Cloudflare Pages em vez do `vite dev` puro.

## 1. Variaveis locais

Garanta que o arquivo `.dev.vars` tenha pelo menos:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_KEY`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `RESEND_API_KEY`
- `EMAIL_FROM=contato@redebrasilofertas.com.br`
- `EMAIL_REPLY_TO=contato@redebrasilofertas.com.br`
- `PUBLIC_SITE_URL=http://127.0.0.1:8788`

## 2. Gerar o build em modo watch

Em um terminal:

```powershell
npm run build:watch
```

## 3. Subir Pages Functions localmente

Em outro terminal:

```powershell
npm run dev:pages
```

O site ficara em:

```text
http://127.0.0.1:8788
```

## 4. Importante

- `npm run dev` continua servindo apenas o Vite e nao ativa as Functions.
- Para testar login, newsletter e admin de e-mail, abra o projeto pela URL `8788`.
