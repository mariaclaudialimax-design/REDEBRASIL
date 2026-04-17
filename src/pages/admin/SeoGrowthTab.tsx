import React, { useCallback, useMemo, useState } from 'react';
import useSWR from 'swr';
import { BarChart3, Loader2, PlayCircle, RefreshCcw, Rocket, Search, TrendingUp, Zap } from 'lucide-react';
import { fetchAdminApi } from '@/src/lib/api';

type SeoGrowthPayload = {
  overview?: any;
  queue?: any;
  by_category?: any[];
  opportunities?: any[];
  template_mix?: any[];
  generated_at?: string;
};

function formatInt(value: unknown) {
  return new Intl.NumberFormat('pt-BR').format(Number(value || 0));
}

function formatPct(value: unknown) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

const fetcher = async (): Promise<SeoGrowthPayload> => {
  return await fetchAdminApi('/admin-seo-growth?category_limit=40&opportunity_limit=20');
};

export function SeoGrowthTab() {
  const { data, error, isLoading, mutate, isValidating } = useSWR('admin-seo-growth', fetcher, {
    refreshInterval: 20000,
    revalidateOnFocus: false,
  });

  const [busyAction, setBusyAction] = useState('');
  const [actionLog, setActionLog] = useState('');

  const overview = data?.overview || {};
  const queue = data?.queue || {};
  const categories = Array.isArray(data?.by_category) ? data?.by_category : [];
  const opportunities = Array.isArray(data?.opportunities) ? data?.opportunities : [];
  const templateMix = Array.isArray(data?.template_mix) ? data?.template_mix : [];

  const healthLabel = useMemo(() => {
    const coverage = Number(overview?.coverage_ratio || 0);
    if (coverage >= 0.9) return 'Excelente';
    if (coverage >= 0.75) return 'Bom';
    if (coverage >= 0.55) return 'Atenção';
    return 'Crítico';
  }, [overview?.coverage_ratio]);

  const runAction = useCallback(async (name: string, fn: () => Promise<any>) => {
    try {
      setBusyAction(name);
      setActionLog('');
      const result = await fn();
      setActionLog(`${name}: ${JSON.stringify(result)}`);
      await mutate();
    } catch (err: any) {
      setActionLog(`${name} falhou: ${String(err?.message || err)}`);
    } finally {
      setBusyAction('');
    }
  }, [mutate]);

  if (error) {
    return (
      <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-red-600">
        Falha ao carregar SEO Growth: {String((error as Error)?.message || error)}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="ui-card p-4 md:p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-lg font-black text-slate-900 flex items-center gap-2">
            <Search size={18} className="text-blue-600" /> SEO Growth
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Operação contínua de cobertura SEO, prioridade e oportunidades de CTR por categoria.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => mutate()}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <RefreshCcw size={14} className={isValidating ? 'animate-spin' : ''} /> Atualizar
          </button>
          <button
            onClick={() => runAction('Ciclo SEO', async () => await fetchAdminApi('/process-product-seo-queue?auto_enqueue=1&enqueue_limit=1500&batch_size=450&only_missing=1', { method: 'POST' }))}
            disabled={Boolean(busyAction)}
            className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-black text-white hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-2"
          >
            {busyAction === 'Ciclo SEO' ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Rodar ciclo agora
          </button>
          <button
            onClick={() => runAction('Backfill', async () => await fetchAdminApi('/admin-seo-products-action', { method: 'POST', body: JSON.stringify({ action: 'enqueue', limit: 50000, only_missing: true }) }))}
            disabled={Boolean(busyAction)}
            className="rounded-xl bg-slate-900 px-3 py-2 text-xs font-black text-white hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-2"
          >
            {busyAction === 'Backfill' ? <Loader2 size={14} className="animate-spin" /> : <PlayCircle size={14} />} Enfileirar backlog
          </button>
        </div>
      </div>

      {actionLog ? (
        <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs font-mono text-slate-600 break-words">
          {actionLog}
        </div>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
        <Kpi title="Cobertura SEO" value={formatPct(overview?.coverage_ratio || 0)} icon={<TrendingUp size={16} className="text-emerald-600" />} subtitle={healthLabel} />
        <Kpi title="Sem SEO" value={formatInt(overview?.missing_seo || 0)} icon={<Search size={16} className="text-rose-600" />} subtitle="URLs pendentes" />
        <Kpi title="Atualizados 7d" value={formatInt(overview?.updated_last_7d || 0)} icon={<Zap size={16} className="text-yellow-500" />} subtitle="Recência" />
        <Kpi title="Fila pendente" value={formatInt(queue?.pending || 0)} icon={<BarChart3 size={16} className="text-blue-600" />} subtitle="Aguardando" />
        <Kpi title="Fila falhou" value={formatInt(queue?.failed || 0)} icon={<BarChart3 size={16} className="text-orange-600" />} subtitle="Reprocessar" />
        <Kpi title="CTR médio" value={formatPct(overview?.avg_ctr || 0)} icon={<TrendingUp size={16} className="text-violet-600" />} subtitle="Catálogo" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 text-sm font-black text-slate-800">Cobertura por categoria</div>
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest text-slate-400 border-b border-slate-50">
                  <th className="px-4 py-3">Categoria</th>
                  <th className="px-4 py-3">Cobertura</th>
                  <th className="px-4 py-3">Pendentes</th>
                  <th className="px-4 py-3">CTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {categories.map((row) => (
                  <tr key={String(row.category)} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{row.category}</td>
                    <td className="px-4 py-3">
                      <div className="min-w-[130px]">
                        <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-blue-600" style={{ width: `${Math.min(100, Math.max(0, Number(row.coverage_ratio || 0) * 100))}%` }} />
                        </div>
                        <div className="text-[10px] text-slate-500 mt-1">{formatPct(row.coverage_ratio || 0)}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs font-bold text-rose-600">{formatInt(row.missing_seo || 0)}</td>
                    <td className="px-4 py-3 text-xs font-semibold text-slate-700">{formatPct(row.avg_ctr || 0)}</td>
                  </tr>
                ))}
                {!categories.length && !isLoading ? (
                  <tr><td className="px-4 py-8 text-xs text-slate-400" colSpan={4}>Sem dados por categoria.</td></tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 text-sm font-black text-slate-800">Templates SEO ativos</div>
            <div className="p-4 space-y-2">
              {templateMix.map((row) => (
                <div key={String(row.template)} className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-semibold text-slate-700">{row.template}</span>
                  <span className="text-xs font-black text-slate-900">{formatInt(row.total || 0)}</span>
                </div>
              ))}
              {!templateMix.length && !isLoading ? <div className="text-xs text-slate-400">Sem dados de template.</div> : null}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 text-sm font-black text-slate-800">Top oportunidades (SEO pendente)</div>
            <div className="max-h-[300px] overflow-auto divide-y divide-slate-50">
              {opportunities.map((item) => (
                <a
                  key={String(item.id)}
                  href={`/${item.slug || item.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block px-4 py-3 hover:bg-slate-50"
                >
                  <div className="text-xs font-semibold text-slate-800 line-clamp-1">{item.name}</div>
                  <div className="mt-1 text-[10px] text-slate-500 uppercase tracking-wide">
                    {item.category || 'Geral'} | clicks {formatInt(item.clicks || 0)} | views {formatInt(item.views || 0)} | prioridade {Number(item.seo_priority_score || 0).toFixed(1)}
                  </div>
                </a>
              ))}
              {!opportunities.length && !isLoading ? (
                <div className="px-4 py-8 text-xs text-slate-400">Nenhuma oportunidade pendente no momento.</div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ title, value, icon, subtitle }: { title: string; value: string; icon: React.ReactNode; subtitle: string }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{title}</div>
        <div>{icon}</div>
      </div>
      <div className="mt-2 text-xl font-black text-slate-900">{value}</div>
      <div className="text-[10px] text-slate-500 mt-1">{subtitle}</div>
    </div>
  );
}
