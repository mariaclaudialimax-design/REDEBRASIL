import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Loader2, RefreshCw, ServerCrash } from 'lucide-react';
import { fetchAdminApi } from '@/src/lib/api';

type WorkerHealth = {
  ok?: boolean;
  status?: number;
  reason?: string;
  error?: string;
  data?: Record<string, unknown>;
};

type HealthPayload = {
  db_status?: string;
  queue_status?: Record<string, number | string>;
  workers?: {
    workflow?: WorkerHealth;
    dispatch_lock?: WorkerHealth;
    dispatch_consumer?: WorkerHealth;
  };
  generated_at?: string;
};

const REFRESH_MS = 30000;

export function SystemHealthStrip() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<HealthPayload | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    void loadHealth();
    const timer = window.setInterval(() => {
      void loadHealth(true);
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, []);

  async function loadHealth(silent = false) {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const payload = await fetchAdminApi('/admin-health');
      setData(payload as HealthPayload);
    } catch (err: any) {
      setError(err?.message || 'Falha ao carregar saude operacional.');
    } finally {
      if (silent) setRefreshing(false);
      else setLoading(false);
    }
  }

  const queue = useMemo(() => {
    const status = data?.queue_status || {};
    return {
      pending: Number(status.pending || 0),
      processing: Number(status.processing || 0),
      failed: Number(status.failed || 0),
      sent: Number(status.sent || 0),
    };
  }, [data]);

  const workers = data?.workers || {};
  const offlineWorkers = [
    !workers.workflow?.ok ? 'Workflow' : null,
    !workers.dispatch_lock?.ok ? 'Dispatch Lock' : null,
    !workers.dispatch_consumer?.ok ? 'Dispatch Consumer' : null,
  ].filter(Boolean) as string[];

  const allHealthy =
    data?.db_status === 'ok' &&
    Boolean(workers.workflow?.ok) &&
    Boolean(workers.dispatch_lock?.ok) &&
    Boolean(workers.dispatch_consumer?.ok);
  const hasCritical = offlineWorkers.length > 0 || data?.db_status !== 'ok';
  const hasWarning = queue.failed > 0 || queue.pending > 200;

  return (
    <section
      className={`ui-card mb-4 p-4 ${
        hasCritical
          ? 'border-2 border-red-300 bg-red-50/30'
          : hasWarning
            ? 'border-2 border-amber-300 bg-amber-50/30'
            : 'border border-slate-200'
      }`}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2">
          <Activity size={16} className={allHealthy ? 'text-emerald-600' : 'text-amber-600'} />
          <h2 className="text-sm font-semibold text-slate-900">Saude Operacional</h2>
          {loading && <Loader2 size={14} className="animate-spin text-slate-400" />}
          {!loading && allHealthy && <CheckCircle2 size={14} className="text-emerald-600" />}
          {!loading && !allHealthy && <AlertTriangle size={14} className="text-amber-600" />}
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span>Atualizado: {formatDateTime(data?.generated_at)}</span>
          <button
            type="button"
            onClick={() => void loadHealth(true)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
          >
            {refreshing ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            Atualizar
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}
      {!error && hasCritical && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
          Alerta crítico: infraestrutura com indisponibilidade ({offlineWorkers.join(', ') || 'DB'}).
        </div>
      )}
      {!error && !hasCritical && hasWarning && (
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">
          Atenção: fila com volume alto ou falhas pendentes. Verifique a aba de despacho.
        </div>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-8">
        <StatusPill label="DB" ok={data?.db_status === 'ok'} />
        <StatusPill label="Workflow" ok={Boolean(workers.workflow?.ok)} />
        <StatusPill label="Dispatch Lock" ok={Boolean(workers.dispatch_lock?.ok)} />
        <StatusPill label="Dispatch Consumer" ok={Boolean(workers.dispatch_consumer?.ok)} />
        <MetricPill label="Pendentes" value={queue.pending} tone={queue.pending > 0 ? 'amber' : 'slate'} />
        <MetricPill label="Processando" value={queue.processing} tone={queue.processing > 0 ? 'blue' : 'slate'} />
        <MetricPill label="Falhas" value={queue.failed} tone={queue.failed > 0 ? 'red' : 'slate'} />
        <MetricPill label="Enviados" value={queue.sent} tone="emerald" />
      </div>
    </section>
  );
}

function StatusPill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div
      className={`rounded-lg border px-2 py-2 text-center ${
        ok ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'
      }`}
    >
      <div className="text-[10px] font-semibold uppercase tracking-[0.08em]">{label}</div>
      <div className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold">
        {ok ? <CheckCircle2 size={12} /> : <ServerCrash size={12} />}
        {ok ? 'OK' : 'OFF'}
      </div>
    </div>
  );
}

function MetricPill({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'slate' | 'red' | 'amber' | 'blue' | 'emerald';
}) {
  const toneClass =
    tone === 'red'
      ? 'border-red-200 bg-red-50 text-red-700'
      : tone === 'amber'
        ? 'border-amber-200 bg-amber-50 text-amber-700'
        : tone === 'blue'
          ? 'border-blue-200 bg-blue-50 text-blue-700'
          : tone === 'emerald'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
            : 'border-slate-200 bg-slate-50 text-slate-700';

  return (
    <div className={`rounded-lg border px-2 py-2 text-center ${toneClass}`}>
      <div className="text-[10px] font-semibold uppercase tracking-[0.08em]">{label}</div>
      <div className="mt-1 text-sm font-bold">{Number(value || 0)}</div>
    </div>
  );
}

function formatDateTime(value?: string | null) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'medium',
  });
}
