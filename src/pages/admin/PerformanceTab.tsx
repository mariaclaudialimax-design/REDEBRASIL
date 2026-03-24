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
    <div className="space-y-4 md:space-y-6">
      {/* Header com Filtro SaaS Style */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gray-900 p-6 md:p-8 rounded-md border border-white/5 relative overflow-hidden">
        <div className="relative z-10 w-full md:w-auto">
          <h2 className="text-xl md:text-2xl font-bold text-white   uppercase">Dashboard Executivo</h2>
          <p className="text-[9px] md:text-[10px] font-bold text-gray-500 uppercase  mt-1">Análise de Funil Real-Time</p>
        </div>
        
        <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-md border border-white/5 z-10 w-full md:w-auto justify-between md:justify-start">
           {['24h', '7d', '30d', 'Todos'].map((label, i) => (
             <button
               key={label}
               onClick={() => setDateRange(label === 'Todos' ? 'all' : label.toLowerCase())}
               className={`flex-grow md:flex-initial px-3 md:px-5 py-1.5 md:py-2 rounded-md text-[9px] md:text-xs font-semibold text-gray-600 uppercase tracking-wide transition-all ${
                 (dateRange === label.toLowerCase() || (dateRange === 'all' && label === 'Todos'))
                 ? 'bg-primary text-gray-900 shadow-sm border-blue-500 shadow-blue-100' 
                 : 'text-gray-400 hover:text-white'
               }`}
             >
               {label}
             </button>
           ))}
        </div>
      </div>

      {/* KPI Funnel Section */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        {[
          { label: 'Visitas Únicas', value: stats.visits, icon: Eye, color: 'text-blue-500' },
          { label: 'Cliques CTA', value: stats.clicks, icon: Target, color: 'text-orange-500' },
          { label: 'Conversão (Vendas)', value: stats.conversions, icon: ShoppingBag, color: 'text-emerald-500' },
          { label: 'CTR do Site', value: `${stats.conversionRate.toFixed(1)}%`, icon: TrendingUp, color: 'text-primary' }
        ].map((kpi, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={i} 
            className="bg-white p-6 md:p-8 rounded-md md:rounded-md border border-gray-100 shadow-sm relative overflow-hidden group"
          >
            <div className={`p-2.5 rounded-md bg-gray-50 mb-4 inline-block ${kpi.color}`}>
              <kpi.icon size={20} />
            </div>
            <div className="text-3xl md:text-4xl font-bold text-gray-900 mb-1 leading-none ">
               {kpi.value.toLocaleString('pt-BR')}
            </div>
            <div className="text-[9px] font-bold text-gray-400 uppercase ">{kpi.label}</div>
            
            {/* Visual Funnel Indicator */}
            <div className="mt-4 md:mt-6 h-1 w-full bg-gray-50 rounded-full overflow-hidden">
               <motion.div 
                 initial={{ width: 0 }}
                 animate={{ width: '70.5%' }}
                 className={`h-full bg-current ${kpi.color}`}
               />
            </div>
          </motion.div>
        ))}
      </div>

      {/* Advanced Revenue & Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
         {/* Funnel Graph Visual */}
         <div className="lg:col-span-2 bg-white rounded-md md:rounded-md p-6 md:p-10 border border-gray-100 shadow-sm relative">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8 md:mb-10">
               <div>
                  <h3 className="text-base md:text-lg font-bold text-gray-900   uppercase">Funil de Escala (Real)</h3>
                  <p className="text-[9px] md:text-[10px] text-gray-400 font-bold uppercase  leading-none mt-1">Visitas vs Redirecionamentos vs Vendas</p>
               </div>
               <div className="sm:text-right w-full sm:w-auto pt-4 sm:pt-0 border-t sm:border-t-0 border-gray-50">
                  <div className="text-xl md:text-2xl font-bold text-emerald-500 leading-none">R$ {stats.commission.toLocaleString('pt-BR')}</div>
                  <div className="text-[9px] font-bold text-gray-400 uppercase  mt-1">Comissão Estimada</div>
               </div>
            </div>

            <div className="flex items-center justify-around h-48 md:h-64 gap-2 md:gap-4 relative pb-6">
               {/* Custom Funnel Chart SVG */}
               <div className="flex flex-col items-center gap-2 group cursor-help shrink-0">
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-10 md:w-16 bg-blue-500/10 rounded-md md:rounded-md relative border-2 border-blue-500/20"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-blue-500 rounded-md md:rounded-md shadow-sm shadow-blue-100/50" style={{ height: '100%' }} />
                  </motion.div>
                  <span className="text-[8px] md:text-[10px] font-bold text-gray-400 uppercase ">Visitas</span>
               </div>

               <div className="flex flex-col items-center gap-2 shrink-0">
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-10 md:w-16 bg-orange-500/10 rounded-md md:rounded-md relative border-2 border-orange-500/20"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-orange-500 rounded-md md:rounded-md shadow-sm shadow-orange-100/50" style={{ height: `${(stats.clicks / (stats.visits || 1)) * 100}%` }} />
                  </motion.div>
                  <span className="text-[8px] md:text-[10px] font-bold text-gray-400 uppercase ">Cliques</span>
               </div>

               <div className="flex flex-col items-center gap-2 shrink-0">
                  <motion.div 
                    initial={{ height: 0 }} animate={{ height: '100%' }}
                    className="w-10 md:w-16 bg-emerald-500/10 rounded-md md:rounded-md relative border-2 border-emerald-500/20"
                  >
                     <div className="absolute inset-x-0 bottom-0 bg-emerald-500 rounded-md md:rounded-md shadow-sm shadow-emerald-100/50" style={{ height: `${(stats.conversions / (stats.clicks || 1)) * 100}%` }} />
                  </motion.div>
                  <span className="text-[8px] md:text-[10px] font-bold text-gray-400 uppercase ">Vendas</span>
               </div>
               
               {/* Grid Lines */}
               <div className="absolute inset-0 border-b border-gray-100 border-dashed pointer-events-none opacity-20" />
            </div>
         </div>

         {/* Secondary Insights Card */}
         <div className="bg-slate-900 rounded-md md:rounded-md p-6 md:p-8 border border-white/5 shadow-sm relative overflow-hidden text-white">
            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
            <h4 className="text-[9px] font-bold uppercase  text-primary mb-6 flex items-center gap-2 relative z-10">
               <DollarSign size={14} /> Faturamento Bruto
            </h4>
            <div className="text-4xl md:text-5xl font-bold  mb-4  leading-none relative z-10">
               R$ {stats.revenue.toLocaleString('pt-BR')}
            </div>

            <p className="text-[10px] text-white/40 font-bold leading-relaxed max-w-[200px] mb-10">
               Volume total de vendas transacionadas nos marketplaces via seus links de afiliado.
            </p>

            <div className="space-y-4">
               <div className="bg-white/5 border border-white/5 p-4 rounded-md">
                  <div className="text-[9px] font-bold text-primary uppercase  mb-1">ROI Estritamente Orgânico</div>
                  <div className="text-lg font-bold">100% Lucro</div>
               </div>
               <div className="bg-white/5 border border-white/5 p-4 rounded-md flex justify-between items-center">
                  <div>
                    <div className="text-[9px] font-bold text-white/50 uppercase  mb-1">Acesso Médio</div>
                    <div className="text-lg font-bold">Por Segundos</div>
                  </div>
                  <Users size={20} className="text-white/20" />
               </div>
            </div>
         </div>
      </div>
    </div>
  );
}
