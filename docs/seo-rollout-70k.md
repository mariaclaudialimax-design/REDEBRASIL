# SEO Rollout 70k+ Produtos (Programatico)

## O que foi implementado
- Colunas SEO em `products` (`seo_title`, `seo_description`, `seo_template_version`, `seo_updated_at`, `seo_priority_score`).
- Fila de processamento `product_seo_queue` para rollout em lotes sem travar operacao.
- Gerador programatico em `functions/api/_product-seo.js` (templates com preco, loja, desconto, categoria e cupom).
- Priorizacao por impacto (faltando SEO + views + clicks + CTR ruim + trend score).
- Endpoints admin para enfileirar/processar em massa:
  - `GET /api/admin-seo-products`
  - `POST /api/admin-seo-products-action` com `action=enqueue|process`
- Endpoint operacional para cron/manual interno:
  - `POST /api/process-product-seo-queue`
- Middleware SEO agora usa campos de SEO persistidos com fallback automatico.
- `save-product` passa a salvar SEO automaticamente quando as colunas existem.

## Modo 100% automatico (ativo)
1. O worker de cron `workers/shopee-cron.js` ja chama `process-product-seo-queue` automaticamente a cada minuto.
2. A propria API de SEO faz auto-migration:
- cria colunas SEO em `products` se ainda nao existirem
- cria tabela `product_seo_queue`
- cria indexes necessarios
3. O endpoint roda em modo autopilot:
- `auto_enqueue=1`
- enfileira itens sem SEO (`only_missing=1`)
- processa lote e repete a cada novo ciclo de cron

Nenhuma acao manual eh obrigatoria para manter a geracao de SEO em producao.

## Operacao continua
- Produtos novos: `save-product` ja grava SEO automaticamente.
- Backlog legado: cron vai drenando continuamente sem intervencao.
- Afinacao de throughput pode ser feita em `runSeoAutopilot`:
  - `enqueue_limit` (entrada por ciclo)
  - `batch_size` (processamento por ciclo)

## Observacoes
- O template foi desenhado para escala e CTR, sem depender de reescrita manual de 70k items.
- Ajustes de copy por categoria podem ser refinados em `categoryIntentLabel`.
- Endpoints admin continuam disponiveis apenas para monitoramento/override.
