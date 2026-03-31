<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/09bf95db-fb8e-4cc9-8049-df92248b5b37

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## Analytics Ops (Admin)

Para o monitoramento escalar em produção, aplique:

1. SQL de agregação/alertas no Supabase:
   `supabase_analytics_scaling.sql`
2. Variáveis no Pages (Functions):
   - `INTERNAL_CRON_TOKEN`
   - `ALERT_WEBHOOK_URL` (opcional)
3. Variáveis no Worker de cron (`workers/wrangler.toml` ou via `wrangler secret`):
   - `APP_URL`
   - `CRON_SECRET`
   - `INTERNAL_CRON_TOKEN` (igual ao Pages)
4. Deploy do worker cron:
   - `npx wrangler deploy --config workers/wrangler.toml`

Endpoints novos:
- `/api/analytics-rollup` (agrega métricas diárias)
- `/api/analytics-alerts` (gera alertas automáticos)
- `/api/admin-health` (saúde operacional para o painel)

### Guardas de tráfego (SEO-safe)

Variáveis opcionais para reduzir consumo sem bloquear indexação:

- `TRACKING_BR_ONLY=true`
  - mantém o site público globalmente
  - ignora tracking pesado para tráfego não-BR e bots/preview
- `BR_ONLY_HARD_BLOCK=true`
  - bloqueia acesso fora do Brasil nas Functions sensíveis
  - use com cautela (pode afetar ferramentas externas)
