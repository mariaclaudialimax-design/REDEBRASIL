import React, { useEffect, useState } from 'react';
import { supabase } from '@/src/lib/supabase';
import { BarChart3, Eye, Loader2, ShoppingBag, Target, TrendingUp } from 'lucide-react';

export function PerformanceTab() {
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState('7d');
  const [stats, setStats] = useState({
    visits: 0,
    clicks: 0,
    conversions: 0,
    revenue: 0,
    commission: 0,
    conversionRate: 0,
  });

  useEffect(() => {
    fetchFunnelStats();
  }, [dateRange]);

  async function fetchFunnelStats() {
    setLoading(true);
    try {
      const { data: funnel } = await supabase.from('funnel_stats').select('*').single();
      if (funnel) {
        setStats({
          visits: funnel.total_visits || 0,
          clicks: funnel.total_clicks || 0,
          conversions: funnel.total_sales || 0,
          revenue: funnel.total_revenue || 0,
          commission: funnel.total_commission || 0,
          conversionRate: funnel.total_visits > 0 ? (funnel.total_clicks / funnel.total_visits) * 100 : 0,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  const ctr = stats.conversionRate || 0;
  const clickToSale = stats.clicks > 0 ? (stats.conversions / stats.clicks) * 100 : 0;
  const saleOverVisit = stats.visits > 0 ? (stats.conversions / stats.visits) * 100 : 0;

  return (
    <div className="space-y-4">
      <div className="ui-card p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="inline-flex items-center gap-2 rounded-md border border-[#dce8ff] bg-[#eff5ff] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-blue-700">
            <BarChart3 size={12} />
            Monitoramento
          </div>
          <h2 className="mt-2 text-xl md:text-2xl font-semibold tracking-tight text-slate-900">Painel de desempenho</h2>
        </div>
        <div className="flex gap-2">
          {[
            { id: '24h', label: '24h' },
            { id: '7d', label: '7 dias' },
            { id: '30d', label: '30 dias' },
            { id: 'all', label: 'Tudo' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setDateRange(item.id)}
              className={`rounded-md border px-3 py-2 text-xs font-semibold ${
                dateRange === item.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-[#e1e1e1] bg-white text-slate-600 hover:bg-[#f7f7f7]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard label="Visitas" value={stats.visits.toLocaleString('pt-BR')} icon={Eye} />
        <KpiCard label="Cliques" value={stats.clicks.toLocaleString('pt-BR')} icon={Target} />
        <KpiCard label="Vendas" value={stats.conversions.toLocaleString('pt-BR')} icon={ShoppingBag} />
        <KpiCard label="CTR" value={`${ctr.toFixed(1)}%`} icon={TrendingUp} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="ui-card p-4 lg:col-span-2">
          <h3 className="text-sm font-semibold text-slate-900">Funil</h3>
          <p className="text-xs text-slate-500">Relação entre visitas, cliques e vendas</p>

          <div className="mt-4 space-y-4">
            <FunnelRow label="Visitas > Cliques" percent={Math.min(100, ctr)} color="bg-blue-600" note={`${ctr.toFixed(1)}%`} />
            <FunnelRow
              label="Cliques > Vendas"
              percent={Math.min(100, clickToSale)}
              color="bg-emerald-600"
              note={`${clickToSale.toFixed(1)}%`}
            />
            <FunnelRow
              label="Visitas > Vendas"
              percent={Math.min(100, saleOverVisit)}
              color="bg-indigo-600"
              note={`${saleOverVisit.toFixed(2)}%`}
            />
          </div>
        </div>

        <div className="ui-card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Receita</h3>
          <div className="ui-card-muted p-3">
            <div className="text-xs text-slate-500">Faturamento bruto</div>
            <div className="text-xl font-semibold text-slate-900">R$ {stats.revenue.toLocaleString('pt-BR')}</div>
          </div>
          <div className="ui-card-muted p-3">
            <div className="text-xs text-slate-500">Comissão estimada</div>
            <div className="text-xl font-semibold text-slate-900">R$ {stats.commission.toLocaleString('pt-BR')}</div>
          </div>
        </div>
      </div>

      {loading && (
        <div className="py-20 flex justify-center">
          <Loader2 className="animate-spin text-blue-600" size={28} />
        </div>
      )}
    </div>
  );
}

function KpiCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ size?: number }> }) {
  return (
    <div className="ui-card p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{label}</p>
        <div className="h-8 w-8 rounded-md border border-[#e7e7e7] bg-[#f3f3f3] flex items-center justify-center text-slate-500">
          <Icon size={14} />
        </div>
      </div>
      <div className="mt-3 text-2xl font-semibold text-slate-900">{value}</div>
    </div>
  );
}

function FunnelRow({ label, percent, color, note }: { label: string; percent: number; color: string; note: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-600">{label}</span>
        <span className="font-semibold text-slate-900">{note}</span>
      </div>
      <div className="h-2 rounded-full bg-[#ececec] overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
