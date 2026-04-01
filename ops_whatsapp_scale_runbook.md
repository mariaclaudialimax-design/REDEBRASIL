# WhatsApp Scale Runbook (Produção)

## 1) Pré-check (não muda nada)

1. Confirmar variáveis no Pages/Functions:
- `INTERNAL_CRON_TOKEN` (valor forte)
- `EVOLUTION_API_URL`
- `EVOLUTION_API_KEY`
- `EVOLUTION_INSTANCE_NAME`
- `APP_URL` (ou `PUBLIC_SITE_URL`)

2. Confirmar variáveis no Worker de cron:
- `APP_URL`
- `CRON_SECRET`
- `INTERNAL_CRON_TOKEN` (mesmo valor do Pages)

3. Confirmar que os grupos reais já existem no `whatsapp_groups` com `group_jid` real (`...@g.us`), não `preset-...`.

## 2) Deploy (seguro)

1. Deploy do app (Pages/Functions).
2. Deploy do cron worker:
```bash
npx wrangler deploy --config workers/wrangler.toml
```

## 3) Ativação operacional (manual e controlada)

1. Executar no Supabase:
- `ops_whatsapp_go_live.sql`

2. No painel admin > WhatsApp:
- Verificar se os grupos estão `Ativo`, `Auto post` e `send_offers` ligados.
- Ajustar `whatsapp_delay_minutes` por grupo.

## 4) Teste de fumaça (5 minutos)

1. Clique em `Processar fila agora`.
2. Clique em `Abastecer nichos`.
3. Validar:
- `Fila pendente` sobe e desce.
- `Falhas` não cresce.
- `Throughput (1h)` começa a subir.
- Logs em `whatsapp_dispatch_logs` com `status='sent'`.

## 5) Validação técnica SQL

```sql
-- Pendentes por grupo
select group_jid, count(*) as pending
from public.whatsapp_dispatch_queue
where status = 'pending' and channel = 'whatsapp'
group by group_jid
order by pending desc;

-- Enviados na última 1h
select group_jid, count(*) as sent_last_hour
from public.whatsapp_dispatch_logs
where channel = 'whatsapp'
  and status = 'sent'
  and sent_at >= now() - interval '1 hour'
group by group_jid
order by sent_last_hour desc;
```

## 6) Rollback rápido (se precisar)

```sql
update public.whatsapp_groups
set allow_auto_post = false
where group_jid not ilike 'preset-%';
```

Isso pausa auto envio sem apagar dados.
