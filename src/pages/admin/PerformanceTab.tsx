import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  ArrowRight,
  Clock,
  Globe,
  MousePointer2,
  Shield,
  ShoppingBag,
  TrendingUp,
  Users,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SystemHealthStrip } from './SystemHealthStrip';

const fetcher = (url: string) => fetch(url).then((res) => res.json());
const COLORS = ['#3B82F6', '#8B5CF6', '#EC4899', '#F59E0B'];

const moneyFmt = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const intFmt = new Intl.NumberFormat('pt-BR');

function formatMoney(value: unknown) {
  return moneyFmt.format(Number(value || 0));
}

function formatInt(value: unknown) {
  return intFmt.format(Number(value || 0));
}

function formatPct(value: unknown) {
  return `${(Number(value || 0) * 100).toFixed(2)}%`;
}

function roiClass(value: unknown) {
  return Number(value || 0) >= 0 ? 'text-emerald-600' : 'text-rose-600';
}

export function PerformanceTab() {
  const [range, setRange] = useState<'today' | 'yesterday' | '7d' | '30d'>('today');
  const { data: stats, error: statsError } = useSWR(`/api/stats?range=${range}`, fetcher, {
    refreshInterval: 7000,
  });

  const { data: recentEvents, error: eventsError } = useSWR('/api/admin-events?limit=50', fetcher, {
    refreshInterval: 2500,
  });

  if (statsError || eventsError) {
    return (
      <div className="p-10 text-center text-red-500 font-bold bg-red-50 rounded-2xl border border-red-100">
        Erro ao carregar dados de monitoramento. Verifique sua conexão.
      </div>
    );
  }

  const funnelData = useMemo(() => {
    if (!stats?.funnel) return [];
    const order = ['page_view', 'view_product', 'outbound_click'];
    const labels: Record<string, string> = {
      page_view: 'Visitantes',
      view_product: 'Visualizações',
      outbound_click: 'Cliques',
    };

    return order.map((type) => ({
      name: labels[type] || type,
      value: stats.funnel.find((f: any) => f.event_type === type)?.count || 0,
    }));
  }, [stats]);

  const advanced = stats?.advanced || {};
  const topProductsAttribution = stats?.top_products_attribution || [];
  const topCampaigns = stats?.top_campaigns || [];
  const topSources = stats?.revenue_by_source || [];
  const rangeLabel =
    range === 'today'
      ? 'Hoje (Brasília)'
      : range === 'yesterday'
        ? 'Ontem (Brasília)'
        : range === '7d'
          ? 'Últimos 7 dias'
          : 'Últimos 30 dias';

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <SystemHealthStrip />

      <div className="ui-card p-3 md:p-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="text-sm font-semibold text-slate-900">Filtro diário do monitoramento</div>
          <div className="text-xs text-slate-500">
            Janela ativa: {rangeLabel}. Os períodos diários usam horário de Brasília.
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <RangePill active={range === 'today'} onClick={() => setRange('today')}>Hoje</RangePill>
          <RangePill active={range === 'yesterday'} onClick={() => setRange('yesterday')}>Ontem</RangePill>
          <RangePill active={range === '7d'} onClick={() => setRange('7d')}>7 dias</RangePill>
          <RangePill active={range === '30d'} onClick={() => setRange('30d')}>30 dias</RangePill>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Online Agora"
          value={formatInt(stats?.online || 0)}
          icon={<Zap className="text-yellow-500" />}
          label="Sessões ativas (5min)"
        />
        <KpiCard
          title={`Únicos (${range === 'today' ? 'dia' : range === 'yesterday' ? 'ontem' : range})`}
          value={formatInt(stats?.uniques || 0)}
          icon={<Users className="text-blue-500" />}
          label="Visitantes identificados"
        />
        <KpiCard
          title="Eventos Totais"
          value={formatInt(stats?.total || 0)}
          icon={<Activity className="text-purple-500" />}
          label="Interações registradas"
        />
        <KpiCard
          title="CTR"
          value={formatPct(stats?.ctr || 0)}
          icon={<MousePointer2 className="text-pink-500" />}
          label="Cliques / Visualizações"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          title="Cliques Válidos"
          value={formatInt(advanced.clicks || 0)}
          icon={<MousePointer2 className="text-indigo-500" />}
          label="Base de atribuição"
        />
        <KpiCard
          title="Conversões"
          value={formatInt(advanced.conversions || 0)}
          icon={<TrendingUp className="text-emerald-500" />}
          label={`CVR ${formatPct(advanced.conversion_rate || 0)}`}
        />
        <KpiCard
          title="Comissão"
          value={formatMoney(advanced.commission || 0)}
          icon={<TrendingUp className="text-emerald-600" />}
          label={`EPC ${formatMoney(advanced.epc || 0)}`}
        />
        <KpiCard
          title="Gasto Estimado"
          value={formatMoney(advanced.spend || 0)}
          icon={<Activity className="text-orange-500" />}
          label={`CPC ref. ${formatMoney(stats?.attribution_summary?.estimated_cpc || 0)}`}
        />
        <KpiCard
          title="ROI Pago"
          value={formatPct(advanced.roi || 0)}
          icon={<TrendingUp className={roiClass(advanced.roi)} />}
          label="(Comissão - Gasto) / Gasto"
          valueClass={roiClass(advanced.roi)}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Clock size={16} className="text-blue-600" />
              EVENTOS EM TEMPO REAL (30min)
            </h3>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.events_minute || []}>
                <defs>
                  <linearGradient id="colorEvent" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.1} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="minute"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: '#94a3b8' }}
                  tickFormatter={(v) => String(v).split(' ')[1]}
                />
                <YAxis hide />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}
                  labelStyle={{ fontWeight: 'bold', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="count" stroke="#3B82F6" strokeWidth={3} fillOpacity={1} fill="url(#colorEvent)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 mb-6 flex items-center gap-2">
            <TrendingUp size={16} className="text-emerald-600" />
            FUNIL DE CONVERSÃO
          </h3>
          <div className="space-y-6">
            {funnelData.map((item: any, idx: number) => (
              <div key={item.name} className="relative">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">{item.name}</span>
                  <span className="text-sm font-black text-slate-900">{formatInt(item.value)}</span>
                </div>
                <div className="h-3 w-full bg-slate-50 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(item.value / (funnelData[0]?.value || 1)) * 100}%` }}
                    className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                  />
                </div>
                {idx < funnelData.length - 1 && (
                  <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 text-slate-300">
                    <ArrowRight size={14} className="rotate-90" />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <h3 className="text-sm font-bold text-slate-800 mb-6 flex items-center gap-2">
            <ShoppingBag size={16} className="text-pink-600" />
            PRODUTOS MAIS VISTOS
          </h3>
          <div className="divide-y divide-slate-50">
            {(stats?.top_products || []).map((p: any, i: number) => (
              <div key={p.product_id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-700 truncate">
                    #{i + 1} {p.name || `${String(p.product_id || '').slice(0, 10)}...`}
                  </div>
                  <div className="text-[10px] text-slate-400 uppercase tracking-wider mt-1">
                    views: {formatInt(p.views || 0)} | clicks: {formatInt(p.clicks || 0)} | ctr: {formatPct(p.ctr || 0)}
                  </div>
                </div>
                <div className="bg-slate-50 px-2 py-1 rounded-lg text-[10px] font-black text-slate-500">
                  {String(p.product_id || '').slice(0, 8)}
                </div>
              </div>
            ))}
            {!stats?.top_products?.length && (
              <div className="py-10 text-center text-slate-400 text-xs italic">Nenhum dado capturado ainda.</div>
            )}
          </div>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          <h3 className="text-sm font-bold text-slate-800 mb-6 flex items-center gap-2">
            <Globe size={16} className="text-blue-600" />
            CANAIS DE ORIGEM (UTM_SOURCE)
          </h3>
          <div className="h-[200px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={stats?.top_utms || []} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="count" nameKey="utm_source">
                  {(stats?.top_utms || []).map((_entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 mt-4">
            {(stats?.top_utms || []).map((u: any, i: number) => (
              <div key={u.utm_source} className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                <span className="text-[10px] font-bold text-slate-600 truncate uppercase">{u.utm_source} ({u.count})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <AttributionCard title="TOP PRODUTOS (RECEITA)" rows={topProductsAttribution} keyField="product_id" leadField="name" tagField="product_id" />
        <AttributionCard title="ROI POR CAMPANHA" rows={topCampaigns} keyField="utm_campaign" leadField="utm_campaign" tagField="utm_campaign" />
        <AttributionCard title="RECEITA POR SOURCE" rows={topSources} keyField="utm_source" leadField="utm_source" tagField="utm_source" />
      </div>

      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
          <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <Activity size={16} className="text-emerald-500" />
            ÚLTIMAS INTERAÇÕES EM TEMPO REAL
          </h3>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Live Flow</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[10px] font-black text-slate-400 uppercase tracking-widest border-b border-slate-50">
                <th className="px-6 py-3">Evento</th>
                <th className="px-6 py-3">Local</th>
                <th className="px-6 py-3">Dispositivo</th>
                <th className="px-6 py-3 text-right">Data/Hora</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {(recentEvents?.data || []).map((e: any) => (
                <tr key={e.id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="px-6 py-4">
                    <span
                      className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase ${
                        e.event_type === 'outbound_click'
                          ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                          : e.event_type === 'view_product'
                            ? 'bg-blue-50 text-blue-600 border border-blue-100'
                            : 'bg-slate-100 text-slate-500 border border-slate-200'
                      }`}
                    >
                      {e.event_type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-slate-700">{e.city || 'Desconhecido'}</span>
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{e.country}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-slate-500 max-w-[200px] truncate">
                      <Shield size={12} />
                      <span className="text-[10px] font-medium">{e.user_agent?.split(' ')[0]} (ID: {e.visitor_id?.slice(0, 8)})</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <div className="text-[10px] font-black text-slate-400 uppercase">
                      {new Date(e.created_at).toLocaleTimeString('pt-BR', {
                        timeZone: 'America/Sao_Paulo',
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AttributionCard({ title, rows, keyField, leadField, tagField }: any) {
  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
      <h3 className="text-sm font-bold text-slate-800 mb-4">{title}</h3>
      <div className="divide-y divide-slate-50">
        {(rows || []).slice(0, 8).map((row: any, idx: number) => (
          <div key={`${row[keyField]}_${idx}`} className="py-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 text-xs font-semibold text-slate-700 truncate">{row[leadField] || 'sem identificação'}</div>
              <div className="text-[10px] text-slate-400 uppercase truncate">{String(row[tagField] || '').slice(0, 14)}</div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[10px] font-bold text-slate-500">
              <span>Receita: {formatMoney(row.revenue || 0)}</span>
              <span>Comissão: {formatMoney(row.commission || 0)}</span>
              <span>Clicks: {formatInt(row.clicks || 0)}</span>
              <span>Conv: {formatInt(row.conversions || 0)} ({formatPct(row.conversion_rate || 0)})</span>
              <span>EPC: {formatMoney(row.epc || 0)}</span>
              <span className={roiClass(row.roi)}>ROI: {formatPct(row.roi || 0)}</span>
            </div>
          </div>
        ))}
        {!rows?.length && <div className="py-10 text-center text-slate-400 text-xs italic">Sem dados para este período.</div>}
      </div>
    </div>
  );
}

function RangePill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
}

function KpiCard({ title, value, icon, label, trend, valueClass }: any) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm hover:shadow-md transition-all group overflow-hidden relative">
      <div className="absolute -right-2 -top-2 opacity-5 scale-150 group-hover:scale-[2] transition-transform duration-700">{icon}</div>
      <div className="flex justify-between items-start mb-4">
        <div className="p-2.5 bg-slate-50 rounded-xl group-hover:bg-blue-50 transition-colors">{icon}</div>
        {trend && <span className="text-[10px] font-black text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full">{trend}</span>}
      </div>
      <div className={`text-2xl font-black mb-1 ${valueClass || 'text-slate-900'}`}>{value}</div>
      <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">{title}</div>
      <div className="text-[10px] text-slate-400 font-medium">{label}</div>
    </div>
  );
}
