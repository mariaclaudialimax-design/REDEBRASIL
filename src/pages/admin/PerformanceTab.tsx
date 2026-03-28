import React, { useState, useEffect } from 'react';
import { supabase } from '@/src/lib/supabase';
import { 
  BarChart3, TrendingUp, MapPin, 
  ArrowUpRight, Users, MousePointer2, 
  Clock, Calendar, Sparkles, ShoppingBag,
  Eye, Target, DollarSign, ChevronDown, Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export function PerformanceTab() {
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    visits: 0,
    clicks: 0,
    conversions: 0,
    revenue: 0,
    commission: 0,
    conversionRate: 0
  });
  const [dateRange, setDateRange] = useState('7d'); // 24h, 7d, 30d, all

  useEffect(() => {
    fetchFunnelStats();
  }, [dateRange]);

  const fetchFunnelStats = async () => {
    setLoading(true);
    try {
      // Cálculo do Funil Real (Simulado com dados do banco por hora)
      const { data: funnel } = await supabase.from('funnel_stats').select('*').single();
      
      if (funnel) {
        setStats({
          visits: funnel.total_visits || 0,
          clicks: funnel.total_clicks || 0,
          conversions: funnel.total_sales || 0,
          revenue: funnel.total_revenue || 0,
          commission: funnel.total_commission || 0,
          conversionRate: funnel.total_visits > 0 ? (funnel.total_clicks / funnel.total_visits) * 100 : 0
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">    <div className="space-y-6">
      {/* Header Dark Premium Style */}
      <div className="bg-gray-900 p-8 rounded-[32px] border border-white/5 relative overflow-hidden shadow-2xl mb-8">
        <div className="absolute right-0 top-0 w-64 h-64 bg-primary/10 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />
        
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-primary/20 rounded-lg text-primary">
                <BarChart3 size={20} />
              </div>
              <h2 className="text-2xl font-black text-white uppercase tracking-tight">Dashboard Executivo</h2>
            </div>
            <p className="text-gray-400 text-sm max-w-lg">
              Análise de funil em tempo real. Monitore o desempenho de vendas e conversões com precisão militar.
            </p>
          </div>

          <div className="flex items-center gap-2 bg-white/5 p-1.5 rounded-2xl border border-white/10 shrink-0">
            {['24h', '7d', '30d', 'Todos'].map((label) => (
              <button
                key={label}
                onClick={() => setDateRange(label === 'Todos' ? 'all' : label.toLowerCase())}
                className={`px-6 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${
                  (dateRange === label.toLowerCase() || (dateRange === 'all' && label === 'Todos'))
                  ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-105' 
                  : 'text-gray-500 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Funnel Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { label: 'Visitas Únicas', value: stats.visits, icon: Eye, color: 'text-blue-500', bg: 'bg-blue-50/50' },
          { label: 'Cliques CTA', value: stats.clicks, icon: Target, color: 'text-orange-500', bg: 'bg-orange-50/50' },
          { label: 'Vendas Confirmadas', value: stats.conversions, icon: ShoppingBag, color: 'text-emerald-500', bg: 'bg-emerald-50/50' },
          { label: 'CTR do Site', value: `${stats.conversionRate.toFixed(1)}%`, icon: TrendingUp, color: 'text-primary', bg: 'bg-primary/5' }
        ].map((kpi, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={i} 
            className="bg-white p-8 rounded-[32px] border border-gray-100 shadow-sm relative overflow-hidden group hover:shadow-xl hover:scale-[1.02] transition-all"
          >
            <div className={`p-3 rounded-2xl mb-6 inline-block ${kpi.bg} ${kpi.color}`}>
              <kpi.icon size={24} />
            </div>
            <div className="text-4xl font-black text-slate-800 mb-1 leading-none tracking-tight">
               {kpi.value.toLocaleString('pt-BR')}
            </div>
            <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{kpi.label}</div>
            
            <div className="mt-8 h-1.5 w-full bg-gray-50 rounded-full overflow-hidden">
               <motion.div 
                 initial={{ width: 0 }}
                 animate={{ width: '85%' }}
                 transition={{ duration: 1, delay: 0.5 + (i * 0.1) }}
                 className={`h-full bg-current ${kpi.color} shadow-[0_0_10px_rgba(0,0,0,0.1)]`}
               />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Advanced Revenue & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 pt-4">
         {/* Funnel Graph Visual */}
         <div className="lg:col-span-2 bg-white rounded-[32px] p-10 border border-gray-100 shadow-sm relative overflow-hidden group">
            <div className="absolute top-0 right-0 w-96 h-96 bg-slate-50 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity duration-700 pointer-events-none" />
            
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-12 relative z-10">
               <div>
                  <h3 className="text-xl font-black text-slate-800 uppercase tracking-tight">Funil de Escala (Real)</h3>
                  <p className="text-[11px] text-gray-400 font-bold uppercase tracking-widest mt-1">Visitas vs Redirecionamentos vs Vendas</p>
               </div>
               <div className="sm:text-right w-full sm:w-auto p-4 bg-emerald-50 rounded-2xl border border-emerald-100/50">
                  <div className="text-2xl font-black text-emerald-600 leading-none">R$ {stats.commission.toLocaleString('pt-BR')}</div>
                  <div className="text-[9px] font-black text-emerald-600/60 uppercase tracking-widest mt-1">Comissão Estimada</div>
               </div>
            </div>

            <div className="flex items-end justify-around h-64 gap-4 relative pb-6 z-10">
               <div className="flex flex-col items-center gap-4 group/bar w-20">
                  <div className="text-[10px] font-black text-blue-500 mb-2 opacity-0 group-hover/bar:opacity-100 transition-opacity">100%</div>
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-full bg-blue-50 rounded-t-2xl relative border-x border-t border-blue-100"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-blue-500 rounded-t-2xl shadow-lg shadow-blue-500/20" style={{ height: '100%' }} />
                  </motion.div>
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Visitas</span>
               </div>

               <div className="flex flex-col items-center gap-4 group/bar w-20">
                  <div className="text-[10px] font-black text-orange-500 mb-2 opacity-0 group-hover/bar:opacity-100 transition-opacity">{((stats.clicks / (stats.visits || 1)) * 100).toFixed(1)}%</div>
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-full bg-orange-50 rounded-t-2xl relative border-x border-t border-orange-100"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-orange-500 rounded-t-2xl shadow-lg shadow-orange-500/20" style={{ height: `${(stats.clicks / (stats.visits || 1)) * 100}%` }} />
                  </motion.div>
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Cliques</span>
               </div>

               <div className="flex flex-col items-center gap-4 group/bar w-20">
                  <div className="text-[10px] font-black text-emerald-500 mb-2 opacity-0 group-hover/bar:opacity-100 transition-opacity">{((stats.conversions / (stats.clicks || 1)) * 100).toFixed(1)}%</div>
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-full bg-emerald-50 rounded-t-2xl relative border-x border-t border-emerald-100"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-emerald-500 rounded-t-2xl shadow-lg shadow-emerald-500/20" style={{ height: `${(stats.conversions / (stats.clicks || 1)) * 100}%` }} />
                  </motion.div>
                  <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Vendas</span>
               </div>
            </div>
         </div>

         {/* Secondary Insights Card */}
         <div className="bg-gray-950 rounded-[32px] p-10 border border-white/5 shadow-2xl relative overflow-hidden text-white group">
            <div className="absolute top-0 right-0 w-80 h-80 bg-primary/20 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 group-hover:bg-primary/30 transition-colors duration-700" />
            <div className="absolute bottom-0 left-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2" />
            
            <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary mb-10 flex items-center gap-3 relative z-10 transition-transform group-hover:translate-x-1">
               <div className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" /> Faturamento Bruto
            </h4>
            
            <div className="flex items-baseline gap-1 relative z-10 mb-4 transition-transform group-hover:scale-105 duration-500 origin-left">
               <span className="text-xl font-black text-white/30 tracking-tight">R$</span>
               <span className="text-6xl font-black text-white tracking-tighter">
                  {stats.revenue.toLocaleString('pt-BR')}
               </span>
            </div>

            <p className="text-[11px] text-white/40 font-bold leading-relaxed max-w-[240px] mb-12 relative z-10">
               Volume total de vendas transacionadas nos marketplaces via seus links de afiliado. 💎
            </p>

            <div className="space-y-4 relative z-10">
               <div className="bg-white/5 border border-white/10 p-5 rounded-2xl hover:bg-white/10 transition-colors cursor-default group/item">
                  <div className="text-[9px] font-black text-primary uppercase tracking-[0.2em] mb-1 group-hover/item:translate-x-1 transition-transform">ROI Estritamente Orgânico</div>
                  <div className="text-xl font-black tracking-tight">100% Lucro Ativo</div>
               </div>
               <div className="bg-white/5 border border-white/10 p-5 rounded-2xl flex justify-between items-center hover:bg-white/10 transition-colors cursor-default">
                  <div>
                    <div className="text-[9px] font-black text-white/30 uppercase tracking-[0.2em] mb-1">Engajamento de Rede</div>
                    <div className="text-xl font-black tracking-tight">Por Segundos</div>
                  </div>
                  <Users size={24} className="text-white/10 group-hover:text-primary/40 transition-colors" />
               </div>
            </div>
         </div>
      </div>
</div>
    </div>
  );
}
