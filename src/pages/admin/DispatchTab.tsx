import React, { useEffect, useMemo, useState } from 'react';
import { fetchAdminApi } from '@/src/lib/api';
import { Loader2, RefreshCw, RotateCcw, ShieldBan, Zap } from 'lucide-react';

type QueueCount = { channel: string; status: string; qty: number | string };
type OldestPending = { channel: string; oldest_pending: string | null };
type FailedItem = {
  channel: string;
  target_ref: string | null;
  product_id: number | string | null;
  error_message: string | null;
  attempt_count: number | string | null;
  created_at: string | null;
  sort_cursor?: string | null;
};
type RecentLog = {
  channel: string;
  status: string;
  target_ref: string | null;
  product_id: number | string | null;
  sent_at: string | null;
  created_at: string | null;
};

type DispatchPayload = {
  by_status: QueueCount[];
  oldest_pending: OldestPending[];
  failed_items: FailedItem[];
  failed_has_more?: boolean;
  failed_next_cursor?: string | null;
  recent_logs: RecentLog[];
  logs_has_more?: boolean;
  logs_next_cursor?: string | null;
  generated_at: string;
};

const CLEARABLE_STATUSES = ['pending', 'processing', 'failed'];

export function DispatchTab() {
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DispatchPayload | null>(null);
  const [failedCursor, setFailedCursor] = useState<string | null>(null);
  const [failedStack, setFailedStack] = useState<(string | null)[]>([]);
  const [logsCursor, setLogsCursor] = useState<string | null>(null);
  const [logsStack, setLogsStack] = useState<(string | null)[]>([]);

  useEffect(() => {
    void fetchDispatchData();
  }, [failedCursor, logsCursor]);

  async function fetchDispatchData() {
    setLoading(true);
    setError(null);
    try {
      const query = new URLSearchParams({
        failed_limit: '25',
        logs_limit: '40',
        ...(failedCursor ? { failed_cursor: failedCursor } : {}),
        ...(logsCursor ? { logs_cursor: logsCursor } : {}),
      }).toString();
      const payload = await fetchAdminApi(`/admin-dispatch?${query}`);
      setData(payload as DispatchPayload);
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar despacho.');
    } finally {
      setLoading(false);
    }
  }

  async function runAction(action: 'process_now' | 'retry_failed' | 'clear_statuses') {
    setBusyAction(action);
    setError(null);
    try {
      const body =
        action === 'clear_statuses'
          ? { action, statuses: CLEARABLE_STATUSES }
          : action === 'process_now'
            ? { action, limit: 80 }
            : { action };
      await fetchAdminApi('/admin-dispatch-action', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setFailedCursor(null);
      setFailedStack([]);
      setLogsCursor(null);
      setLogsStack([]);
      await fetchDispatchData();
    } catch (err: any) {
      setError(err?.message || 'Falha ao executar ação.');
    } finally {
      setBusyAction(null);
    }
  }

  const totals = useMemo(() => {
    const bucket = { pending: 0, processing: 0, failed: 0, sent: 0 };
    (data?.by_status || []).forEach((row) => {
      const key = String(row.status || '').toLowerCase();
      const qty = Number(row.qty || 0);
      if (key in bucket) (bucket as any)[key] += qty;
    });
    return bucket;
  }, [data]);

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="animate-spin text-blue-600" size={28} />
      </div>
    );
  }

  return (
    <div className="max-w-6xl space-y-4">
      {error && <div className="ui-card border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</div>}

      <section className="ui-card p-4 md:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Despacho de WhatsApp e Telegram</h2>
            <p className="mt-1 text-sm text-slate-500">
              Painel operacional da fila para processar agora, reenfileirar falhas e limpar itens travados.
            </p>
            <p className="mt-2 text-xs text-slate-400">
              Atualizado em: {formatDateTime(data?.generated_at || null)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void fetchDispatchData()}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={14} className="inline mr-1" />
              Atualizar
            </button>
            <button
              type="button"
              onClick={() => void runAction('process_now')}
              disabled={busyAction !== null}
              className="ui-btn-primary px-3 py-2 text-xs"
            >
              {busyAction === 'process_now' ? <Loader2 size={14} className="animate-spin" /> : <Zap size={14} />}
              Processar fila agora
            </button>
            <button
              type="button"
              onClick={() => void runAction('retry_failed')}
              disabled={busyAction !== null}
              className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700 hover:bg-amber-100"
            >
              {busyAction === 'retry_failed' ? <Loader2 size={14} className="animate-spin inline mr-1" /> : <RotateCcw size={14} className="inline mr-1" />}
              Reenfileirar falhas
            </button>
            <button
              type="button"
              onClick={() => void runAction('clear_statuses')}
              disabled={busyAction !== null}
              className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              {busyAction === 'clear_statuses' ? <Loader2 size={14} className="animate-spin inline mr-1" /> : <ShieldBan size={14} className="inline mr-1" />}
              Cancelar pendentes
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Pendentes" value={totals.pending} />
        <StatCard label="Processando" value={totals.processing} />
        <StatCard label="Falhas" value={totals.failed} />
        <StatCard label="Enviados" value={totals.sent} />
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="ui-card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Mais antigo pendente por canal</h3>
          <div className="mt-3 space-y-2">
            {(data?.oldest_pending || []).length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Sem pendências ativas.
              </div>
            )}
            {(data?.oldest_pending || []).map((row, idx) => (
              <div key={`${row.channel}-${idx}`} className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{row.channel || 'sem canal'}</div>
                <div className="text-sm font-semibold text-slate-900">{formatDateTime(row.oldest_pending)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="ui-card p-4">
          <h3 className="text-sm font-semibold text-slate-900">Falhas recentes</h3>
          <div className="mt-3 max-h-[320px] space-y-2 overflow-auto pr-1">
            {(data?.failed_items || []).length === 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                Nenhuma falha recente.
              </div>
            )}
            {(data?.failed_items || []).map((item, idx) => (
              <div key={`${item.channel}-${item.product_id}-${idx}`} className="rounded-xl border border-red-100 bg-red-50 px-3 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-red-700">
                  {item.channel || 'canal'} • tentativa {item.attempt_count || 0}
                </div>
                <div className="mt-1 text-xs text-red-700">{item.error_message || 'Erro sem mensagem'}</div>
                <div className="mt-1 text-[11px] text-red-600">
                  produto: {item.product_id || '-'} • {formatDateTime(item.created_at)}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={failedStack.length === 0}
              onClick={() => {
                setFailedStack((prev) => {
                  const next = [...prev];
                  const previousCursor = next.pop() ?? null;
                  setFailedCursor(previousCursor);
                  return next;
                });
              }}
              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
            >
              Voltar
            </button>
            <button
              type="button"
              disabled={!data?.failed_has_more || !data?.failed_next_cursor}
              onClick={() => {
                if (!data?.failed_next_cursor) return;
                setFailedStack((prev) => [...prev, failedCursor]);
                setFailedCursor(data.failed_next_cursor || null);
              }}
              className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
            >
              Próximo
            </button>
          </div>
        </div>
      </section>

      <section className="ui-card p-4">
        <h3 className="text-sm font-semibold text-slate-900">Logs recentes de envio</h3>
        <div className="mt-3 overflow-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-semibold">Canal</th>
                <th className="py-2 pr-3 font-semibold">Status</th>
                <th className="py-2 pr-3 font-semibold">Target</th>
                <th className="py-2 pr-3 font-semibold">Produto</th>
                <th className="py-2 pr-3 font-semibold">Data</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recent_logs || []).length === 0 && (
                <tr>
                  <td colSpan={5} className="py-3 text-slate-500">Sem logs recentes.</td>
                </tr>
              )}
              {(data?.recent_logs || []).map((row, idx) => (
                <tr key={`${row.channel}-${row.product_id}-${idx}`} className="border-b border-slate-100">
                  <td className="py-2 pr-3 text-slate-700">{row.channel || '-'}</td>
                  <td className="py-2 pr-3 text-slate-700">{row.status || '-'}</td>
                  <td className="py-2 pr-3 text-slate-700">{row.target_ref || '-'}</td>
                  <td className="py-2 pr-3 text-slate-700">{row.product_id || '-'}</td>
                  <td className="py-2 pr-3 text-slate-700">{formatDateTime(row.sent_at || row.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={logsStack.length === 0}
            onClick={() => {
              setLogsStack((prev) => {
                const next = [...prev];
                const previousCursor = next.pop() ?? null;
                setLogsCursor(previousCursor);
                return next;
              });
            }}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
          >
            Voltar
          </button>
          <button
            type="button"
            disabled={!data?.logs_has_more || !data?.logs_next_cursor}
            onClick={() => {
              if (!data?.logs_next_cursor) return;
              setLogsStack((prev) => [...prev, logsCursor]);
              setLogsCursor(data.logs_next_cursor || null);
            }}
            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 disabled:opacity-40"
          >
            Próximo
          </button>
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="ui-card border border-slate-200 bg-white px-3 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</div>
      <div className="mt-1 text-lg font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function formatDateTime(raw: string | null) {
  if (!raw) return 'Sem dados';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return 'Sem dados';
  return dt.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'short',
  });
}
